// Replay (#234): asks a card what it would have said in the past and notes from when to when it said it.
// Event based: the card is asked whenever something happened (a contact, a switch, a device gone or back). A drifting
// measurement (21.3 → 21.4°) is looked at every few minutes only. Rules that turn by time alone (window open too long,
// no new values, room does not get warm …) need no list here: at the end of every quiet stretch the card is asked
// again. Whenever it says something else than before, the moment in between is found by halving.
import type { Reason } from './reason.js';

/** something a card said for a while */
export interface Span {
  /** the same message about the same thing – on whichever card */
  key: string;
  /** which card said it (index) */
  card: number;
  /** the reason at its most severe */
  reason: Reason;
  from: number;
  to: number;
}

/** messages that are one story, getting better or worse */
const FAMILY: Readonly<Record<string, string>> = {
  'device.battery_critical': 'device.battery',
  'device.battery_low': 'device.battery',
  'device.disconnected': 'device.offline',
  'device.unavailable': 'device.offline',
  'climate.mould_high': 'climate.mould',
  'climate.mould_raised': 'climate.mould',
  'duty.warn': 'duty',
  'duty.crit': 'duty',
  'deviation.warn': 'deviation',
  'deviation.crit': 'deviation',
};

/** the thermostat's troubles: one entry per room, whatever the reason turns into */
const familyOf = (code: string): string =>
  FAMILY[code] ?? (code.startsWith('regulation.') && !code.startsWith('regulation.window') && code !== 'regulation.heat' ? 'regulation' : code);

/** what a message is about: the device if it speaks for one, else the entity, else the card */
export function reasonKey(r: Reason, card: number): string {
  const about = r.code.startsWith('device.') ? (r.device ?? r.entity) : r.entity;
  return `${familyOf(r.code)}|${about ?? `card${card}`}`;
}

/** unheated rooms are at most yellow: there the code alone tells "high" from "raised" */
export const worse = (a: Reason, b: Reason): boolean => (a.severity === b.severity ? a.code === 'climate.mould_high' && b.code !== a.code : a.severity === 'crit');

/** `b` begins where `a` ends: what was still going on goes on, as one stretch */
export function continued(a: Span[], b: Span[]): Span[] {
  const out = [...a];
  for (const s of b) {
    const i = out.findIndex((x) => x.key === s.key && x.card === s.card && x.to >= s.from && x.from <= s.from);
    if (i < 0) out.push(s);
    else out[i] = { ...out[i], to: s.to, reason: worse(s.reason, out[i].reason) ? s.reason : out[i].reason };
  }
  return out;
}

/** drifting measurements are looked at this often at most, and a quiet stretch from this length on once more at its end */
const QUIET = 5 * 60_000;
/** without any change the card is asked this often */
const STEP = 30 * 60_000;
/** how exactly a turn between two questions is found */
const EXACT = 10_000;

/** when something changed: `events` – a contact, a switch, gone or back; `drift` – a measurement a little up or down */
export interface Changes {
  events: number[];
  drift: number[];
}

export interface ReplayCount {
  /** how often the card was asked */
  asked: number;
}

/**
 * What a card said between `from` and `to`. `ask(t, drift)` returns its yellow and red reasons at `t` – with `drift`
 * only measurements moved since the last question; `changes` are the moments at which one of its entities changed (sorted). A generator, so that the caller can pause between two
 * questions and the page stays responsive.
 */
export function* replayCard(ask: (t: number, drift: boolean) => Reason[], changes: Changes, card: number, from: number, to: number, count: ReplayCount = { asked: 0 }): Generator<void, Span[]> {
  const spans: Span[] = [];
  const open = new Map<string, Span>();
  type Said = Map<string, Reason>;
  const sig = (s: Said): string => [...s].map(([k, r]) => `${k}:${r.severity}:${r.code}`).sort().join();

  /** last question about everything, devices included – none after looking back: then the card has an older moment in mind */
  let whole = from;
  const look = (t: number, drift = false): Said => {
    count.asked++;
    if (!drift) whole = t;
    const out: Said = new Map();
    for (const r of ask(t, drift)) {
      const key = reasonKey(r, card);
      const known = out.get(key);
      if (!known || worse(r, known)) out.set(key, r);
    }
    return out;
  };
  const note = (t: number, said: Said): void => {
    for (const [key, s] of open) {
      if (said.has(key)) continue;
      s.to = t;
      open.delete(key);
    }
    for (const [key, reason] of said) {
      const s = open.get(key);
      if (!s) {
        const span = { key, card, reason, from: t, to };
        open.set(key, span);
        spans.push(span);
      } else if (worse(reason, s.reason)) s.reason = reason;
    }
  };
  /** between t0 (said `a`) and t1 (says `b`) it turned: when? At the measurement in between, if there is one */
  function* turn(t0: number, a: string, t1: number, b: Said): Generator<void, void> {
    if (sig(b) === a) return;
    whole = -Infinity;
    if (t1 - t0 <= EXACT) return note(changes.drift[lastAt(changes.drift, t1)] > t0 ? changes.drift[lastAt(changes.drift, t1)] : t1, b);
    const mid = Math.floor((t0 + t1) / 2);
    const m = look(mid);
    yield;
    yield* turn(t0, a, mid, m);
    yield* turn(mid, sig(m), t1, b);
    whole = -Infinity;
  }

  let at = from;
  let said = look(from);
  note(from, said);
  yield;
  /** asks at `t`; what turned since the last question is dated */
  function* step(t: number, drift = false): Generator<void, void> {
    if (t <= at) return;
    const s = look(t, drift);
    yield;
    yield* turn(at, sig(said), t, s);
    at = t;
    said = s;
  }
  /** through a stretch without events: the drift at most every few minutes, else now and then */
  function* quiet(end: number): Generator<void, void> {
    for (;;) {
      const next = changes.drift[lastAt(changes.drift, at + QUIET - 1) + 1] ?? Infinity;
      const p = Math.min(next, at + STEP);
      if (p >= end) break;
      yield* step(p, p === next && p - whole < STEP);
    }
    // once more at the end: a rule may have turned by time and turn back with the next event
    if (end - at >= QUIET) yield* step(end);
  }
  for (const t of changes.events) {
    if (t <= from || t > to) continue;
    yield* quiet(t - 1);
    const s = look(t);
    yield;
    // turned with the event – or shortly before it?
    if (sig(s) !== sig(said) && t - 1 - at > EXACT) {
      yield* step(t - 1);
      whole = -Infinity;
    }
    note(t, s);
    at = t;
    said = s;
  }
  yield* quiet(to);
  yield* step(to);
  return spans;
}

/** index of the last moment at or before `t` in a sorted list, -1 = none */
function lastAt(list: number[], t: number): number {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid] <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}
