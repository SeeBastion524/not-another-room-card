// Hourly weather forecast for the summer airing advice (#137). Read via the `weather.get_forecasts` action with a
// response (HA has no forecast attribute any more), shared by all cards and refreshed at most every 30 minutes on the
// next render – no subscription and no timer per card (performance rules). The advice itself is pure and tested.
import type { HomeAssistant } from './types.js';

export interface HourTemp {
  /** start of the hour (ms) */
  t: number;
  temp: number;
  /** precipitation, its probability (%), gusts, UV index, condition – where the weather service has them (#194) */
  rain?: number;
  prob?: number;
  gust?: number;
  uv?: number;
  cond?: string;
}

const TTL = 30 * 60_000;
const HOUR = 3_600_000;
const CACHE = new Map<string, { at: number; hours?: HourTemp[]; pending?: boolean }>();
const WAITING = new Map<string, Set<() => void>>();

/** hourly temperatures of a weather entity (undefined until loaded, or if it has no hourly forecast) */
export function hourlyForecast(hass: HomeAssistant, entity: string, onReady: () => void): HourTemp[] | undefined {
  const now = Date.now();
  const c = CACHE.get(entity);
  if (c && (c.pending || now - c.at < TTL)) {
    if (c.pending) WAITING.get(entity)?.add(onReady);
    return c.hours;
  }
  CACHE.set(entity, { at: c?.at ?? 0, hours: c?.hours, pending: true });
  WAITING.set(entity, new Set([onReady]));
  void load(hass, entity).then((hours) => {
    CACHE.set(entity, { at: Date.now(), hours });
    const w = WAITING.get(entity);
    WAITING.delete(entity);
    w?.forEach((f) => f());
  });
  return c?.hours;
}

type RawHour = { datetime?: string; temperature?: number; precipitation?: number; precipitation_probability?: number; wind_gust_speed?: number; uv_index?: number; condition?: string };
type Raw = { response?: Record<string, { forecast?: RawHour[] }> };
const opt = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

async function load(hass: HomeAssistant, entity: string): Promise<HourTemp[] | undefined> {
  try {
    const r = await hass.callWS<Raw>({
      type: 'call_service',
      domain: 'weather',
      service: 'get_forecasts',
      service_data: { type: 'hourly' },
      target: { entity_id: entity },
      return_response: true,
    });
    const f = r?.response?.[entity]?.forecast;
    if (!Array.isArray(f)) return undefined;
    const hours = f
      .map((p) => ({ t: Date.parse(p.datetime ?? ''), temp: Number(p.temperature), rain: opt(p.precipitation), prob: opt(p.precipitation_probability), gust: opt(p.wind_gust_speed), uv: opt(p.uv_index), cond: p.condition }))
      .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.temp));
    return hours.length ? hours : undefined;
  } catch {
    // no hourly forecast for this entity (or the action failed): no advice, asked again after the TTL
    return undefined;
  }
}

/** outside must be at least this much cooler than the room for airing to be noticeable (user, 12.12.2026) */
export const AIRING_DELTA = 5;

export interface AiringWindow {
  /** start of the first worthwhile hour (≤ now: airing helps right now) */
  from: number;
  /** end of the last connected worthwhile hour */
  to: number;
  /** the window reaches the end of the look-ahead – no "until" */
  open: boolean;
  /** coolest outdoor temperature within the window */
  coolest: number;
}

/**
 * The next connected stretch of hours within `horizon` (24 h) in which it is at least `delta` K cooler outside than
 * in the room – temperature only (user, 12.12.2026: humidity would forbid airing almost always). undefined = none.
 */
export function airingWindow(hours: HourTemp[], indoor: number, now: number, delta = AIRING_DELTA, horizon = 24 * HOUR): AiringWindow | undefined {
  const end = now + horizon;
  const slots = hours.filter((h) => h.t + HOUR > now && h.t < end).sort((a, b) => a.t - b.t);
  const cool = (h: HourTemp): boolean => h.temp <= indoor - delta;
  const i = slots.findIndex(cool);
  if (i < 0) return undefined;
  let j = i;
  // connected: the next slot starts where this one ends (gaps in the forecast end the window)
  while (j + 1 < slots.length && cool(slots[j + 1]) && slots[j + 1].t - slots[j].t <= HOUR) j++;
  const to = slots[j].t + HOUR;
  return {
    from: slots[i].t,
    to,
    open: to >= end,
    coolest: Math.min(...slots.slice(i, j + 1).map((h) => h.temp)),
  };
}

/** "22 Uhr" / "10 PM" in the user's language */
export function hourLabel(t: number, lang: string): string {
  try {
    return new Intl.DateTimeFormat(lang, { hour: 'numeric' }).format(new Date(t));
  } catch {
    return `${new Date(t).getHours()}`;
  }
}

/** same calendar day as `now`? */
export function sameDay(a: number, b: number): boolean {
  const x = new Date(a);
  const y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}
