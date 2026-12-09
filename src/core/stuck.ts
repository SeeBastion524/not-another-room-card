// "Erreicht Soll nicht" over a day: a room that keeps catching up (amber) without ever getting there is a
// defect (heating curve, supply temperature, valve, undersized heater) – the short regulation window cannot
// see that. Judged from the HA history: did the room hold the setpoint that applied at the time (night
// setback included) for at least one hour at a stretch? Pure logic + a small hourly cache.
import type { HomeAssistant } from './types.js';
import type { Point, RawEntry } from './history.js';

export const STUCK_RUN_MS = 3600_000;
const TTL = 3600_000;

export interface ReachResult {
  /** last moment the setpoint was held (ms), if ever in the data */
  lastAt?: number;
  /** held for at least `runMs` at a stretch somewhere in the data */
  held: boolean;
  /** first moment both values were known */
  from?: number;
}

/**
 * Step series `cur` and `tgt` (value holds until the next point). Heating: held while cur ≥ tgt − tol;
 * cooling: while cur ≤ tgt + tol.
 */
export function reachHistory(cur: Point[], tgt: Point[], dir: 'heat' | 'cool', tol: number, now: number, runMs = STUCK_RUN_MS): ReachResult {
  const times = [...new Set([...cur, ...tgt].map((p) => p.t))].filter((t) => t <= now).sort((a, b) => a - b);
  const at = (pts: Point[], t: number): number | undefined => {
    let v: number | undefined;
    for (const p of pts) {
      if (p.t > t) break;
      v = Number.isNaN(p.v) ? undefined : p.v;
    }
    return v;
  };
  let from: number | undefined;
  let lastAt: number | undefined;
  let runStart: number | undefined;
  let held = false;
  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    const end = i + 1 < times.length ? times[i + 1] : now;
    const c = at(cur, t);
    const g = at(tgt, t);
    if (c === undefined || g === undefined) {
      runStart = undefined;
      continue;
    }
    if (from === undefined) from = t;
    const ok = dir === 'heat' ? c >= g - tol : c <= g + tol;
    if (!ok) {
      runStart = undefined;
      continue;
    }
    if (runStart === undefined) runStart = t;
    lastAt = end;
    if (end - runStart >= runMs) held = true;
  }
  return { lastAt, held, from };
}

/** stuck: enough data for the window, and the setpoint was never held for an hour */
export function isStuck(r: ReachResult, now: number, windowMs: number): boolean {
  return !r.held && r.from !== undefined && r.from <= now - windowMs + STUCK_RUN_MS;
}

interface Entry {
  at: number;
  data?: RawEntry[];
}
const CACHE = new Map<string, Entry>();
const PENDING = new Set<string>();

/** raw history of `entity` over `windowMs` (with attributes when needed), cached for an hour */
export function dayHistory(hass: HomeAssistant, entity: string, attributes: boolean, windowMs: number, onReady: () => void): RawEntry[] | undefined {
  const key = `${entity}|${attributes ? 'a' : ''}|${windowMs}`;
  const c = CACHE.get(key);
  const now = Date.now();
  if ((!c || now - c.at > TTL) && !PENDING.has(key)) {
    PENDING.add(key);
    void hass
      .callWS<Record<string, RawEntry[]>>({
        type: 'history/history_during_period',
        start_time: new Date(now - windowMs).toISOString(),
        end_time: new Date(now).toISOString(),
        entity_ids: [entity],
        include_start_time_state: true,
        significant_changes_only: false,
        minimal_response: !attributes,
        no_attributes: !attributes,
      })
      .then(
        (d) => CACHE.set(key, { at: Date.now(), data: d[entity] ?? [] }),
        () => CACHE.set(key, { at: Date.now(), data: c?.data }),
      )
      .finally(() => {
        PENDING.delete(key);
        onReady();
      });
  }
  return c?.data;
}
