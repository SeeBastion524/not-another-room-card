// Outdoor card (#194): what to do in the next hours – not a weather card. Official warnings (DWD, Meteoalarm) come
// first; where one is configured, it alone speaks about wind, rain, ice and frost ("compatibility before own rules").
// Pure and tested: the card hands in the current values and the hourly forecast.
import type { HassEntity } from './types.js';
import type { Reason, ReasonCode } from './reason.js';
import type { HourTemp } from './forecast.js';

const HOUR = 3_600_000;

/** [amber, red] – gusts km/h (DWD: Sturmböen, schwere Sturmböen), heavy rain mm/h (DWD), UV index (WHO) */
export const GUSTS = [65, 90] as const;
export const HEAVY_RAIN = [15, 25] as const;
export const UV = [6, 8] as const;
export const SEVERE_FROST = -10;
/** rain this likely within 3 h: a tip */
export const RAIN_SOON = 70;

/** km/h per wind unit HA uses; an unknown unit counts as km/h */
const KMH: Record<string, number> = { 'm/s': 3.6, mph: 1.609, kn: 1.852, 'ft/s': 1.097 };
const toKmh = (v: number, unit?: string): number => v * (KMH[unit ?? ''] ?? 1);
const WET = /rain|pour|snow|hail|lightning/;

/**
 * Official warnings, most severe first: a DWD sensor (state 0–4, `warning_<x>_*`) or a Meteoalarm binary sensor
 * (`awareness_level` "3; orange; Severe"). DWD 1–2 amber, 3–4 red; Meteoalarm yellow/orange amber, red red.
 */
export function officialWarnings(states: Record<string, HassEntity>, ids: string[]): Reason[] {
  const out: Reason[] = [];
  for (const entity of ids) {
    const s = states[entity];
    if (!s) continue;
    const a = s.attributes;
    if (entity.startsWith('binary_sensor.')) {
      const level = parseInt(String(a.awareness_level ?? ''), 10);
      if (s.state !== 'on' || !(level >= 2)) continue;
      out.push(warning(entity, level >= 4, String(a.headline ?? a.event ?? ''), a.expires));
      continue;
    }
    for (let x = 1; x <= Number(a.warning_count ?? 0); x++) {
      const level = Number(a[`warning_${x}_level`] ?? 0);
      if (level >= 1) out.push(warning(entity, level >= 3, String(a[`warning_${x}_headline`] ?? a[`warning_${x}_name`] ?? ''), a[`warning_${x}_end`]));
    }
  }
  return out.sort((p, q) => (q.severity === 'crit' ? 1 : 0) - (p.severity === 'crit' ? 1 : 0));
}

function warning(entity: string, red: boolean, text: string, end: unknown): Reason {
  const until = Date.parse(String(end ?? ''));
  return { code: 'weather.warning', severity: red ? 'crit' : 'warn', entity, values: { text, ...(Number.isFinite(until) ? { until } : {}) } };
}

export interface WeatherNow {
  /** in `tempUnit`, like the forecast */
  temp?: number;
  gust?: number;
  uv?: number;
  condition?: string;
  windUnit?: string;
  /** precipitation unit of the forecast: mm or in */
  rainUnit?: string;
  /** temperature unit of now and the forecast (°C / °F) */
  tempUnit?: string;
}

/**
 * Own limits from the current values and the hourly forecast: gusts, heavy rain, ice (6 h), severe frost (12 h) –
 * silent with an official warning configured; UV (6 h) always. Tips (info): frost tonight (12 h), rain soon (3 h).
 */
export function weatherReasons(now: WeatherNow, hours: HourTemp[] | undefined, t0: number, official: boolean): Reason[] {
  const next = (h: number): HourTemp[] => (hours ?? []).filter((x) => x.t + HOUR > t0 && x.t < t0 + h * HOUR);
  const c = (v: number): number => (now.tempUnit === '°F' ? ((v - 32) * 5) / 9 : v);
  const out: Reason[] = [];
  /** the highest of now and the next h hours, judged in metric units, said in the user's – from the hour it starts */
  const peak = (code: ReasonCode, cur: number | undefined, h: number, pick: (x: HourTemp) => number | undefined, [warn, crit]: readonly [number, number], metric = (v: number) => v, unit?: string): void => {
    let best: { v: number; at?: number } | undefined = cur !== undefined ? { v: cur } : undefined;
    for (const x of next(h)) {
      const v = pick(x);
      if (v !== undefined && (!best || v > best.v)) best = { v, at: x.t > t0 ? x.t : undefined };
    }
    const m = best && metric(best.v);
    if (best && m! >= warn) out.push({ code, severity: m! >= crit ? 'crit' : 'warn', values: { value: best.v, ...(unit ? { unit } : {}), ...(best.at ? { at: best.at } : {}) } });
  };
  if (!official) {
    peak('weather.gusts', now.gust, 6, (x) => x.gust, GUSTS, (v) => toKmh(v, now.windUnit), now.windUnit ?? 'km/h');
    peak('weather.heavy_rain', undefined, 6, (x) => x.rain, HEAVY_RAIN, (v) => (now.rainUnit === 'in' ? v * 25.4 : v), now.rainUnit ?? 'mm');
    // ice: at or below 0 °C with something falling – now or within 6 h
    const cur = now.temp !== undefined ? c(now.temp) : undefined;
    const iceNow = cur !== undefined && cur <= 0 && WET.test(now.condition ?? '');
    const ice = iceNow ? { t: t0 } : next(6).find((x) => c(x.temp) <= 0 && ((x.rain ?? 0) > 0 || WET.test(x.cond ?? '')));
    if (ice) out.push({ code: 'weather.ice', severity: 'warn', values: ice.t > t0 ? { at: ice.t } : {} });
    // the coldest of now and the next 12 h
    const unit = now.tempUnit ?? '°C';
    let low = cur !== undefined ? { c: cur, v: now.temp!, t: t0 } : undefined;
    for (const x of next(12)) if (!low || c(x.temp) < low.c) low = { c: c(x.temp), v: x.temp, t: x.t };
    const at: Record<string, number> = low && low.t > t0 ? { at: low.t } : {};
    if (low && low.c <= SEVERE_FROST) out.push({ code: 'weather.frost_severe', severity: 'warn', values: { value: low.v, unit, ...at } });
    // frost tonight: a tip while it is still above zero (in winter frost outside is normal)
    else if (low && low.c <= 0 && (cur ?? 1) > 0) out.push({ code: 'weather.frost_tonight', severity: 'info', values: { value: low.v, unit, ...at } });
  }
  peak('weather.uv', now.uv, 6, (x) => x.uv, UV);
  const soon = WET.test(now.condition ?? '') ? undefined : next(3).find((x) => (x.prob ?? 0) >= RAIN_SOON);
  // heavy rain says it already
  if (soon && !out.some((r) => r.code === 'weather.heavy_rain')) out.push({ code: 'weather.rain_soon', severity: 'info', values: soon.t > t0 ? { at: soon.t } : {} });
  return out;
}
