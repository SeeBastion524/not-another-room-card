// Shared cache of learned silence limits per device (card and detail sheet read the same values).
// Learning = one history request per suspicious device, at most every few hours – no timers.
import type { HomeAssistant } from './types.js';
import { LEARN_DAYS, learnedLimit } from './staleness.js';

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
    const now = Date.now();
    const c = CACHE.get(deviceId);
    if (c?.pending) return 'pending';
    if (c && c.limit !== undefined && now - c.at < TTL) return c.limit;
    // only devices that get quiet are learned – everything else uses the base limit
    if (now - lastSeen <= baseMs / 2) return baseMs;
    if (!queue) return baseMs;
    CACHE.set(deviceId, { at: now, pending: true });
    queue.add(deviceId);
    return 'pending';
  };
}

type Raw = Record<string, Array<{ lu?: number; lc?: number }>>;

/** learns the limit for one device from the history of up to 8 of its entities */
export async function learnDevice(hass: HomeAssistant, deviceId: string, entityIds: string[], baseMs: number): Promise<void> {
  const ids = entityIds.slice(0, MAX_ENTITIES);
  const end = new Date();
  let limit = baseMs;
  try {
    const data = await hass.callWS<Raw>({
      type: 'history/history_during_period',
      start_time: new Date(end.getTime() - LEARN_DAYS * 24 * 3600_000).toISOString(),
      end_time: end.toISOString(),
      entity_ids: ids,
      include_start_time_state: false,
      significant_changes_only: false,
      minimal_response: true,
      no_attributes: true,
    });
    const ts: number[] = [];
    for (const id of ids) for (const e of data[id] ?? []) ts.push(((e.lu ?? e.lc) ?? 0) * 1000);
    limit = learnedLimit(ts.filter((t) => t > 0), baseMs);
  } catch {
    /* no history (recorder off, excluded) – base limit */
  }
  CACHE.set(deviceId, { at: Date.now(), limit });
}
