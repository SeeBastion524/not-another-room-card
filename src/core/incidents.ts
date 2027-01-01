// From what the cards said to what the incident card lists (#234): pauses bridged, trifles dropped, one cause = one
// entry, the most severe first. Pure logic, unit-tested.
import type { Reason, Severity } from './reason.js';
import type { Span } from './replay.js';
import { SAFETY_ORDER } from './safety.js';

export interface Incident {
  key: string;
  /** the card that says it best (index) */
  card: number;
  reason: Reason;
  severity: Severity;
  /** each time it happened, in order */
  times: Array<{ from: number; to: number }>;
  /** how long it held altogether, without the pauses (ms) */
  active: number;
  /** one cause for several devices: which, and whose (gateway device id or integration – neither: of several at once) */
  devices?: Array<{ card: number; reason: Reason }>;
  gateway?: string;
  platform?: string;
  /** it has been like this for more than a day: no news, one line at the end is enough */
  lasting?: boolean;
}

/** a shorter pause does not end it */
const BRIDGE = 10 * 60_000;
/**
 * Yellow and unreachable devices count when it lasts longer than this (a single 5-minute mean is not enough): clouds,
 * Wi-Fi and the provider's nightly reconnect drop out for a minute now and then. Everything else that is red counts at once.
 */
export const TRIFLE = 5 * 60_000;
/** the key of the entry for several unstable devices */
export const UNSTABLE = 'unstable';
/** that many devices gone together have one cause: their integration, or – of several integrations – the network */
const TOGETHER = 3;
/** … together means within this */
const AT_ONCE = 2 * 60_000;
/** after a restart Home Assistant needs a while until everything is back */
const RESTART = 10 * 60_000;

/** offline by a device's own state */
const isGone = (s: Span): boolean => s.reason.code === 'device.unavailable';
/** … or by the router's word */
const isOffline = (s: Span): boolean => s.key.startsWith('device.offline|');

/** Home Assistant was restarting: from the stop (or the start, if it did not stop properly) to the start */
export interface Restart {
  from: number;
  to: number;
}

/** gone and back within the time a restart takes: that was the restart, not the device */
const byRestart = (s: Span, list: Restart[]): boolean =>
  isOffline(s) && list.some((r) => s.from >= r.from - AT_ONCE && s.from <= r.to + AT_ONCE && s.to <= r.to + RESTART);

/** joins stretches that overlap or have only a short pause between them; `active` counts without the pauses */
function join(list: Array<{ from: number; to: number }>): { times: Array<{ from: number; to: number }>; active: number[] } {
  const times: Array<{ from: number; to: number }> = [];
  const active: number[] = [];
  for (const s of [...list].sort((a, b) => a.from - b.from)) {
    const last = times[times.length - 1];
    if (last && s.from - last.to < BRIDGE) {
      active[active.length - 1] += Math.max(0, s.to - Math.max(s.from, last.to));
      last.to = Math.max(last.to, s.to);
    } else {
      times.push({ from: s.from, to: s.to });
      active.push(s.to - s.from);
    }
  }
  return { times, active };
}

const isSafety = (r: Reason): boolean => r.code.startsWith('safety.');

const rank = (r: Reason): number => (isSafety(r) ? (SAFETY_ORDER as readonly string[]).indexOf(r.code.slice(7)) : r.severity === 'crit' ? SAFETY_ORDER.length : SAFETY_ORDER.length + 1);

/** the sections of a long list, in their order */
export const LEVELS = ['safety', 'crit', 'warn'] as const;
export const levelOf = (i: Incident): (typeof LEVELS)[number] => (isSafety(i.reason) ? 'safety' : i.severity === 'crit' ? 'crit' : 'warn');

/** the order everywhere: safety, red, yellow – among equals the latest first; what has been so for days at the end */
export function bySeverity(a: Incident, b: Incident): number {
  return Number(!!a.lasting) - Number(!!b.lasting) || rank(a.reason) - rank(b.reason) || b.times[b.times.length - 1].from - a.times[a.times.length - 1].from || (a.key < b.key ? -1 : 1);
}

export interface IncidentOptions {
  /** the integration of an entity (entity registry) */
  platformOf?: (entity: string) => string | undefined;
  /** the integration of a device – for gateways */
  platformOfDevice?: (device: string) => string | undefined;
  restarts?: Restart[];
  /** the period the spans come from: what fills it is a lasting state … */
  period?: { from: number; to: number };
  /** … if it held the day before as well (asked for a day that is not over) */
  before?: (key: string) => boolean;
  /** what the cards say right now: nothing is too short to count */
  now?: boolean;
}

/**
 * Groups of what began at the same time, by `groupOf` (integration, gateway …). Who comes back long after the others
 * has a story of its own: one of twenty devices must not stretch the entry of all.
 */
function atOnce(spans: Span[], groupOf: (s: Span) => string | undefined): Array<[string, Span[]]> {
  const by = new Map<string, Span[]>();
  for (const s of spans) {
    const g = groupOf(s);
    if (g) by.set(g, [...(by.get(g) ?? []), s]);
  }
  const out: Array<[string, Span[]]> = [];
  for (const [group, list] of by) {
    list.sort((a, b) => a.from - b.from);
    for (let i = 0; i < list.length; ) {
      const near = list.filter((s, k) => k >= i && s.from - list[i].from <= AT_ONCE);
      const ends = near.map((s) => s.to).sort((a, b) => a - b);
      const back = ends[Math.floor((ends.length - 1) / 2)] + BRIDGE;
      out.push([group, near.filter((s) => s.to <= back)]);
      i += near.length;
    }
  }
  return out;
}

const count = (list: Span[], of: (s: Span) => string | undefined): number => new Set(list.map(of)).size;

/** what happened in a period, usually a day (the spans already end at its borders) */
export function incidentsOf(spans: Span[], o: IncidentOptions = {}): Incident[] {
  const kept = spans.filter((s) => !byRestart(s, o.restarts ?? []));

  // one cause: the integration they came with, the gateway they hang on, or the network
  type Cause = { key: string; gateway?: string; platform?: string };
  const cause = new Map<Span, Cause>();
  const blame = (list: Span[], c: Cause): void => list.forEach((s) => cause.set(s, c));
  const gatewayOf = (s: Span): string | undefined => (typeof s.reason.values?.gateway_id === 'string' ? s.reason.values.gateway_id : undefined);
  const lost = kept.filter(isGone);
  // several devices of an integration gone at once – unless they all hang on the same gateway: then that is the cause
  for (const [platform, near] of atOnce(lost, (s) => (s.reason.entity ? o.platformOf?.(s.reason.entity) : undefined)))
    if (count(near, (s) => s.key) >= TOGETHER && (count(near, gatewayOf) > 1 || !gatewayOf(near[0]))) blame(near, { key: `platform|${platform}`, platform });
  const behind = lost.filter((s) => !cause.has(s) && gatewayOf(s));
  for (const [gateway, near] of atOnce(behind, gatewayOf)) blame(near, { key: `gateway|${gateway}`, gateway });
  // several gateways of the same kind at once (all access points)
  for (const [platform, near] of atOnce(behind.filter((s) => cause.has(s)), (s) => o.platformOfDevice?.(gatewayOf(s)!)))
    if (count(near, gatewayOf) > 1) blame(near, { key: `platform|${platform}`, platform });
  // the gateway's own outage is the same story
  const gateways = new Map(kept.flatMap((s) => (gatewayOf(s) && cause.has(s) ? [[gatewayOf(s)!, cause.get(s)!] as const] : [])));
  for (const s of kept) {
    const c = s.reason.device && isOffline(s) ? gateways.get(s.reason.device) : undefined;
    if (c) cause.set(s, c);
  }
  // devices of different origin at once: router, internet, power. Not those gone all the time: they share the borders
  // of the period, nothing else
  const p = o.period;
  const fills = (s: { from: number; to: number }): boolean => !!p && s.from <= p.from && s.to >= p.to;
  for (const [key, near] of atOnce(kept.filter((s) => isOffline(s) && !fills(s)), () => 'together'))
    if (count(near, (s) => s.key) >= TOGETHER && count(near, (s) => cause.get(s)?.key ?? s.key) > 1) blame(near, { key });

  // several devices unstable: the Wi-Fi or the router, not each of them
  const shaky = kept.filter((s) => s.reason.code === 'device.flaky');
  if (count(shaky, (s) => s.key) >= TOGETHER) blame(shaky, { key: UNSTABLE });

  // a colour rule and a message of ours about the same thing at the same time (a window open too long): ours says why
  const ruled = (s: Span): boolean => s.reason.code === 'rule.color';
  const explains = (s: Span): Span | undefined => (ruled(s) ? kept.find((x) => !ruled(x) && !!x.reason.entity && x.reason.entity === s.reason.entity && x.from <= s.to && x.to >= s.from) : undefined);

  const groups = new Map<string, Span[]>();
  for (const s of kept) {
    const key = cause.get(s)?.key ?? explains(s)?.key ?? s.key;
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  const out: Incident[] = [];
  for (const [key, list] of groups) {
    const { times: all, active } = join(list);
    const at = all.map((_, i) => i).filter((i) => o.now || active[i] > TRIFLE || list.some((s) => s.reason.severity === 'crit' && !isOffline(s) && s.from >= all[i].from && s.to <= all[i].to));
    if (!at.length) continue;
    const times = at.map((i) => all[i]);
    // what the entry says comes from what is left of it
    const told = list.filter((s) => times.some((t) => s.from >= t.from && s.to <= t.to));
    const severe = told.filter((s) => s.reason.severity === 'crit');
    const worst = (severe.length ? severe : told).reduce((a, b) => (ruled(a) && !ruled(b) ? b : a));
    const { gateway, platform } = cause.get(told[0]) ?? {};
    const filled = times.length === 1 && fills(times[0]) && !isSafety(worst.reason);
    const devices = new Map(told.map((s) => [s.reason.device ?? s.key, { card: s.card, reason: s.reason }]));
    for (const g of gateways.keys()) devices.delete(g);
    out.push({
      key,
      card: worst.card,
      reason: worst.reason,
      severity: worst.reason.severity,
      times,
      active: at.reduce((sum, i) => sum + active[i], 0),
      ...(cause.has(told[0]) ? { devices: [...devices.values()] } : {}),
      ...(gateway ? { gateway } : {}),
      ...(platform ? { platform } : {}),
      ...(filled && (o.before?.(worst.key) ?? true) ? { lasting: true } : {}),
    });
  }
  return out.sort(bySeverity);
}

/** the same message several times within some days (newest first), the most severe, then the most frequent first */
export function mostFrequent(days: Array<{ from: number; to: number; incidents: Incident[] }>, atLeast: number, max: number): Array<{ incident: Incident; count: number }> {
  const by = new Map<string, { incident: Incident; count: number }>();
  for (const d of days) {
    for (const i of d.incidents) {
      if (i.lasting) continue;
      const x = by.get(i.key) ?? { incident: i, count: 0 };
      if (rank(i.reason) < rank(x.incident.reason)) x.incident = i;
      // going on after midnight: counted on the day it began
      const before = days.find((e) => Math.abs(e.to - d.from) <= 1000)?.incidents.find((e) => e.key === i.key);
      const goesOn = i.times[0].from <= d.from && !!before && before.times[before.times.length - 1].to >= d.from - 1000;
      x.count += i.times.length - (goesOn ? 1 : 0);
      by.set(i.key, x);
    }
  }
  return [...by.values()]
    .filter((x) => x.count >= atLeast)
    .sort((a, b) => rank(a.incident.reason) - rank(b.incident.reason) || b.count - a.count || (a.incident.key < b.incident.key ? -1 : 1))
    .slice(0, max);
}
