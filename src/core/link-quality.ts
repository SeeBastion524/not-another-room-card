// Connection quality over 24 h ("Wackelkontakt"): a device that is connected right now, but dropped out
// repeatedly. From the HA history (the recorder keeps recording while a wall panel sleeps), one request per
// card for all its devices, at most once an hour – no timers.
import type { HomeAssistant } from './types.js';
import { fetchHistory, parseAvailability, parseSeries, type RawEntry } from './history.js';
import { reachability } from './reachability.js';

export const LINK_WINDOW_MS = 24 * 3600_000;
const TTL = 3600_000;

/**
 * Thresholds. Only SHORT outages count – a device switched off or away for hours (NAS powered down, phone
 * not at home) is not unstable, it is off. Amber: more than 3 short outages or more than 1 % of the day;
 * red: more than 10 or more than 5 %. The shares need at least 2 outages – one outage is no loose contact (#209).
 * A device that is disconnected right now is never "unstable".
 */
export const FLAKY = { shortMs: 30 * 60_000, warnCount: 3, critCount: 10, warnShare: 0.01, critShare: 0.05, minForShare: 2 } as const;

export interface LinkStat {
  /** connected right now (last value) */
  up: boolean;
  /** outages shorter than FLAKY.shortMs within the window (an ongoing one is not counted) */
  outages: number;
  /** their total duration */
  downMs: number;
}

export type FlakyLevel = 'ok' | 'warn' | 'crit';

export function flakyLevel(st: LinkStat | undefined, windowMs = LINK_WINDOW_MS): FlakyLevel {
  if (!st || !st.up) return 'ok';
  // one outage is no loose contact: the share only counts from two (#209)
  const share = st.outages >= FLAKY.minForShare ? st.downMs / windowMs : 0;
  if (st.outages > FLAKY.critCount || share > FLAKY.critShare) return 'crit';
  if (st.outages > FLAKY.warnCount || share > FLAKY.warnShare) return 'warn';
  return 'ok';
}

/** what is measured: a connection entity (on / connected / home = up) or the reachability of any entity */
export interface LinkSource {
  entity: string;
  reach: boolean;
}

/** short outages over the window from raw history – over the one reachability model (C2) */
export function linkStat(entries: RawEntry[] | undefined, reach: boolean, now: number, windowMs = LINK_WINDOW_MS): LinkStat | undefined {
  const pts = (reach ? parseAvailability(entries) : parseSeries(entries)).filter((p) => p.t <= now);
  if (!pts.length) return undefined;
  const r = reachability(pts, now - windowMs, now, { shortMs: FLAKY.shortMs });
  return { up: r.up === true, outages: r.shortOutages, downMs: r.shortDownMs };
}

interface Entry {
  at: number;
  stat?: LinkStat;
}
export const CACHE = new Map<string, Entry>();
/** on its way: who wants to know when it is there – another card may have asked for the same device first */
const PENDING = new Map<string, Set<() => void>>();
const key = (s: LinkSource, daysAgo = 0): string => `${s.entity}|${s.reach ? 'r' : 'l'}${daysAgo || ''}`;

/** is the answer for one of them still on its way? (a failed request is an answer, too) */
export const linksPending = (sources: LinkSource[], daysAgo = 0): boolean => sources.some((s) => !CACHE.has(key(s, daysAgo)));

/**
 * Stats for `sources` from the cache; loads the missing or outdated ones in one request and calls `onReady`
 * when they arrive. Undefined entries: not known yet. `daysAgo` 1: the 24 h before the last 24 h.
 */
export function linkStats(hass: HomeAssistant, sources: LinkSource[], onReady: () => void, daysAgo = 0): Map<string, LinkStat | undefined> {
  const now = Date.now();
  const out = new Map<string, LinkStat | undefined>();
  const load: LinkSource[] = [];
  for (const s of sources) {
    const c = CACHE.get(key(s, daysAgo));
    out.set(s.entity, c?.stat);
    const pending = PENDING.get(key(s, daysAgo));
    if (pending) pending.add(onReady);
    else if (!c || now - c.at > TTL) load.push(s);
  }
  if (load.length) {
    load.forEach((s) => PENDING.set(key(s, daysAgo), new Set([onReady])));
    void fetchStats(hass, load, now - daysAgo * LINK_WINDOW_MS).then((res) => {
      const waiting = new Set<() => void>();
      for (const s of load) {
        PENDING.get(key(s, daysAgo))?.forEach((f) => waiting.add(f));
        PENDING.delete(key(s, daysAgo));
        // a failed request keeps the old value and retries after the TTL
        CACHE.set(key(s, daysAgo), { at: Date.now(), stat: res ? res.get(s.entity) : CACHE.get(key(s, daysAgo))?.stat });
      }
      waiting.forEach((f) => f());
    });
  }
  return out;
}

async function fetchStats(hass: HomeAssistant, sources: LinkSource[], now: number): Promise<Map<string, LinkStat | undefined> | undefined> {
  try {
    const ids = [...new Set(sources.map((s) => s.entity))];
    const data = await fetchHistory(hass, ids, now - LINK_WINDOW_MS, now, { significant: true });
    const out = new Map<string, LinkStat | undefined>();
    for (const s of sources) out.set(s.entity, linkStat(data[s.entity], s.reach, now));
    return out;
  } catch {
    return undefined;
  }
}
