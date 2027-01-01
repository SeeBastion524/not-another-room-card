// The past as the incident card needs it (#234): the history of the cards' entities, loaded in stretches going
// backwards from now, and the states Home Assistant had at any moment within it.
import type { HassEntity, HomeAssistant } from './types.js';
import { fetchHistory, type RawEntry } from './history.js';
import { lastIndexAt } from './clock.js';
import type { Changes } from './replay.js';

/** entities whose attributes the rules read (setpoint, actual value, heating action …) */
const WITH_ATTRIBUTES = new Set(['climate', 'water_heater', 'humidifier', 'weather']);

/** measured values the rules follow over time – every change counts; other measurements come as 5-minute means */
const EXACT_CLASSES = new Set(['temperature', 'humidity', 'carbon_dioxide', 'battery', 'moisture']);

/** a measurement that may change every few seconds (power, current, traffic …) */
export function isRestless(s: HassEntity | undefined): boolean {
  const a = s?.attributes;
  return !!a?.state_class && !!a.unit_of_measurement && !EXACT_CLASSES.has(String(a.device_class));
}

export interface PastWish {
  /** entities the cards look at */
  ids: Iterable<string>;
  /** of these: with attributes, because a card shows one */
  attributes?: Iterable<string>;
  /** outdoor sources: `outdoorMs` further back, for the heating season */
  outdoor?: Iterable<string>;
}

/** time in ms, sorted; `made` keeps the state object of an entry – one per change, like Home Assistant does */
interface Track {
  entries: RawEntry[];
  made: Array<HassEntity | undefined>;
  /** attributes that were part of the loaded history: only these change, all others are taken from today */
  moving: Set<string>;
  /** the entry asked for last, and from when to when it holds – a replay walks forward, most entities stay the same */
  at: number;
  from: number;
  to: number;
}

const ms = (e: RawEntry): number => (e.lu ?? e.lc ?? 0) * 1000;
const iso = (t: number): string => new Date(t).toISOString();
const isNumber = (s: string | undefined): boolean => s !== undefined && s.trim() !== '' && Number.isFinite(Number(s));

/** sorted; what comes within a second of another counts once, at the last of them */
function together(list: number[]): number[] {
  const out: number[] = [];
  let first = -Infinity;
  for (const t of list.sort((a, b) => a - b)) {
    if (t - first <= 1000) out[out.length - 1] = t;
    else {
      out.push(t);
      first = t;
    }
  }
  return out;
}

/** one period of the short-term statistics */
const PERIOD = 5 * 60_000;

export class PastData {
  private _tracks = new Map<string, Track>();
  private _plain: string[] = [];
  private _full: string[] = [];
  private _means: string[] = [];
  private _outdoor: string[];
  private _unknown = new Map<string, HassEntity>();
  /** loaded back to here (ms) */
  since: number;

  constructor(
    private _hass: HomeAssistant,
    wish: PastWish,
    /** the newest moment (ms) – `advance()` moves it on */
    public until: number,
    private _outdoorMs = 0,
  ) {
    this.since = until;
    const full = new Set(wish.attributes ?? []);
    this._outdoor = [...new Set(wish.outdoor ?? [])].filter((id) => _hass.states[id]);
    for (const id of new Set(wish.ids)) {
      const s = _hass.states[id];
      if (!s || this._outdoor.includes(id)) continue;
      if (full.has(id) || WITH_ATTRIBUTES.has(id.split('.')[0])) this._full.push(id);
      else (isRestless(s) ? this._means : this._plain).push(id);
    }
  }

  /** all entities asked for */
  get ids(): string[] {
    return [...this._plain, ...this._full, ...this._means, ...this._outdoor];
  }

  /**
   * Entities Home Assistant keeps nothing about – "no history" must never look like "quiet". One that did not change
   * within the loaded time is none of them: its last entry may be older than what Home Assistant keeps.
   */
  get unrecorded(): string[] {
    return this.ids.filter((id) => !this._tracks.get(id)?.entries.length && Date.parse(this._hass.states[id]?.last_changed ?? '') > this.since);
  }

  /** loads what is missing back to `from` */
  async load(from: number): Promise<void> {
    if (from >= this.since) return;
    const to = this.since;
    const first = !this._tracks.size;
    // the outdoor sources once, far enough back for the heating season of the oldest day
    const parts = await this._fetch(from, to, from - this._outdoorMs, first ? to : to - this._outdoorMs);
    for (const part of parts) for (const id in part) this._prepend(id, part[id]);
    this.since = from;
  }

  private _fetch(from: number, to: number, outdoorFrom = from, outdoorTo = to): Promise<Array<Record<string, RawEntry[]>>> {
    return Promise.all([
      this._history(this._plain, from, to, false),
      this._history(this._full, from, to, true),
      this._fiveMinutes(from, to),
      this._history(this._outdoor, outdoorFrom, outdoorTo, true),
    ]);
  }

  /** what came since: up to `now`. The last minutes are asked again – the recorder and its 5-minute means lag behind */
  async advance(hass: HomeAssistant, now: number): Promise<void> {
    this._hass = hass;
    const from = Math.floor(this.until / PERIOD) * PERIOD - 2 * PERIOD;
    // next to nothing loaded yet: start anew
    if (from < this.since) {
      this._tracks.clear();
      this.since = this.until = now;
      return;
    }
    for (const part of await this._fetch(from, now)) {
      for (const id in part) {
        const t = this._tracks.get(id);
        const kept = t ? t.entries.slice(0, lastIndexAt(t.entries, from - 1) + 1) : [];
        const moving = t?.moving ?? new Set<string>();
        for (const e of part[id]) for (const k in e.a) moving.add(k);
        // the state at the start is a copy of what is known already
        const [start] = part[id];
        const copy = !!start && !start.a && kept[kept.length - 1]?.s === start.s && ms(start) <= from + 1000;
        this._tracks.set(id, { entries: [...kept, ...part[id].slice(copy ? 1 : 0)], made: t ? t.made.slice(0, kept.length) : [], moving, at: -1, from: 0, to: 0 });
      }
    }
    this.until = now;
  }

  /** forgets what is older than `before` (the outdoor sources: older than the heating season needs) */
  trim(before: number): void {
    if (before <= this.since) return;
    for (const [id, t] of this._tracks) {
      const i = lastIndexAt(t.entries, before - (this._outdoor.includes(id) ? this._outdoorMs : 0));
      if (i <= 0) continue;
      // the new first entry carries the attributes that hold from there
      const first = { ...t.entries[i], a: this._attributesAt(t, i) };
      this._tracks.set(id, { ...t, entries: [first, ...t.entries.slice(i + 1)], made: t.made.slice(i), at: -1, from: 0, to: 0 });
    }
    this.since = before;
  }

  private _attributesAt(t: Track, i: number): RawEntry['a'] {
    for (let k = i; k >= 0; k--) if (t.entries[k].a !== undefined) return t.entries[k].a;
    return undefined;
  }

  /** from when on there is a history: half of the entities have one (a shorter retention than the loaded days) */
  knownFrom(): number {
    const first = [...this._tracks].filter(([id, t]) => t.entries.length && !this._outdoor.includes(id)).map(([, t]) => ms(t.entries[0]));
    return first.sort((a, b) => a - b)[Math.floor(first.length / 2)] ?? Infinity;
  }

  private async _history(ids: string[], from: number, to: number, attributes: boolean): Promise<Record<string, RawEntry[]>> {
    return ids.length ? fetchHistory(this._hass, ids, from, to, { attributes }) : {};
  }

  /** 5-minute means; what has none (no long-term statistics) as plain history */
  private async _fiveMinutes(from: number, to: number): Promise<Record<string, RawEntry[]>> {
    if (!this._means.length) return {};
    type Row = { start: number | string; mean?: number | null; state?: number | null };
    const res = await this._hass.callWS<Record<string, Row[]>>({
      type: 'recorder/statistics_during_period',
      start_time: iso(from),
      end_time: iso(to),
      statistic_ids: this._means,
      period: '5minute',
      types: ['mean', 'state'],
    });
    const rows = new Map(this._means.map((id) => [id, (res?.[id] ?? []).map((r) => ({ v: r.mean ?? r.state, t: typeof r.start === 'number' ? r.start : Date.parse(r.start) })).filter((r) => typeof r.v === 'number' && r.t < to)]));
    // a period without any mean is one in which the entity was gone – unless nobody has one: then Home Assistant was off
    const running = new Map<number, number>();
    for (const list of rows.values()) for (const r of list) running.set(r.t, (running.get(r.t) ?? 0) + 1);
    const out: Record<string, RawEntry[]> = {};
    for (const [id, list] of rows) {
      if (!list.length) continue;
      const entries: RawEntry[] = [];
      let due = list[0].t;
      const missed = (until: number): void => {
        for (let t = due; t < until; t += PERIOD) if (running.has(t)) return void entries.push({ s: 'unavailable', lu: t / 1000 });
      };
      for (const r of list) {
        missed(r.t);
        entries.push({ s: String(r.v), lu: r.t / 1000 });
        due = r.t + PERIOD;
      }
      missed(to);
      out[id] = entries;
    }
    const missing = this._means.filter((id) => !out[id]);
    return { ...(await this._history(missing, from, to, false)), ...out };
  }

  /** older entries in front; the newer stretch began with a copy of the state at its start – that one goes */
  private _prepend(id: string, older: RawEntry[] | undefined): void {
    if (!older?.length) return;
    const t = this._tracks.get(id);
    const newer = t?.entries ?? [];
    const last = older[older.length - 1];
    const skip = newer.length && newer[0].s === last.s && ms(newer[0]) <= this.since + 1000 ? 1 : 0;
    const entries = [...older, ...newer.slice(skip)];
    const moving = t?.moving ?? new Set<string>();
    for (const e of older) for (const k in e.a) moving.add(k);
    this._tracks.set(id, { entries, made: [], moving, at: -1, from: 0, to: 0 });
  }

  /** for `atMoment()`: the loaded history of an entity */
  readonly history = (id: string): RawEntry[] | undefined => this._tracks.get(id)?.entries;

  /**
   * What changed within (from, to] on these entities. A number that becomes another number – or attributes alone – is
   * drift; everything else is an event. `shown`: values without any rule, only their coming and going counts.
   */
  changes(ids: Iterable<string>, from: number, to: number, shown: ReadonlySet<string> = new Set()): Changes {
    const events: number[] = [];
    const drift: number[] = [];
    for (const id of ids) {
      const list = this._tracks.get(id)?.entries;
      if (!list) continue;
      for (let i = lastIndexAt(list, from) + 1; i < list.length && ms(list[i]) <= to; i++) {
        const [a, b] = [list[i - 1]?.s, list[i].s];
        if (a !== b && !(isNumber(a) && isNumber(b))) events.push(ms(list[i]));
        else if (!shown.has(id)) drift.push(ms(list[i]));
      }
    }
    return { events: together(events), drift: together(drift) };
  }

  /** when entities became unavailable within [from, to] */
  gone(from: number, to: number): number[] {
    const out: number[] = [];
    for (const { entries } of this._tracks.values()) {
      for (let i = Math.max(1, lastIndexAt(entries, from)); i < entries.length && ms(entries[i]) <= to; i++) {
        if (entries[i].s === 'unavailable' && entries[i - 1].s !== 'unavailable' && ms(entries[i]) >= from) out.push(ms(entries[i]));
      }
    }
    return out;
  }

  /** the state an entity had at `t` */
  state(id: string, t: number): HassEntity | undefined {
    const track = this._tracks.get(id);
    if (track && t >= track.from && t < track.to) return track.made[track.at];
    const today = this._hass.states[id];
    if (!today) return undefined;
    // not loaded or without history: today's state if it is that old, else unknown – never "missing"
    if (!track) return Date.parse(today.last_changed) <= t ? today : this._none(id, today);
    const i = lastIndexAt(track.entries, t);
    if (i < 0) return this._none(id, today);
    track.at = i;
    track.from = ms(track.entries[i]);
    track.to = i + 1 < track.entries.length ? ms(track.entries[i + 1]) : Infinity;
    return (track.made[i] ??= this._make(id, today, track, i));
  }

  private _none(id: string, today: HassEntity): HassEntity {
    let s = this._unknown.get(id);
    if (!s) this._unknown.set(id, (s = { ...today, state: 'unknown' }));
    return s;
  }

  private _make(id: string, today: HassEntity, track: Track, i: number): HassEntity {
    const { entries, moving } = track;
    const e = entries[i];
    const state = e.s ?? today.state;
    // the state's first entry in a row says since when it holds
    const before = track.made[i - 1];
    let changed = e.lc !== undefined ? e.lc * 1000 : ms(e);
    if (before && before.state === state) changed = Date.parse(before.last_changed);
    else {
      let k = i;
      while (k > 0 && entries[k - 1].s === state) k--;
      if (k < i) changed = entries[k].lc !== undefined ? entries[k].lc! * 1000 : ms(entries[k]);
      // it held when the loaded stretch began and still holds: today's state knows the real beginning
      const real = Date.parse(today.last_changed);
      if (k === 0 && real < changed && today.state === state) changed = real;
    }
    const a = this._attributesAt(track, i);
    let attributes = today.attributes;
    if (moving.size) {
      const fixed: HassEntity['attributes'] = {};
      for (const k in today.attributes) if (!moving.has(k)) fixed[k] = today.attributes[k];
      attributes = { ...fixed, ...a };
    }
    return { entity_id: id, state, attributes, last_changed: iso(changed), last_updated: iso(ms(e)) };
  }
}
