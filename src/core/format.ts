import type { HassEntity, HomeAssistant } from './types.js';

const UNAVAILABLE = new Set(['unavailable', 'unknown']);

export function isUnavailable(stateObj: HassEntity | undefined): boolean {
  return !stateObj || UNAVAILABLE.has(stateObj.state);
}

/** Uses HA's own formatter (units, precision, translations), with a plain fallback. */
export function formatState(hass: HomeAssistant, stateObj: HassEntity): string {
  if (hass.formatEntityState) return hass.formatEntityState(stateObj);
  const unit = stateObj.attributes.unit_of_measurement;
  return unit ? `${stateObj.state} ${unit}` : stateObj.state;
}

/** Formats an attribute value via HA when available (e.g. current_humidity → "45 %"). */
export function formatAttribute(hass: HomeAssistant, stateObj: HassEntity, attribute: string): string {
  if (hass.formatEntityAttributeValue) return hass.formatEntityAttributeValue(stateObj, attribute);
  const v = stateObj.attributes[attribute];
  return v === undefined || v === null ? '–' : String(v);
}

const NUMBER_FORMATS = new Map<string, Intl.NumberFormat>();

/** Locale-aware number, e.g. 20,8 (de) / 20.8 (en). Formatter instances are cached. */
export function formatNumber(hass: HomeAssistant, value: number, decimals = 1): string {
  const lang = hass.locale?.language ?? hass.language ?? 'en';
  const key = `${lang}|${decimals}`;
  let f = NUMBER_FORMATS.get(key);
  if (!f) {
    f = new Intl.NumberFormat(lang, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    NUMBER_FORMATS.set(key, f);
  }
  // typographic minus (−18°) instead of hyphen-minus
  return f.format(value).replace(/^-/, '\u2212');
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
