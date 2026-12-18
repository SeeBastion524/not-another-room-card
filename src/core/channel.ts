// Pure logic for actual/target channels, deviation and "active" (concept §7.3).
// No Lit / DOM here – unit-tested in test/.
import type { HassEntity } from './types.js';
import type { Aggregate, Channel, DeviationSemantics, MemberRef } from './config/types.js';
import type { Reason } from './reason.js';

export type States = Record<string, HassEntity | undefined>;

export interface ChannelReading {
  current?: number;
  target?: number;
  humidity?: number;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  /** entity providing the current value (for more-info / device lookup) */
  sourceId?: string;
  unavailable: boolean;
}

export type Deviation = 'neutral' | 'cold' | 'warm' | 'warn' | 'crit' | 'unknown';
export type Activity = 'heating' | 'cooling' | 'idle' | 'unknown';

const UNAVAILABLE = new Set(['unavailable', 'unknown']);

export function num(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

/**
 * Physically plausible temperature. Some integrations report sentinels when there is no
 * reading (e.g. Miele −327.68 / −32768) – those must never be shown or plotted.
 */
export function isPlausibleTemp(v: number | undefined): v is number {
  return v !== undefined && v > -100 && v < 150;
}

/** degrees of this unit per kelvin: limits are written in K, readings come in the unit HA shows (#202) */
export function perK(unit: string | undefined): number {
  return unit === '°F' ? 1.8 : 1;
}

/** a temperature in °C – the limits (frost, heat, fridge) are °C */
export function toCelsius(v: number, unit: string | undefined): number {
  return unit === '°F' ? ((v - 32) * 5) / 9 : v;
}

/** a °C limit in the user's unit, for texts and scales */
export function fromCelsius(c: number, unit: string | undefined): number {
  return unit === '°F' ? (c * 9) / 5 + 32 : c;
}

function temp(v: unknown): number | undefined {
  const n = num(v);
  return isPlausibleTemp(n) ? n : undefined;
}

export function isUnavailableState(s: HassEntity | undefined): boolean {
  return !s || UNAVAILABLE.has(s.state);
}

function targetOf(s: HassEntity | undefined): number | undefined {
  if (!s || isUnavailableState(s)) return undefined;
  if (s.entity_id.startsWith('climate.') || s.entity_id.startsWith('water_heater.')) return temp(s.attributes.temperature);
  return num(s.state);
}

/**
 * Actual and target of a channel, in the unit HA shows. `unit`: the system's temperature unit – thermostats carry
 * none of their own (HA converts them), so without it a °F system would be read as °C (#202).
 */
export function readChannel(states: States, ch: Channel, unit = '°C'): ChannelReading {
  const r: ChannelReading = { unavailable: false };
  if (ch.climate) {
    const c = states[ch.climate];
    r.sourceId = ch.climate;
    if (isUnavailableState(c)) return { ...r, unavailable: true };
    const a = c!.attributes;
    r.current = temp(a.current_temperature);
    r.target = temp(a.temperature);
    r.humidity = num(a.current_humidity);
    r.min = num(a.min_temp);
    r.max = num(a.max_temp);
    r.step = num(a.target_temp_step);
    r.unit = typeof a.temperature_unit === 'string' ? a.temperature_unit : unit;
  }
  if (ch.current) {
    const s = states[ch.current];
    r.sourceId = ch.current;
    if (isUnavailableState(s)) return { ...r, current: undefined, unavailable: true };
    const u = s!.attributes.unit_of_measurement;
    if (typeof u === 'string') r.unit = u;
    const v = num(s!.state);
    r.current = typeof u === 'string' && /°|K$/.test(u) ? temp(v) : v;
  }
  if (ch.target) r.target = targetOf(states[ch.target]);
  if (r.current === undefined) r.unavailable = true;
  return r;
}

/**
 * Deviation of actual from target (colour, concept §7.3). `tolerance`: set by the user, in the unit they see;
 * without it `defaultK` kelvin (converted for °F, #202).
 */
export function deviation(
  r: ChannelReading,
  semantics: DeviationSemantics = 'comfort',
  tolerance?: number,
  defaultK = 0.5,
): Deviation {
  if (r.unavailable || r.current === undefined) return 'unknown';
  if (r.target === undefined) return 'neutral';
  tolerance ??= defaultK * perK(r.unit);
  const d = r.current - r.target;
  if (Math.abs(d) <= tolerance) return 'neutral';
  if (semantics === 'limit') {
    // e.g. fridge: only "too warm" matters
    if (d <= 0) return 'neutral';
    return d > tolerance * 3 ? 'crit' : 'warn';
  }
  return d < 0 ? 'cold' : 'warm';
}

/** a temperature unit (°C, °F, K): differences of it are kelvin */
export function isTempUnit(unit: string | undefined): boolean {
  return unit === undefined || unit === '°C' || unit === '°F' || unit === 'K' || unit === '°';
}

/**
 * a yellow or red channel (`deviation_semantics: limit`, e.g. a fridge zone too warm) as a reason (C1).
 * `delta` in K (shown in the user's unit, #202); another quantity keeps its own unit in `unit`.
 */
export function deviationReason(r: ChannelReading, dev: Deviation, entity: string, label?: string): Reason | undefined {
  if ((dev !== 'warn' && dev !== 'crit') || r.current === undefined || r.target === undefined) return undefined;
  const temp = isTempUnit(r.unit);
  const delta = (r.current - r.target) / (temp ? perK(r.unit) : 1);
  return { code: `deviation.${dev}`, severity: dev, entity, values: { delta, ...(temp ? {} : { unit: r.unit! }), ...(label ? { label } : {}) } };
}

/** Is the channel actively heating/cooling? Fallback chain: hvac_action → actuators → actual vs target. */
export function activity(states: States, ch: Channel, r: ChannelReading, tolerance?: number): Activity {
  if (ch.climate) {
    const action = states[ch.climate]?.attributes.hvac_action;
    if (action === 'heating' || action === 'preheating') return 'heating';
    if (action === 'cooling') return 'cooling';
    if (typeof action === 'string' && action !== '') return 'idle';
  }
  if (ch.actuators?.members.length) {
    const vals = ch.actuators.members.map((m) => num(states[m.entity]?.state));
    if (vals.some((v) => v !== undefined && v > 0)) return 'heating';
    if (vals.every((v) => v !== undefined)) return 'idle';
  }
  if (r.current !== undefined && r.target !== undefined) {
    if (r.current < r.target - (tolerance ?? 0.5 * perK(r.unit))) return 'heating';
    return 'idle';
  }
  return 'unknown';
}

const ON_STATES = new Set(['on', 'open', 'opening', 'home', 'heat', 'heating', 'cool', 'playing', 'unlocked', 'detected']);

export function isActiveState(state: string | undefined, numeric?: number): boolean {
  if (numeric !== undefined) return numeric > 0;
  return state !== undefined && ON_STATES.has(state);
}

export interface GroupValue {
  value?: number;
  /** per member: numeric value (or 1/0 for on/off), undefined if unavailable */
  members: Array<number | undefined>;
  activeCount: number;
  unavailableCount: number;
}

export function aggregate(states: States, members: MemberRef[], agg: Aggregate): GroupValue {
  const vals = members.map((m) => {
    const s = states[m.entity];
    if (isUnavailableState(s)) return undefined;
    const n = num(s!.state);
    return n !== undefined ? n : isActiveState(s!.state) ? 1 : 0;
  });
  const ok = vals.filter((v): v is number => v !== undefined);
  const activeCount = ok.filter((v) => v > 0).length;
  const res: GroupValue = { members: vals, activeCount, unavailableCount: vals.length - ok.length };
  if (!ok.length) return res;
  const sorted = [...ok].sort((a, b) => a - b);
  switch (agg) {
    case 'mean': res.value = ok.reduce((a, b) => a + b, 0) / ok.length; break;
    case 'median': {
      const mid = Math.floor(sorted.length / 2);
      res.value = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      break;
    }
    case 'min': res.value = sorted[0]; break;
    case 'max': res.value = sorted[sorted.length - 1]; break;
    case 'sum': res.value = ok.reduce((a, b) => a + b, 0); break;
    case 'any': res.value = activeCount > 0 ? 1 : 0; break;
    case 'all': res.value = activeCount === ok.length ? 1 : 0; break;
    case 'count_active': res.value = activeCount; break;
  }
  return res;
}

// ---------- control quality (header temperature icon) ----------
/** |Ist − Soll| up to this is "regulation works" (green) */
export const REGULATION_OK = 0.5;
/** above this the deviation is a problem (red) – unless the heating is visibly correcting it */
export const REGULATION_CRIT = 1;

export type RegulationTone = 'ok' | 'warn' | 'crit';

/** why the tone is what it is – the card turns this into a sentence */
export type RegulationReason =
  | 'ok'
  | 'correcting'
  | 'warm'
  | 'cold'
  /** heating only: warmer than the setpoint and not heating – nothing the heating could do (green, #186) */
  | 'warm_idle'
  /** … right after the setpoint was lowered (night setback, summer): the room cools down slowly (green, #186) */
  | 'setback'
  /** heating only: warmer than the setpoint although it heats – valve or curve */
  | 'warm_heating'
  /** heating only, not heating although too cold: in the heating season a fault … */
  | 'cold_idle'
  /** … in the transition time at most amber … */
  | 'cold_transition'
  /** … in summer nothing to report */
  | 'cold_summer'
  /** heating for the whole window but the temperature does not rise – supply temperature, valve, pump */
  | 'not_reaching'
  /** only a short excursion in the window – nothing to report */
  | 'brief';

export interface Regulation {
  tone: RegulationTone;
  /** Ist − Soll in K */
  delta: number;
  /** below setpoint while heating (or above while cooling): the controller is working on it */
  correcting: boolean;
  reason: RegulationReason;
}

export interface RegulationContext {
  /** the device can cool too (hvac mode cool / heat_cool): deviations count in both directions */
  canCool?: boolean;
  /** heating season (only used for heating-only devices) */
  season?: 'heating' | 'transition' | 'summer';
  /** behaviour over the recent window (from history, in °C – slope in K/h); without it the snapshot decides */
  trend?: { outShare: number; slope: number };
  /** the setpoint changed within the window: the room had no time yet – catching up is never "not reaching" */
  settling?: boolean;
  /** K per hour the temperature must at least rise while heating */
  minSlope?: number;
}

/**
 * Is the room controller doing its job? ≤ 0.5 K green, ≤ 1 K amber, more red. A larger deviation while
 * heating up (or cooling down) stays amber – that is the controller working, not failing.
 * Computes in K whatever unit the reading has (#202).
 */
export function regulation(r: ChannelReading, act: Activity, ctx: RegulationContext = { canCool: true }): Regulation | undefined {
  if (r.current === undefined || r.target === undefined || r.unavailable) return undefined;
  const delta = (r.current - r.target) / perK(r.unit);
  const abs = Math.abs(delta);
  const correcting = (delta < 0 && act === 'heating') || (delta > 0 && act === 'cooling');
  let tone: RegulationTone = abs <= REGULATION_OK ? 'ok' : abs <= REGULATION_CRIT ? 'warn' : 'crit';
  if (tone === 'crit' && correcting) tone = 'warn';
  if (tone === 'ok') return { tone, delta, correcting, reason: 'ok' };
  const tr = ctx.trend;
  // mostly inside the band over the window: a short excursion (door, sun, shower) – not worth a colour
  if (tr && tr.outShare < 0.25 && abs <= REGULATION_CRIT * 2) return { tone: 'ok', delta, correcting, reason: 'brief' };
  if (correcting) {
    // catching up: amber while it visibly moves towards the setpoint, red when it does not get there
    const toward = delta < 0 ? tr?.slope : tr ? -tr.slope : undefined;
    if (!ctx.settling && tr && toward !== undefined && toward < (ctx.minSlope ?? 0.2) && tr.outShare > 0.9) {
      return { tone: 'crit', delta, correcting, reason: 'not_reaching' };
    }
    return { tone: 'warn', delta, correcting, reason: 'correcting' };
  }
  if (ctx.canCool !== false) return { tone, delta, correcting, reason: delta > 0 ? 'warm' : 'cold' };
  // heating only: judge only what the heating can influence
  if (delta > 0) {
    // heating although too warm: valve or curve – a fault. Unless the setpoint was just lowered (night setback,
    // a window-open temperature): the valves need a while to close, that is no fault (test round 0.9.6)
    if (act === 'heating') return ctx.settling ? { tone: 'ok', delta, correcting, reason: 'setback' } : { tone, delta, correcting, reason: 'warm_heating' };
    // warmer than set while the heating rests: nothing it could do – green (#186: summer setpoints and night setback
    // would otherwise paint every room amber for hours); just lowered → say so
    return { tone: 'ok', delta, correcting, reason: ctx.settling ? 'setback' : 'warm_idle' };
  }
  if (ctx.season === 'summer') return { tone: 'ok', delta, correcting, reason: 'cold_summer' };
  if (ctx.season === 'transition') return { tone: 'warn', delta, correcting, reason: 'cold_transition' };
  return { tone, delta, correcting, reason: 'cold_idle' };
}

/** heating-only device? (no cooling mode among the climate entity's hvac modes) */
export function canCool(hvacModes: unknown): boolean {
  return Array.isArray(hvacModes) && hvacModes.some((m) => m === 'cool' || m === 'heat_cool');
}
