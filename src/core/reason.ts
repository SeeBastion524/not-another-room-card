// One model for "why is this yellow / red" (B2, #169): every rule of the card ends in a Reason.
// The core decides and records the reason; the card only turns it into colour, icon and sentence.
// Codes are a contract (back side, explanation line, diagnostic export, house status): list and texts in
// docs/reasons.md – rename only with a note there. Pure logic, unit-tested.
import { FREEZER_TARGET, FRIDGE_BETTER, FRIDGE_MAX } from './comfort.js';
import { clock } from './clock.js';

/** paused: expected offline (paused by hand or its network switched off) – shown grey, never an error */
export type Severity = 'ok' | 'info' | 'warn' | 'crit' | 'paused';

export const DEVICE_CODES = [
  'device.missing',
  'device.unavailable',
  'device.disconnected',
  'device.service_down',
  'device.dormant',
  'device.paused',
  'device.problem',
  'device.update',
  'device.updating',
  'device.stale',
  'device.flaky',
  'device.battery_low',
  'device.battery_critical',
] as const;

/** header temperature traffic light – `regulationReasons()` in regulation.ts */
export const REGULATION_CODES = [
  'regulation.ok',
  'regulation.brief',
  'regulation.correcting',
  'regulation.not_reaching',
  'regulation.warm',
  'regulation.cold',
  'regulation.warm_idle',
  'regulation.setback',
  'regulation.warm_heating',
  'regulation.cold_idle',
  'regulation.cold_transition',
  'regulation.cold_summer',
  'regulation.window_heating',
  'regulation.window_open',
  'regulation.window_setback',
  'regulation.window_closed',
  'regulation.window_long',
  'regulation.stuck',
  'regulation.stuck_transition',
  'regulation.heat',
] as const;

/** CO₂ header icon (air.ts) – bad air is never red */
export const AIR_CODES = ['air.good', 'air.stale', 'air.bad_short', 'air.bad'] as const;

/** humidity header icon and mould risk (comfort.ts) */
export const CLIMATE_CODES = [
  'climate.humidity_ok',
  'climate.humidity_low',
  'climate.humidity_dry',
  'climate.humidity_high',
  'climate.humidity_humid',
  'climate.mould_low',
  'climate.mould_raised',
  'climate.mould_high',
  // #193: by kind of room
  'climate.frost_heating',
  'climate.frost_pipes',
  'climate.temp_low',
  'climate.temp_high',
  'climate.window_frost',
] as const;

/** fridge / freezer zones (comfort.ts) */
export const COLD_CODES = ['cold.ok', 'cold.too_warm', 'cold.not_holding', 'cold.setpoint_high', 'cold.colder_than_needed'] as const;

/** safety events (safety.ts) – outrank everything */
export const SAFETY_CODES = ['safety.smoke', 'safety.carbon_monoxide', 'safety.gas', 'safety.moisture', 'safety.safety'] as const;

/** colours with a rule behind them (C1, #181) – only yellow and red get a sentence */
export const RULE_CODES = ['rule.color', 'duty.warn', 'duty.crit', 'deviation.warn', 'deviation.crit', 'signal.on'] as const;

/** outdoor card (weather.ts, #194): official warnings, own limits, tips */
export const WEATHER_CODES = ['weather.warning', 'weather.gusts', 'weather.heavy_rain', 'weather.ice', 'weather.frost_severe', 'weather.frost_tonight', 'weather.uv', 'weather.rain_soon'] as const;

/** every code the card can produce. The lists above are for types, tests and docs – nothing at runtime reads
 *  them, so they stay out of the bundle. */
export type ReasonCode =
  | (typeof DEVICE_CODES)[number]
  | (typeof REGULATION_CODES)[number]
  | (typeof AIR_CODES)[number]
  | (typeof CLIMATE_CODES)[number]
  | (typeof COLD_CODES)[number]
  | (typeof SAFETY_CODES)[number]
  | (typeof RULE_CODES)[number]
  | (typeof WEATHER_CODES)[number];

export interface Reason {
  code: ReasonCode;
  severity: Severity;
  /** the entity that shows it (problem sensor, battery, update entity …) */
  entity?: string;
  /** device_id, if the reason belongs to a device */
  device?: string;
  /** since when (ms) */
  since?: number;
  /** what the sentence needs: percent, version, outages, down_min, device_class, delta, ppm, value … */
  values?: Record<string, number | string>;
}

const SEVERITY_RANK: Record<Severity, number> = { ok: 0, paused: 1, info: 2, warn: 3, crit: 4 };

/** the most severe of these (ok when empty) */
export function worstSeverity(list: Iterable<Severity>): Severity {
  let w: Severity = 'ok';
  for (const s of list) if (SEVERITY_RANK[s] > SEVERITY_RANK[w]) w = s;
  return w;
}

/** what a reason sentence needs from the card: translation, number format, names, relative time */
export interface ReasonTextContext {
  t: (key: string, params?: Record<string, string | number>) => string;
  /** a number in the user's format (default: whole number) */
  num: (n: number, digits?: number) => string;
  /** name of an entity: the one given in the card, else HA's short name (#221) */
  name: (entity: string) => string;
  /** HA's own short name – where the entity's own words say what is wrong ("Wasserleck") */
  haName?: (entity: string) => string;
  /** window contacts of the room: with one, a window message names none (#221) */
  windows?: number;
  /** relative time ("vor 3 Stunden") */
  ago: (ms: number) => string;
  /** a state as Home Assistant shows it ("Offen", "Laden") – raw state without it */
  state?: (entity: string, state: string) => string;
  /** a clock time ("22:00") */
  time?: (ms: number) => string;
  /** a moment with minutes ("23:10", another day with its date) */
  clock?: (ms: number) => string;
  /** the system's temperature unit: differences (K inside) and fixed limits (°C inside) are shown in it (#202) */
  tempUnit?: string;
}

/** as many decimals as the number has (at most 2): thresholds stay as written */
function shown(n: number, c: ReasonTextContext): string {
  const d = Number.isInteger(n) ? 0 : Math.min(2, (String(n).split('.')[1] ?? '').length);
  return c.num(n, d);
}

/** a difference in K as the user reads it: "+0,8 K" / "−1,5 K" – on °F systems "+1,4 °F" (typographic minus, #202) */
function kelvin(delta: number, c: ReasonTextContext, signed = true): string {
  const f = c.tempUnit === '°F';
  const sign = signed ? (delta >= 0 ? '+' : '−') : '';
  return `${sign}${c.num(Math.abs(delta) * (f ? 1.8 : 1), 1)} ${f ? '°F' : 'K'}`;
}

/** a fixed °C limit in the user's unit, whole degrees: "7 °C" / "45 °F" */
export function limitText(celsius: number, c: Pick<ReasonTextContext, 'num' | 'tempUnit'>): string {
  const f = c.tempUnit === '°F';
  const v = Math.round(f ? (celsius * 9) / 5 + 32 : celsius);
  // typographic minus, like the sentences always had it
  return `${v < 0 ? '−' : ''}${c.num(Math.abs(v), 0)} ${f ? '°F' : '°C'}`;
}

/** each kelvin colder costs about this much more power (Verbraucherzentrale) */
const COLD_POWER_PER_K = 6;

/**
 * the fridge/freezer recommendation (BfR) for the cold texts, in the user's unit: {max} 7 °C, {better} 5 °C,
 * {freeze} −18 °C, {pct} % more power per degree (6 per K, 3 per °F)
 */
export function coldLimits(c: Pick<ReasonTextContext, 'num' | 'tempUnit'>): Record<string, string> {
  const pct = c.num(Math.round(COLD_POWER_PER_K / (c.tempUnit === '°F' ? 1.8 : 1)), 0);
  return { max: limitText(FRIDGE_MAX, c), better: limitText(FRIDGE_BETTER, c), freeze: limitText(FREEZER_TARGET, c), pct };
}

/** "12 min" up to 89 minutes, then whole hours */
function openFor(min: number): string {
  return min < 90 ? `${min} min` : `${Math.round(min / 60)} h`;
}

/** " (Fenster Süd)" after "Fenster … offen" – only when the room has more than one window contact (#221) */
function windowName(name: string, c: ReasonTextContext): string {
  return name && !(c.windows !== undefined && c.windows <= 1) ? ` (${name})` : '';
}

/** the sentence for a regulation reason (with the "setpoint last reached …" note where the core added it) */
function regulationText(r: Reason, c: ReasonTextContext): string {
  const v = r.values ?? {};
  const name = r.entity ? c.name(r.entity) : '';
  const which = windowName(name, c);
  if (r.code === 'regulation.heat') {
    const time = typeof v.air_from === 'number' ? (c.time ? c.time(v.air_from) : '') : '';
    const tips = String(v.tips ?? '').split(',').filter(Boolean).map((t) => c.t(`reason.regulation.tip_${t}`, { time }));
    const heat = c.t(r.severity === 'crit' ? 'reason.regulation.heat_crit' : 'reason.regulation.heat', { value: `${c.num(Number(v.temp), 1)}°` });
    return tips.length ? `${heat} – ${tips.join(', ')}` : heat;
  }
  if (r.code === 'regulation.window_open' || r.code === 'regulation.window_setback') {
    return c.t(`reason.${r.code}`, { which, since: openFor(Number(v.open_min ?? 0)) });
  }
  if (r.code === 'regulation.window_long') {
    const since = openFor(Number(v.open_min ?? 0));
    return v.airing !== undefined ? c.t('reason.regulation.window_long', { which, since, airing: String(v.airing) }) : c.t('reason.regulation.window_long_plain', { which, since });
  }
  const text = c.t(`reason.${r.code}`, { delta: kelvin(Number(v.delta ?? 0), c), name, which, hours: Number(v.hours ?? 0) });
  if (v.reached === undefined) return text;
  const reached = v.reached === 'never' ? c.t('reason.regulation.never_reached') : c.t('reason.regulation.last_reached', { ago: c.ago(Number(v.reached)) });
  return `${text} · ${reached}`;
}

/** reasons with a short text of their own for the line under the header values (#193) – the others are short already */
const LINE_CODES = new Set([
  'regulation.cold_idle',
  'regulation.cold_transition',
  'regulation.not_reaching',
  'regulation.warm_heating',
  'regulation.stuck',
  'regulation.stuck_transition',
  'regulation.window_heating',
  'regulation.window_long',
  'climate.window_frost',
  'climate.frost_heating',
  'climate.frost_pipes',
  'climate.humidity_dry',
  'climate.humidity_humid',
  'air.bad',
]);

/** outdoor reasons with a short form: the warning's headline alone, gusts and ice without the advice (#194) */
const LINE_WEATHER = new Set(['weather.warning', 'weather.gusts', 'weather.ice']);

/** the sentence of an outdoor reason: "Böen bis 72 km/h ab 15 Uhr – lose Dinge sichern" */
function weatherText(r: Reason, c: ReasonTextContext, prefix: 'reason' | 'line'): string {
  const v = r.values ?? {};
  const time = (k: string, ms: unknown): string => (typeof ms === 'number' && c.time ? c.t(k, { time: c.time(ms) }) : '');
  const digits = r.code === 'weather.gusts' || r.code === 'weather.uv' ? 0 : 1;
  return c.t(`${prefix}.${r.code}`, {
    text: String(v.text ?? ''),
    until: time('weather.until', v.until),
    at: time('weather.at', v.at) || (r.code === 'weather.rain_soon' ? c.t('weather.soon') : ''),
    value: v.value !== undefined ? `${c.num(Number(v.value), digits)}${v.unit !== undefined ? ` ${v.unit}` : ''}` : '',
  });
}

/**
 * The short form for the line under the header values (#193): own short texts where the sentence is long
 * (`line.<code>`), else the sentence up to its numbers – the full sentence stays in the detail window.
 */
export function reasonLine(r: Reason, c: ReasonTextContext): string {
  const v = r.values ?? {};
  if (LINE_WEATHER.has(r.code)) return weatherText(r, c, 'line');
  const device = deviceLine(r, c);
  if (device !== undefined) return device.charAt(0).toUpperCase() + device.slice(1);
  if (LINE_CODES.has(r.code)) {
    return c.t(`line.${r.code}`, { hours: Number(v.hours ?? 0), since: openFor(Number(v.open_min ?? 0)), value: c.num(Number(v.value ?? v.ppm ?? 0)) });
  }
  // the line starts with it: capital first letter ("mould risk high" sits mid-sentence elsewhere in English)
  const t = reasonText(r, c).split(' · ')[0];
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * The sentence in the incident card's list (#234): a device by its name, no "for 24 min" – beginning and duration stand
 * beside it. Everything else as in the line.
 */
export function incidentLine(r: Reason, c: ReasonTextContext, device?: string): string {
  const name = device ?? (r.entity ? c.name(r.entity) : '');
  const { since: _since, ...rest } = r;
  switch (r.code) {
    case 'device.unavailable':
    case 'device.disconnected':
    case 'device.stale':
      return c.t(`incident.${r.code}`, { name });
    case 'device.flaky':
      return c.t('incident.device.flaky', { name, outages: Number(r.values?.outages ?? 0) });
    case 'signal.on': {
      // "Kühlschrank: Tür offen" – in the whole house "door" alone says nothing
      const text = reasonText(r, c);
      const known = !device || text.toLowerCase().includes(device.toLowerCase());
      return known ? text : `${device}${r.values?.open ? ':' : ' –'} ${text}`;
    }
    case 'regulation.window_long':
    case 'climate.window_frost':
      return c.t(`incident.${r.code}`, { which: windowName(r.entity ? c.name(r.entity) : '', c) });
    default:
      return r.code.startsWith('device.') ? `${name}: ${reasonText(rest, c)}` : reasonLine(r, c);
  }
}

/** "2 h" since a moment (the line's short durations) */
function sinceText(r: Reason): string | undefined {
  return r.since === undefined ? undefined : openFor(Math.max(1, Math.round((clock() - r.since) / 60_000)));
}

/**
 * The device card's line (#210): short and with what to do – "Batterie 8 % – 2× AAA tauschen", "Keine neuen Werte
 * seit 3 Tagen – Batterie oder Funk prüfen". Undefined: no short form, the sentence is used.
 */
function deviceLine(r: Reason, c: ReasonTextContext): string | undefined {
  const v = r.values ?? {};
  const since = sinceText(r);
  switch (r.code) {
    case 'device.unavailable':
      if (v.gateway !== undefined) return c.t('line.device.unavailable_via', { gateway: String(v.gateway) });
      return since ? c.t('line.device.unavailable', { since }) : undefined;
    case 'device.disconnected':
      return since ? c.t('line.device.disconnected', { since }) : undefined;
    case 'device.battery_low':
    case 'device.battery_critical': {
      const pct = typeof v.percent === 'number' ? c.t('health.battery_value', { value: c.num(v.percent) }) : c.t('health.battery_low');
      return typeof v.type === 'string' && v.type ? c.t('line.device.battery_type', { battery: pct, type: v.type }) : c.t('line.device.battery', { battery: pct });
    }
    case 'device.stale':
      return since ? c.t('line.device.stale', { since: since.replace(/^(\d+) h$/, (_, h) => (Number(h) >= 48 ? c.t('line.days', { n: Math.round(Number(h) / 24) }) : `${h} h`)) }) : undefined;
    case 'device.flaky':
      return c.t('line.device.flaky', { outages: Number(v.outages ?? 0) });
    case 'device.update':
      return v.version !== undefined ? c.t('line.device.update', { version: v.version }) : c.t('reason.device.update');
    case 'device.updating':
      return typeof v.percent === 'number' ? c.t('line.device.updating_pct', { percent: c.num(v.percent) }) : c.t('line.device.updating');
    default:
      return undefined;
  }
}

/** the sentence for a reason – texts live under `reason.<code>` in the language files */
export function reasonText(r: Reason, c: ReasonTextContext): string {
  if (r.code.startsWith('regulation.')) return regulationText(r, c);
  if (r.code.startsWith('weather.')) return weatherText(r, c, 'reason');
  const v = r.values ?? {};
  switch (r.code) {
    case 'device.unavailable':
      // its gateway is offline: that is the cause, not the device (#177)
      return v.gateway !== undefined ? c.t('reason.device.unavailable_via', { gateway: String(v.gateway) }) : c.t('reason.device.unavailable');
    case 'device.problem':
      // the problem sensor's own name says what is wrong ("Wasserleck", "Sabotage")
      return r.entity ? (c.haName ?? c.name)(r.entity) : c.t('reason.device.problem');
    case 'device.update':
      return v.version !== undefined ? c.t('reason.device.update_version', { version: v.version }) : c.t('reason.device.update');
    case 'device.stale':
      return c.t('reason.device.stale', { ago: r.since !== undefined ? c.ago(r.since) : '–' });
    case 'device.flaky':
      // one outage in the singular (#209)
      return c.t(Number(v.outages) === 1 ? 'reason.device.flaky_one' : 'reason.device.flaky', { outages: Number(v.outages ?? 0), min: c.num(Number(v.down_min ?? 1)) });
    case 'device.service_down': {
      // an online service: since when, and – for official warnings – that the card's own limits stand in (#209)
      const s = r.since !== undefined && c.clock ? c.t('reason.device.service_down', { time: c.clock(r.since) }) : c.t('reason.device.service_down_now');
      return v.own_limits ? `${s} – ${c.t('health.own_limits')}` : s;
    }
    case 'device.battery_low':
    case 'device.battery_critical':
      return typeof v.percent === 'number' ? c.t('reason.device.battery_percent', { value: c.num(v.percent) }) : c.t('reason.device.battery_low');
    case 'air.good':
    case 'air.stale':
    case 'air.bad_short':
    case 'air.bad':
      return c.t(`reason.${r.code}`, { value: c.num(Number(v.ppm ?? 0)) });
    case 'climate.humidity_ok':
    case 'climate.humidity_low':
    case 'climate.humidity_dry':
    case 'climate.humidity_high':
    case 'climate.humidity_humid':
      return c.t(`reason.${r.code}`, { value: c.num(Number(v.value ?? 0)), lo: Number(v.lo ?? 0), hi: Number(v.hi ?? 0), dry: Number(v.dry ?? 0) });
    case 'rule.color': {
      // the fact first, the rule in brackets (#186): "Hausverbrauch 3.450 W – ab 3.000 W gelb (Farbregel)",
      // "Akku 8 % – unter 20 % rot (Farbregel)", "Garagentor: Offen (Farbregel)" – with `entity:` the judged entity
      const color = c.t(`reason.color.${r.severity}`);
      const unit = v.unit !== undefined ? ` ${v.unit}` : '';
      const source = typeof v.source === 'string' ? v.source : r.entity;
      const name = source ? c.name(source) : '';
      if (v.how === 'step') {
        const to = typeof v.to === 'number' ? v.to : undefined;
        const key = to !== undefined && v.lowest ? 'color_below' : to !== undefined ? 'color_range' : 'color_from';
        return c.t(`reason.rule.${key}`, {
          color,
          name,
          value: `${shown(Number(v.value ?? 0), c)}${unit}`,
          // a range shows the unit once: "3.000–5.000 W"
          from: `${shown(Number(v.from ?? 0), c)}${key === 'color_range' ? '' : unit}`,
          to: to !== undefined ? `${shown(to, c)}${unit}` : '',
        });
      }
      const st = String(v.state ?? '');
      return c.t('reason.rule.color_state', { name, state: c.state && source ? c.state(source, st) : st });
    }
    case 'duty.warn':
    case 'duty.crit':
      return c.t(`reason.${r.code}`, { value: c.num(Number(v.percent ?? 0)) });
    case 'deviation.warn':
    case 'deviation.crit':
      return c.t(`reason.${r.code}`, {
        name: String(v.label ?? (r.entity ? c.name(r.entity) : '')),
        // a temperature in K (shown in the user's unit), another quantity in its own unit
        delta: v.unit !== undefined ? `${c.num(Math.abs(Number(v.delta ?? 0)), 1)} ${v.unit}` : kelvin(Number(v.delta ?? 0), c, false),
      });
    case 'signal.on': {
      const st = String(v.state ?? '');
      if (v.open) return c.t('reason.signal.open', { name: r.entity ? c.name(r.entity) : '' });
      return c.t('reason.signal.on', { name: r.entity ? c.name(r.entity) : '', state: c.state && r.entity ? c.state(r.entity, st) : st });
    }
    case 'climate.frost_heating':
    case 'climate.frost_pipes':
    case 'climate.temp_low':
    case 'climate.temp_high': {
      // in the unit HA shows: "Frostgefahr: 2,4 °C – Wasserleitungen können einfrieren"
      const u = v.unit !== undefined ? ` ${v.unit}` : ' °C';
      const deg = (x: unknown): string => `${c.num(Number(x ?? 0), 1)}${u}`;
      return c.t(`reason.${r.code}`, { temp: deg(v.temp), lo: deg(v.lo), hi: deg(v.hi) });
    }
    case 'climate.window_frost':
      return c.t('reason.climate.window_frost', { which: windowName(r.entity ? c.name(r.entity) : '', c), since: openFor(Number(v.open_min ?? 0)) });
    case 'cold.ok':
    case 'cold.too_warm':
    case 'cold.not_holding':
    case 'cold.setpoint_high':
    case 'cold.colder_than_needed':
      // one sentence per zone kind: "Kühlschrank: wärmer als empfohlen (max. 7 °C)" – values and limits in the user's unit
      return c.t(`reason.cold.${v.kind ?? 'fridge'}_${r.code.slice(5)}`, {
        name: String(v.label ?? (r.entity ? c.name(r.entity) : '')),
        temp: typeof v.temp === 'number' ? `${shown(v.temp, c)} ${c.tempUnit ?? '°C'}` : '',
        target: typeof v.target === 'number' ? `${shown(v.target, c)} ${c.tempUnit ?? '°C'}` : '',
        ...coldLimits(c),
      });
    default:
      return c.t(`reason.${r.code}`);
  }
}

/** the content of the hint line: yellow and red reasons (most severe first), then advice; `updates` = the update texts in `tips` */
export interface LineItems {
  messages: Reason[];
  tips: string[];
  updates?: string[];
}

/** an update is waiting or installing: advice in the info blue, like its badge – it never colours a circle (#235) */
export const isUpdate = (r: Reason): boolean => r.code === 'device.update' || r.code === 'device.updating';
