// Connection quality over 24 h ("Wackelkontakt"): a device that is connected right now, but dropped out
// repeatedly. From the HA history (the recorder keeps recording while a wall panel sleeps), one request per
// card for all its devices, at most once an hour – no timers.
import type { HomeAssistant } from './types.js';
import { parseAvailability, parseSeries, type RawEntry } from './history.js';

export const LINK_WINDOW_MS = 24 * 3600_000;
const TTL = 3600_000;

/**
 * Thresholds. Only SHORT outages count – a device switched off or away for hours (NAS powered down, phone
 * not at home) is not unstable, it is off. Amber: more than 3 short outages or more than 1 % of the day;
 * red: more than 10 or more than 5 %. A device that is disconnected right now is never "unstable".
 */
export const FLAKY = { shortMs: 30 * 60_000, warnCount: 3, critCount: 10, warnShare: 0.01, critShare: 0.05 } as const;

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
  const share = st.downMs / windowMs;
  if (st.outages > FLAKY.critCount || share > FLAKY.critShare) return 'crit';
  if (st.outages > FLAKY.warnCount || share > FLAKY.warnShare) return 'warn';
  return 'ok';
}

/** what is measured: a connection entity (on / connected / home = up) or the reachability of any entity */
export interface LinkSource {
  entity: string;
  reach: boolean;
}

/** short outages over the window from raw history */
export function linkStat(entries: RawEntry[] | undefined, reach: boolean, now: number, windowMs = LINK_WINDOW_MS): LinkStat | undefined {
  const pts = (reach ? parseAvailability(entries) : parseSeries(entries)).filter((p) => p.t <= now);
  if (!pts.length) return undefined;
  const t0 = now - windowMs;
  const isUp = (v: number): boolean => Number.isFinite(v) && v > 0;
  let outages = 0;
  let downMs = 0;
  let downSince: number | undefined;
  for (const p of pts) {
    if (!isUp(p.v)) {
      if (downSince === undefined) downSince = p.t;
    } else if (downSince !== undefined) {
      const d = p.t - downSince;
      // only short outages that started inside the window are "flaky"
      if (d > 0 && d < FLAKY.shortMs && downSince >= t0) {
        outages++;
        downMs += d;
      }
      downSince = undefined;
    }
  }
  return { up: isUp(pts[pts.length - 1].v), outages, downMs };
}

interface Entry {
  at: number;
  stat?: LinkStat;
}
const CACHE = new Map<string, Entry>();
const PENDING = new Set<string>();
const key = (s: LinkSource): string => `${s.entity}|${s.reach ? 'r' : 'l'}`;

/**
 * Stats for `sources` from the cache; loads the missing or outdated ones in one request and calls `onReady`
 * when they arrive. Undefined entries: not known yet.
 */
export function linkStats(hass: HomeAssistant, sources: LinkSource[], onReady: () => void): Map<string, LinkStat | undefined> {
  const now = Date.now();
  const out = new Map<string, LinkStat | undefined>();
  const load: LinkSource[] = [];
  for (const s of sources) {
    const c = CACHE.get(key(s));
    out.set(s.entity, c?.stat);
    if ((!c || now - c.at > TTL) && !PENDING.has(key(s))) load.push(s);
  }
  if (load.length) {
    load.forEach((s) => PENDING.add(key(s)));
    void fetchStats(hass, load, now).then((res) => {
      for (const s of load) {
        PENDING.delete(key(s));
        // a failed request keeps the old value and retries after the TTL
        CACHE.set(key(s), { at: Date.now(), stat: res ? res.get(s.entity) : CACHE.get(key(s))?.stat });
      }
      onReady();
    });
  }
  return out;
}

async function fetchStats(hass: HomeAssistant, sources: LinkSource[], now: number): Promise<Map<string, LinkStat | undefined> | undefined> {
  try {
    const ids = [...new Set(sources.map((s) => s.entity))];
    const data = await hass.callWS<Record<string, RawEntry[]>>({
      type: 'history/history_during_period',
      start_time: new Date(now - LINK_WINDOW_MS).toISOString(),
      end_time: new Date(now).toISOString(),
      entity_ids: ids,
      include_start_time_state: true,
      significant_changes_only: true,
      minimal_response: true,
      no_attributes: true,
    });
    const out = new Map<string, LinkStat | undefined>();
    for (const s of sources) out.set(s.entity, linkStat(data[s.entity], s.reach, now));
    return out;
  } catch {
    return undefined;
  }
}
