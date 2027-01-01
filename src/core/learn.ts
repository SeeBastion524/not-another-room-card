// Shared cache of learned silence limits per device (card and detail sheet read the same values).
// Learning = one history request per suspicious device, at most every few hours – no timers.
import type { HomeAssistant } from './types.js';
import { LEARN_DAYS, learnedLimit } from './staleness.js';
import { fetchHistory } from './history.js';
import { clock, inPast } from './clock.js';

interface Entry {
  at: number;
  limit?: number;
  pending?: boolean;
}

const CACHE = new Map<string, Entry>();
const TTL = 6 * 3600_000;
const MAX_ENTITIES = 8;

/** limit lookup for deviceHealth; marks devices that need learning (returned via `queue`) */
export function limitLookup(queue?: Set<string>) {
  return (deviceId: string, lastSeen: number, baseMs: number): number | 'pending' => {
    const c = CACHE.get(deviceId);
    if (c?.pending) return 'pending';
    // replay: a device's habit is the same as today, however long ago it was learned
    if (c?.limit !== undefined && (inPast() || Date.now() - c.at < TTL)) return c.limit;
    // only devices that get quiet are learned – everything else uses the base limit
    if (clock() - lastSeen <= baseMs / 2) return baseMs;
    if (!queue) return baseMs;
    // replay: only the wish is noted – whoever replays learns the device and asks again
    if (!inPast()) CACHE.set(deviceId, { at: Date.now(), pending: true });
    queue.add(deviceId);
    return 'pending';
  };
}


/** learns the limit for one device from the history of up to 8 of its entities */
export async function learnDevice(hass: HomeAssistant, deviceId: string, entityIds: string[], baseMs: number): Promise<void> {
  const ids = entityIds.slice(0, MAX_ENTITIES);
  const end = new Date();
  let limit = baseMs;
  try {
    const data = await fetchHistory(hass, ids, end.getTime() - LEARN_DAYS * 24 * 3600_000, end, { startState: false });
    const ts: number[] = [];
    for (const id of ids) for (const e of data[id] ?? []) ts.push(((e.lu ?? e.lc) ?? 0) * 1000);
    limit = learnedLimit(ts.filter((t) => t > 0), baseMs);
  } catch {
    /* no history (recorder off, excluded) – base limit */
  }
  CACHE.set(deviceId, { at: Date.now(), limit });
}
