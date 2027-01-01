import type { HassEntity, HomeAssistant } from './types.js';
import { languageOf } from './day.js';

const UNAVAILABLE = new Set(['unavailable', 'unknown']);

/** No value to show ("–"): missing, unavailable or unknown. */
export function isUnavailable(stateObj: HassEntity | undefined): boolean {
  return !stateObj || UNAVAILABLE.has(stateObj.state);
}

/**
 * Not reachable – the same meaning as in HA and on the back side (`deviceHealth`): missing or
 * `unavailable`. `unknown` is reachable with a state nobody knows right now (a Tuya curtain after a
 * stop) – no outage, its controls keep working (#218).
 */
export function isOffline(stateObj: HassEntity | undefined): boolean {
  return !stateObj || stateObj.state === 'unavailable';
}

/** Uses HA's own formatter (units, precision, translations), with a plain fallback. */
export function formatState(hass: HomeAssistant, stateObj: HassEntity): string {
  if (hass.formatEntityState) return hass.formatEntityState(stateObj);
  const unit = stateObj.attributes.unit_of_measurement;
  return unit ? `${stateObj.state} ${unit}` : stateObj.state;
}

/** Formats an attribute value via HA when available (e.g. current_humidity → "45 %"). */
export function formatAttribute(hass: HomeAssistant, stateObj: HassEntity, attribute: string): string {
  // a missing attribute is "–" like any missing value (#166) – never "undefined" or HA's "unknown"
  const v = stateObj.attributes[attribute];
  if (v === undefined || v === null || v === '') return '–';
  return hass.formatEntityAttributeValue ? hass.formatEntityAttributeValue(stateObj, attribute) : String(v);
}

const NUMBER_FORMATS = new Map<string, Intl.NumberFormat>();

/** Locale-aware number, e.g. 20,8 (de) / 20.8 (en). Formatter instances are cached. */
export function formatNumber(hass: HomeAssistant, value: number, decimals = 1): string {
  const lang = languageOf(hass) ?? 'en';
  const key = `${lang}|${decimals}`;
  let f = NUMBER_FORMATS.get(key);
  if (!f) {
    f = new Intl.NumberFormat(lang, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    NUMBER_FORMATS.set(key, f);
  }
  // typographic minus (−18°) instead of hyphen-minus
  return f.format(value).replace(/^-/, '\u2212');
}

/**
 * A formatted value split into number and unit ("366 W" → 366 · W, "2.440 W", "58 %", "0,0 Mbit/s").
 * Header values show the unit small behind the number. Texts without a trailing unit ("On", "Level 3") give no unit.
 */
export function splitValueUnit(text: string): { value: string; unit?: string } {
  const m = /^(.*\d)\s*([^\d\s][^\d]*)$/.exec(text.trim());
  return m ? { value: m[1], unit: m[2].trim() } : { value: text };
}

/** HA's temperature unit (°C / °F) for header values; °C if HA does not say. */
export function tempUnit(hass: HomeAssistant): string {
  const u = hass.config?.unit_system?.temperature;
  return typeof u === 'string' && u ? u : '°C';
}

/** Temperature-like short form: "20,8°" (unit symbol reduced to the degree sign). */
export function formatTemp(hass: HomeAssistant, value: number | undefined, decimals = 1): string {
  return value === undefined ? '–' : `${formatNumber(hass, value, decimals)}°`;
}

/** Friendly name, trimmed (real data contains trailing spaces). */
export function entityName(stateObj: HassEntity | undefined, fallback: string): string {
  const name = stateObj?.attributes.friendly_name;
  return (typeof name === 'string' ? name : fallback).trim();
}
