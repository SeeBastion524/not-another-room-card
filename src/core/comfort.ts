// Room-climate interpretation (concept §9.3): comfort range, dew point, mould risk, airing hint.
// Pure logic, unit-tested. Sources: Umweltbundesamt (40–60 % r.F. as recommended range),
// DIN 4108-2 (mould-free if surface humidity < 80 %, minimum temperature factor fRsi = 0.70).
import type { HassEntity } from './types.js';
import type { Reason } from './reason.js';
import { absoluteHumidity, saturationPressure } from './humidity.js';
import { fromCelsius, num, perK, toCelsius } from './channel.js';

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

/** below this, dry air is worth an amber (the UBA band 40–60 % stays the comfort range, #186) – below DRY_CRIT red (#193) */
export const DRY_WARN = 35;
export const DRY_CRIT = 25;

export type RiskLevel = 'low' | 'raised' | 'high';

/**
 * The reason behind the humidity icon (#186). Green inside 40–60 %. Humid: amber only when the mould risk is raised –
 * in a well insulated house 62 % with a low risk is a quiet note, not a warning (without a temperature the room-air
 * rule decides: above 60 % = raised). Dry: amber below 35 %, between 35 and 40 % a quiet note.
 */
export function humidityReason(entity: string | undefined, rh: number, risk?: RiskLevel): Reason {
  const values = { value: rh, lo: COMFORT_RH[0], hi: COMFORT_RH[1], dry: DRY_WARN };
  const e = entity ? { entity } : {};
  if (rh < DRY_WARN) return { code: 'climate.humidity_dry', severity: rh < DRY_CRIT ? 'crit' : 'warn', ...e, values };
  if (rh < COMFORT_RH[0]) return { code: 'climate.humidity_low', severity: 'info', ...e, values };
  if (rh > COMFORT_RH[1]) {
    return risk === 'low' ? { code: 'climate.humidity_high', severity: 'info', ...e, values } : { code: 'climate.humidity_humid', severity: 'warn', ...e, values };
  }
  return { code: 'climate.humidity_ok', severity: 'ok', ...e, values };
}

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

/** mould risk as a reason: raised amber, high red – in an unheated room at most amber (nothing is broken there) */
export function mouldReason(risk: MouldRisk, unheated = false): Reason {
  const severity = risk.level === 'low' ? 'ok' : risk.level === 'high' && !unheated ? 'crit' : 'warn';
  const values: Record<string, number> = {};
  if (risk.surfaceRh !== undefined) values.surface_rh = risk.surfaceRh;
  if (risk.dewPoint !== undefined) values.dew_point = risk.dewPoint;
  return { code: `climate.mould_${risk.level}`, severity, values };
}

export type AiringHint = 'helps' | 'dries' | 'worse' | undefined;

/**
 * The relative humidity air of `rh` % at `from` °C has at `to` °C – the water stays, only the temperature changes
 * (vapour pressure kept). Over 100: it condenses. Shows the outside air in the room's terms (#205).
 */
export function rhAt(from: number, rh: number, to: number): number {
  return (rh * saturationPressure(from)) / saturationPressure(to);
}

/** "airing helps" from this many percentage points drier, "don't air" from this many wetter – in between no tip (#205) */
export const AIRING_HELPS = 5;
export const AIRING_WORSE = 3;

/**
 * Airing hint from the outside air at room temperature vs. the room's humidity – the same number the card shows, so
 * the tip and the number always agree (#205):
 * 'helps' – room is humid or at risk and the outside air is clearly drier;
 * 'worse' – room is humid or at risk and the outside air holds more water: airing brings it in (the summer cellar, #193);
 * 'dries' – room is already dry and airing would dry it further (keep it short).
 */
export function airingHint(rh: number, outsideHere: number, risk: RiskLevel): AiringHint {
  const humid = rh > COMFORT_RH[1] || risk !== 'low';
  if (humid && outsideHere <= rh - AIRING_HELPS) return 'helps';
  if (humid && outsideHere >= rh + AIRING_WORSE) return 'worse';
  if (rh < COMFORT_RH[0] && outsideHere < rh) return 'dries';
  return undefined;
}

export interface Outdoor {
  entity: string;
  temp: number;
  rh?: number;
}


/** what was found, per states object: several rules ask in one go, and HA makes a new object for every change (#234) */
const OUTDOOR = new WeakMap<object, Outdoor | null>();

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
    return { entity: id, temp: toCelsius(t, typeof a.temperature_unit === 'string' ? a.temperature_unit : undefined), rh: num(a.humidity) };
  };
  if (explicit) return read(explicit);
  const known = OUTDOOR.get(states);
  if (known !== undefined) return known ?? undefined;
  const ids = Object.keys(states).filter((id) => id.startsWith('weather.')).sort();
  let found: Outdoor | undefined;
  for (const id of ['weather.forecast_home', ...ids]) {
    const o = read(id);
    if (o?.rh === undefined) continue;
    found = o;
    break;
  }
  OUTDOOR.set(states, found ?? null);
  return found;
}

export interface ClimateInsight {
  /** room temperature (°C) and humidity (%) it was worked out for */
  indoor: number;
  rh: number;
  comfort: ComfortState;
  risk: MouldRisk;
  airing?: AiringHint;
  /** g/m³ inside and outside – the amount of water, the reason behind the tip */
  insideAh?: number;
  outsideAh?: number;
  /** the outside air's humidity at room temperature (%), over 100 = it condenses (#205) */
  outsideHere?: number;
  outdoor?: Outdoor;
}

export function climateInsight(indoor: number, rh: number, outdoor?: Outdoor, factor = SURFACE_FACTOR): ClimateInsight {
  const risk = mouldRisk(indoor, rh, outdoor?.temp, factor);
  const insideAh = absoluteHumidity(indoor, rh);
  const outsideAh = outdoor?.rh !== undefined ? absoluteHumidity(outdoor.temp, outdoor.rh) : undefined;
  const outsideHere = outdoor?.rh !== undefined && outsideAh !== undefined ? rhAt(outdoor.temp, outdoor.rh, indoor) : undefined;
  return {
    indoor,
    rh,
    comfort: humidityComfort(rh),
    risk,
    insideAh,
    outsideAh,
    outsideHere,
    outdoor,
    airing: insideAh !== undefined && outsideHere !== undefined ? airingHint(rh, outsideHere, risk.level) : undefined,
  };
}

/** the outside air would condense in the room – said instead of a number (as shown: whole percent) */
export function condenses(outsideHere: number): boolean {
  return Math.round(outsideHere) >= 100;
}

// ---------- room temperature by kind of room (#193) ----------

/** frost: [amber, red] at or below – heated rooms: the heating has failed; unheated rooms: the water pipes */
export const FROST: Record<'heated' | 'unheated', readonly [number, number]> = { heated: [10, 5], unheated: [3, 1] };
/** a heated room without a thermostat in HA: amber / red this far below its comfort range (summer would be red otherwise) */
export const COMFORT_OFF: readonly [number, number] = [3, 5];

export type RoomKind = 'heated' | 'unheated' | 'outdoor';

/** frost in the room (°C) – one code per kind, because the advice differs */
export function frostReason(entity: string | undefined, temp: number, kind: RoomKind): Reason | undefined {
  if (kind === 'outdoor') return undefined;
  const [warn, crit] = FROST[kind];
  if (temp > warn) return undefined;
  const e = entity ? { entity } : {};
  return { code: kind === 'heated' ? 'climate.frost_heating' : 'climate.frost_pipes', severity: temp <= crit ? 'crit' : 'warn', ...e, values: { temp } };
}

/**
 * Room temperature outside its comfort range where no thermostat judges it (#193):
 * heated without thermostat – 3 / 5 K below the range (above it the heat rule speaks);
 * unheated – only with a range set by hand, then as written: outside amber, 3 K beyond red.
 */
export function comfortTempReason(entity: string | undefined, temp: number, range: readonly [number, number], kind: RoomKind, own: boolean, thermostat: boolean): Reason | undefined {
  const [lo, hi] = range;
  const e = entity ? { entity } : {};
  const values = { temp, lo, hi };
  if (kind === 'heated' && !thermostat) {
    const below = lo - temp;
    if (below <= COMFORT_OFF[0]) return undefined;
    return { code: 'climate.temp_low', severity: below > COMFORT_OFF[1] ? 'crit' : 'warn', ...e, values };
  }
  if (kind === 'unheated' && own) {
    if (temp < lo) return { code: 'climate.temp_low', severity: lo - temp > 3 ? 'crit' : 'warn', ...e, values };
    if (temp > hi) return { code: 'climate.temp_high', severity: temp - hi > 3 ? 'crit' : 'warn', ...e, values };
  }
  return undefined;
}

// ---------- cold storage (fridge / freezer) ----------
// BfR: fridge at most 7 °C, better below 5 °C; freezer −18 °C; every degree colder ≈ 6 % more power (Verbraucherzentrale).
export const FRIDGE_MAX = 7;
/** … better below this (BfR) – only in the texts */
export const FRIDGE_BETTER = 5;
export const FREEZER_TARGET = -18;

export type ColdKind = 'fridge' | 'freezer';

/** recommended band per kind – the same limits the advice uses (shown behind the history line) */
export const COLD_BAND: Record<ColdKind, readonly [number, number]> = {
  fridge: [4, FRIDGE_MAX],
  freezer: [FREEZER_TARGET - 2, FREEZER_TARGET],
};

/**
 * The band in the user's unit. °F: whole degrees, exactly as the texts show them (39–45 °F, −4–0 °F) –
 * what is written is what counts, a freezer at 0 °F is not "warmer than 0 °F" (#202).
 */
export function coldBand(kind: ColdKind, unit?: string): readonly [number, number] {
  const [lo, hi] = COLD_BAND[kind];
  // + 0: −18 °C rounds to −0 °F
  const f = (c: number): number => Math.round(fromCelsius(c, unit)) + 0;
  return unit === '°F' ? [f(lo), f(hi)] : [lo, hi];
}

/**
 * a climate entity that only cools with a low maximum is a fridge or freezer zone (no names, no integrations);
 * `unit`: the system's temperature unit (max_temp comes in it, #202)
 */
export function coldStorageKind(attrs: Record<string, unknown>, unit?: string): ColdKind | undefined {
  const raw = num(attrs.max_temp);
  const max = raw === undefined ? undefined : toCelsius(raw, unit);
  const modes = Array.isArray(attrs.hvac_modes) ? (attrs.hvac_modes as string[]) : [];
  if (max === undefined || max > 15) return undefined;
  if (modes.length && !modes.every((m) => m === 'cool' || m === 'off')) return undefined;
  return max <= -5 ? 'freezer' : 'fridge';
}

export type ColdAdvice = 'ok' | 'too_warm' | 'colder_than_needed';

/** against the recommendation; `current` in `unit` (°C if not given) */
export function coldAdvice(kind: ColdKind, current: number, unit?: string): ColdAdvice {
  const [lo, hi] = coldBand(kind, unit);
  return current > hi ? 'too_warm' : current < lo ? 'colder_than_needed' : 'ok';
}

/** a zone above its own setpoint by more than this is not holding it (door open, cooling fault) */
export const COLD_HOLD = 1;

/**
 * A fridge/freezer zone as a reason; `current`/`target` in `unit` (°C if not given). With its setpoint known (#186): amber only when it does **not hold its own
 * setpoint** – a setpoint set warmer than recommended on purpose is no fault, just a quiet note. Without a setpoint:
 * against the recommendation as before. Colder than needed is only a note (costs power, spoils nothing).
 */
export function coldReason(kind: ColdKind, current: number, entity: string, label?: string, target?: number, unit?: string): Reason {
  // in the unit HA shows, against the band as the texts show it; the 1 K hold converted (#202)
  const values: Record<string, number | string> = { kind, temp: current, ...(label ? { label } : {}), ...(target !== undefined ? { target } : {}) };
  if (target !== undefined) {
    const [lo, hi] = coldBand(kind, unit);
    if (current > target + COLD_HOLD * perK(unit)) return { code: 'cold.not_holding', severity: 'warn', entity, values };
    if (target > hi) return { code: 'cold.setpoint_high', severity: 'info', entity, values };
    if (current < lo) return { code: 'cold.colder_than_needed', severity: 'info', entity, values };
    return { code: 'cold.ok', severity: 'ok', entity, values };
  }
  const a = coldAdvice(kind, current, unit);
  return { code: `cold.${a}`, severity: a === 'too_warm' ? 'warn' : a === 'ok' ? 'ok' : 'info', entity, values };
}
