// Shared, rarely refreshed running mean of the outdoor temperature (for the heating season).
// One history request per weather entity, at most every 6 hours, shared by all cards – no timers.
import type { HomeAssistant } from './types.js';
import { fetchHistory, parseSeries, type RawEntry } from './history.js';
import { SEASON_DAYS, dailyMeans, runningMean } from './season.js';
import { clock, inPast, pastHistory } from './clock.js';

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
  const c = CACHE.get(entity);
  // replay: the mean of that day, else today's – the season hardly moves within a week
  if (inPast()) return pastMean(hass, entity) ?? c?.mean;
  const now = Date.now();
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

async function load(hass: HomeAssistant, entity: string): Promise<number | undefined> {
  const end = new Date();
  try {
    const data = await fetchHistory(hass, [entity], end.getTime() - (SEASON_DAYS + 1) * 86_400_000, end, { attributes: true });
    return runningMean(daysOf(hass, entity, data[entity], end.getTime()));
  } catch {
    return undefined; // no recorder / excluded: the card keeps the plain behaviour
  }
}

/** daily means (°C) before `now`, yesterday first */
function daysOf(hass: HomeAssistant, entity: string, entries: RawEntry[] | undefined, now: number): number[] {
  const attr = entity.startsWith('weather.') ? 'temperature' : undefined;
  const fahrenheit = String(hass.states[entity]?.attributes[attr ? 'temperature_unit' : 'unit_of_measurement'] ?? '').includes('F');
  const pts = parseSeries(entries, attr)
    .filter((p) => !Number.isNaN(p.v))
    .map((p) => ({ t: p.t, v: fahrenheit ? ((p.v - 32) * 5) / 9 : p.v }));
  return dailyMeans(pts, now);
}

/** a replayed day needs at least this many days before it, or one odd day would decide the season */
const MIN_PAST_DAYS = 3;
/** per loaded history: only complete days count, so the mean stays the same all day */
const PAST = new WeakMap<RawEntry[], Map<string, number | undefined>>();

function pastMean(hass: HomeAssistant, entity: string): number | undefined {
  const all = pastHistory(entity);
  if (!all) return undefined;
  const day = new Date(clock()).toDateString();
  const known = PAST.get(all) ?? new Map<string, number | undefined>();
  PAST.set(all, known);
  if (!known.has(day)) {
    const days = daysOf(hass, entity, all, clock());
    known.set(day, days.length >= MIN_PAST_DAYS ? runningMean(days) : undefined);
  }
  return known.get(day);
}
