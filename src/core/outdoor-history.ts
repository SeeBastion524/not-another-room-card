// Shared, rarely refreshed running mean of the outdoor temperature (for the heating season).
// One history request per weather entity, at most every 6 hours, shared by all cards – no timers.
import type { HomeAssistant } from './types.js';
import { parseSeries } from './history.js';
import { SEASON_DAYS, dailyMeans, runningMean } from './season.js';

interface Entry {
  at: number;
  mean?: number;
  pending?: boolean;
}

const CACHE = new Map<string, Entry>();
const WAITING = new Map<string, Set<() => void>>();
const TTL = 6 * 3600_000;

/** running mean of the last days' outdoor temperature (°C); undefined while unknown – `onReady` fires once loaded */
export function outdoorMean(hass: HomeAssistant, entity: string, onReady: () => void): number | undefined {
  const now = Date.now();
  const c = CACHE.get(entity);
  if (c && (c.pending || now - c.at < TTL)) {
    if (c.pending) WAITING.get(entity)?.add(onReady);
    return c.mean;
  }
  CACHE.set(entity, { at: c?.at ?? 0, mean: c?.mean, pending: true });
  WAITING.set(entity, new Set([onReady]));
  void load(hass, entity).then((mean) => {
    CACHE.set(entity, { at: Date.now(), mean: mean ?? c?.mean });
    const w = WAITING.get(entity);
    WAITING.delete(entity);
    w?.forEach((f) => f());
  });
  return c?.mean;
}

type Raw = Record<string, Array<{ s?: string; a?: Record<string, unknown>; lu?: number; lc?: number }>>;

async function load(hass: HomeAssistant, entity: string): Promise<number | undefined> {
  const end = new Date();
  try {
    const data = await hass.callWS<Raw>({
      type: 'history/history_during_period',
      start_time: new Date(end.getTime() - (SEASON_DAYS + 1) * 86_400_000).toISOString(),
      end_time: end.toISOString(),
      entity_ids: [entity],
      include_start_time_state: true,
      significant_changes_only: false,
      minimal_response: false,
      no_attributes: false,
    });
    const attr = entity.startsWith('weather.') ? 'temperature' : undefined;
    const fahrenheit = String(hass.states[entity]?.attributes[attr ? 'temperature_unit' : 'unit_of_measurement'] ?? '').includes('F');
    const pts = parseSeries(data[entity], attr)
      .filter((p) => !Number.isNaN(p.v))
      .map((p) => ({ t: p.t, v: fahrenheit ? ((p.v - 32) * 5) / 9 : p.v }));
    return runningMean(dailyMeans(pts, end.getTime()));
  } catch {
    return undefined; // no recorder / excluded: the card keeps the plain behaviour
  }
}
