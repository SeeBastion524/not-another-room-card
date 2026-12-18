// heating_limit and comfort_temp are written in the unit HA shows (#202, user 16.12.2026) – like `tolerance:` and colour
// rules. The card computes in °C. The check needs the unit, so it runs once HA is known, not in setConfig.
import { fromCelsius, toCelsius } from './channel.js';
import type { ConfigIssue, RoomCardModel } from './config/types.js';

/** heating limit (daily mean outdoor, °C) */
export const HEATING_LIMIT_RANGE: readonly [number, number] = [5, 22];
/** ends of the comfort range (°C): catches a range written in the other unit – [20, 24] read as °F is below 0 °C */
export const COMFORT_RANGE: readonly [number, number] = [0, 35];
export const COMFORT_DEFAULT: [number, number] = [20, 24];

export interface TempSettings {
  /** °C */
  heatingLimit: number;
  /** °C */
  comfortTemp: [number, number];
  /** an own comfort range that fits the unit – a rejected one is no own range (an unheated room stays quiet) */
  comfortOwn: boolean;
  /** a value that does not fit the unit – shown with the other configuration issues */
  issues: ConfigIssue[];
}

/** the card's own temperature settings in °C, from the numbers as written in `unit` (the system's) */
export function temperatureSettings(m: Pick<RoomCardModel, 'heatingLimit' | 'heatingLimitOwn' | 'comfortTemp' | 'comfortTempOwn'>, unit: string): TempSettings {
  const issues: ConfigIssue[] = [];
  // the allowed range in the user's unit, whole degrees – what the message says is what counts
  const range = (r: readonly [number, number]): [number, number] => [Math.round(fromCelsius(r[0], unit)), Math.round(fromCelsius(r[1], unit))];
  const params = ([lo, hi]: [number, number]): Record<string, string> => ({ lo: String(lo), hi: `${hi} ${unit}` });
  let heatingLimit = m.heatingLimit;
  if (m.heatingLimitOwn !== undefined) {
    const r = range(HEATING_LIMIT_RANGE);
    const v = m.heatingLimitOwn;
    if (Number.isFinite(v) && v >= r[0] && v <= r[1]) heatingLimit = toCelsius(v, unit);
    else issues.push({ path: 'heating_limit', key: 'config.invalid_heating_limit', params: params(r) });
  }
  let comfortTemp = m.comfortTemp;
  let comfortOwn = m.comfortTempOwn;
  if (m.comfortTempOwn) {
    const r = range(COMFORT_RANGE);
    const [lo, hi] = m.comfortTemp;
    if (lo >= r[0] && hi <= r[1]) comfortTemp = [toCelsius(lo, unit), toCelsius(hi, unit)];
    else {
      issues.push({ path: 'comfort_temp', key: 'config.comfort_range', params: params(r) });
      comfortTemp = COMFORT_DEFAULT;
      comfortOwn = false;
    }
  }
  return { heatingLimit, comfortTemp, comfortOwn, issues };
}
