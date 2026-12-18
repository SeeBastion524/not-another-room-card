// Indoor air quality by CO₂ (UBA / AIR guide values 2008, ASR A3.6): below 1000 ppm hygienically fine,
// 1000–2000 ppm conspicuous → air the room, above 2000 ppm unacceptable → air now. Bad air is no defect:
// at most amber, never red (decision 07.12.2026).
import type { HassEntity } from './types.js';
import type { Reason } from './reason.js';

export const CO2_STALE = 1000;
export const CO2_BAD = 2000;
/** above CO2_BAD this long before it becomes a notice (amber) – a short peak is no reason */
export const CO2_HOLD_MS = 15 * 60_000;

export type AirLevel = 'good' | 'stale' | 'bad';

export function co2Level(ppm: number): AirLevel {
  return ppm > CO2_BAD ? 'bad' : ppm >= CO2_STALE ? 'stale' : 'good';
}

/** the reason behind the CO₂ icon: good (green) · stale / bad for a moment (advice only) · bad for 15 min (amber) */
export function airReason(entity: string, ppm: number, sustained: boolean): Reason {
  const level = co2Level(ppm);
  const values = { ppm };
  if (level === 'good') return { code: 'air.good', severity: 'ok', entity, values };
  if (level === 'bad') return sustained ? { code: 'air.bad', severity: 'warn', entity, values } : { code: 'air.bad_short', severity: 'info', entity, values };
  return { code: 'air.stale', severity: 'info', entity, values };
}

export function isCo2(s: HassEntity | undefined, attribute?: string): boolean {
  if (!s || attribute) return false;
  return s.attributes.device_class === 'carbon_dioxide' || (s.attributes.unit_of_measurement === 'ppm' && /co2|co₂|kohlendioxid/i.test(s.entity_id));
}

/** above CO2_BAD for the whole hold time: the value at its start and every reading since (and now) */
export function co2Sustained(current: number, recent: Array<{ t: number; v: number }> | undefined, now: number): boolean {
  if (current <= CO2_BAD || !recent?.length) return false;
  const start = now - CO2_HOLD_MS;
  let atStart: number | undefined;
  for (const p of recent) {
    if (p.t <= start) atStart = p.v;
    else if (!(p.v > CO2_BAD)) return false;
  }
  // unknown at the start of the hold time (history too short): not yet
  return atStart !== undefined && atStart > CO2_BAD;
}

/**
 * How long to air (shock ventilation): the colder outside, the faster the exchange (UBA: in winter
 * 3–5 minutes are enough). Bands by outdoor temperature; undefined without an outdoor value.
 */
export function airingMinutes(outdoor: number | undefined): string | undefined {
  if (outdoor === undefined) return undefined;
  if (outdoor < 5) return '3–5';
  if (outdoor < 15) return '10–15';
  return '20–30';
}

/** in the heating season an open window is "too long" from 1.5 × the upper shock-ventilation time: 8 / 23 / 45 min (#199) */
export function airingLimitMinutes(outdoor: number | undefined): number {
  const m = airingMinutes(outdoor);
  return Math.ceil((m ? Number(m.split('–')[1]) : 15) * 1.5);
}
