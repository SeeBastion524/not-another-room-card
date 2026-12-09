// Room-climate interpretation (concept §9.3): comfort range, dew point, mould risk, airing hint.
// Pure logic, unit-tested. Sources: Umweltbundesamt (40–60 % r.F. as recommended range),
// DIN 4108-2 (mould-free if surface humidity < 80 %, minimum temperature factor fRsi = 0.70).
import type { HassEntity } from './types.js';
import { absoluteHumidity } from './humidity.js';
import { num } from './channel.js';

/** recommended relative humidity for living rooms (UBA) – fixed on purpose, the recommendation is general */
export const COMFORT_RH: readonly [number, number] = [40, 60];
/** DIN 4108-2 minimum temperature factor: the coldest spot (corner, thermal bridge) of a compliant wall */
export const SURFACE_FACTOR = 0.7;
/**
 * Temperature factor of the coldest wall spot by building state (`building:`): old = DIN minimum / thermal
 * bridges of unrenovated walls, standard = typical walls since the 1995 thermal insulation ordinance,
 * insulated = external insulation ≥ 10 cm (EnEV / GEG level).
 */
export const BUILDING_FACTOR = { old: 0.7, standard: 0.8, insulated: 0.87 } as const;
export type Building = keyof typeof BUILDING_FACTOR;
/** surface humidity thresholds for mould (DIN 4108-2: < 80 % is mould-free) */
export const SURFACE_RH_HIGH = 80;
export const SURFACE_RH_RAISED = 70;

/** saturation vapour pressure over water in hPa (Magnus) */
export function saturationPressure(tempC: number): number {
  return 6.112 * Math.exp((17.67 * tempC) / (tempC + 243.5));
}

/** dew point in °C (Magnus), undefined for implausible input */
export function dewPoint(tempC: number, rh: number): number | undefined {
  if (!Number.isFinite(tempC) || !Number.isFinite(rh) || rh <= 0 || rh > 100) return undefined;
  const g = Math.log(rh / 100) + (17.67 * tempC) / (tempC + 243.5);
  return (243.5 * g) / (17.67 - g);
}

/** temperature of the coldest wall spot: θsi = θe + fRsi · (θi − θe) */
export function surfaceTemp(indoor: number, outdoor: number, factor = SURFACE_FACTOR): number {
  return outdoor + factor * (indoor - outdoor);
}

/** relative humidity directly at a surface of temperature ts (same water content as the room air) */
export function surfaceHumidity(indoor: number, rh: number, ts: number): number {
  return Math.min(100, (rh * saturationPressure(indoor)) / saturationPressure(ts));
}

export type ComfortState = 'dry' | 'ok' | 'humid';

export function humidityComfort(rh: number): ComfortState {
  return rh < COMFORT_RH[0] ? 'dry' : rh > COMFORT_RH[1] ? 'humid' : 'ok';
}

export type RiskLevel = 'low' | 'raised' | 'high';

export interface MouldRisk {
  level: RiskLevel;
  /** estimated humidity at the coldest wall spot (only with an outdoor temperature) */
  surfaceRh?: number;
  dewPoint?: number;
}

/**
 * Mould risk. With an outdoor temperature colder than the room, the humidity at the coldest wall spot
 * (fRsi 0.7) is estimated – that is where mould starts. Without it (or in summer) fall back to the room
 * humidity: above 60 % raised, from 70 % high.
 */
export function mouldRisk(indoor: number, rh: number, outdoor?: number, factor = SURFACE_FACTOR): MouldRisk {
  const dp = dewPoint(indoor, rh);
  if (outdoor !== undefined && Number.isFinite(outdoor) && outdoor < indoor) {
    const s = surfaceHumidity(indoor, rh, surfaceTemp(indoor, outdoor, factor));
    return { level: s >= SURFACE_RH_HIGH ? 'high' : s >= SURFACE_RH_RAISED ? 'raised' : 'low', surfaceRh: s, dewPoint: dp };
  }
  return { level: rh >= 70 ? 'high' : rh > COMFORT_RH[1] ? 'raised' : 'low', dewPoint: dp };
}

export type AiringHint = 'helps' | 'dries' | undefined;

/**
 * Airing hint from absolute humidity inside vs. outside (g/m³):
 * 'helps' – room is humid or at risk and the outside air is clearly drier;
 * 'dries' – room is already dry and airing would dry it further (keep it short).
 */
export function airingHint(insideAh: number, outsideAh: number, rh: number, risk: RiskLevel): AiringHint {
  if ((rh > COMFORT_RH[1] || risk !== 'low') && outsideAh < insideAh - 1) return 'helps';
  if (rh < COMFORT_RH[0] && outsideAh < insideAh) return 'dries';
  return undefined;
}

export interface Outdoor {
  entity: string;
  temp: number;
  rh?: number;
}

const toC = (v: number, unit: unknown): number => (unit === '°F' ? ((v - 32) * 5) / 9 : v);

/**
 * Outdoor values: an explicit weather entity, otherwise found automatically – the home forecast
 * (`weather.forecast_home`, HA's default) or the first weather entity with temperature + humidity.
 */
export function findOutdoor(states: Record<string, HassEntity>, explicit?: string): Outdoor | undefined {
  const read = (id: string): Outdoor | undefined => {
    const s = states[id];
    if (!s) return undefined;
    const a = s.attributes;
    const t = num(a.temperature);
    if (t === undefined) return undefined;
    return { entity: id, temp: toC(t, a.temperature_unit), rh: num(a.humidity) };
  };
  if (explicit) return read(explicit);
  const home = read('weather.forecast_home');
  if (home?.rh !== undefined) return home;
  for (const id of Object.keys(states).sort()) {
    if (!id.startsWith('weather.')) continue;
    const o = read(id);
    if (o && o.rh !== undefined) return o;
  }
  return undefined;
}

export interface ClimateInsight {
  comfort: ComfortState;
  risk: MouldRisk;
  airing?: AiringHint;
  insideAh?: number;
  outdoor?: Outdoor;
}

export function climateInsight(indoor: number, rh: number, outdoor?: Outdoor, factor = SURFACE_FACTOR): ClimateInsight {
  const risk = mouldRisk(indoor, rh, outdoor?.temp, factor);
  const insideAh = absoluteHumidity(indoor, rh);
  const outsideAh = outdoor?.rh !== undefined ? absoluteHumidity(outdoor.temp, outdoor.rh) : undefined;
  return {
    comfort: humidityComfort(rh),
    risk,
    insideAh,
    outdoor,
    airing: insideAh !== undefined && outsideAh !== undefined ? airingHint(insideAh, outsideAh, rh, risk.level) : undefined,
  };
}

// ---------- cold storage (fridge / freezer) ----------
// BfR: fridge at most 7 °C, better below 5 °C; freezer −18 °C; every degree colder ≈ 6 % more power (Verbraucherzentrale).
export const FRIDGE_MAX = 7;
export const FRIDGE_IDEAL = 5;
export const FREEZER_TARGET = -18;

export type ColdKind = 'fridge' | 'freezer';

/** recommended band per kind – the same limits the advice uses (shown behind the history line) */
export const COLD_BAND: Record<ColdKind, readonly [number, number]> = {
  fridge: [4, FRIDGE_MAX],
  freezer: [FREEZER_TARGET - 2, FREEZER_TARGET],
};

/** a climate entity that only cools with a low maximum is a fridge or freezer zone (no names, no integrations) */
export function coldStorageKind(attrs: Record<string, unknown>): ColdKind | undefined {
  const max = num(attrs.max_temp);
  const modes = Array.isArray(attrs.hvac_modes) ? (attrs.hvac_modes as string[]) : [];
  if (max === undefined || max > 15) return undefined;
  if (modes.length && !modes.every((m) => m === 'cool' || m === 'off')) return undefined;
  return max <= -5 ? 'freezer' : 'fridge';
}

export type ColdAdvice = 'ok' | 'too_warm' | 'colder_than_needed';

export function coldAdvice(kind: ColdKind, current: number): ColdAdvice {
  const [lo, hi] = COLD_BAND[kind];
  return current > hi ? 'too_warm' : current < lo ? 'colder_than_needed' : 'ok';
}
