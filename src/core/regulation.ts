// Header temperature traffic light (B2 part 2, #169): is the room controller doing its job – and why not?
// The card gathers the facts (states, short history, windows, season); this decides and returns the reasons.
// Codes and texts: docs/reasons.md (regulation.*). Pure logic, unit-tested.
import { regulation, REGULATION_OK, toCelsius, type Activity, type ChannelReading } from './channel.js';
import type { Season } from './season.js';
import type { Trend } from './trend.js';
import type { Reason, ReasonCode } from './reason.js';
import { airingLimitMinutes, airingMinutes } from './air.js';
import { AIRING_DELTA } from './forecast.js';

/** from this room temperature on (°C) summer heat is worth a note with what helps */
export const HEAT_LIMIT = 26;
/** from here the heat is red (#193) */
export const HEAT_CRIT = 30;

/** catching up but the setpoint was last reached longer ago than this: say so */
const LAST_REACHED_NOTE_MS = 3 * 3_600_000;

export interface RegulationInput {
  reading: ChannelReading;
  act: Activity;
  /** the device can cool too: deviations count in both directions */
  canCool: boolean;
  /** heating season; undefined = unknown (treated like the heating season) */
  season?: Season;
  /** behaviour over the regulation window (short history, in °C) */
  trend?: Trend;
  /** the setpoint changed within the window */
  settling?: boolean;
  /** K/h the temperature must at least rise while heating */
  minSlope?: number;
  /** first open window/door contact of the room and how long it has been open */
  window?: { entity: string; openMin: number };
  /** a window of the room closed within the last 30 minutes */
  windowClosedRecently?: boolean;
  /** stuck_after in whole hours, 0 = off */
  stuckHours: number;
  /** did the room reach its setpoint within stuck_after? (history-backed, only asked while catching up) */
  stuck?: (dir: 'heat' | 'cool') => { stuck: boolean; lastAt?: number } | undefined;
  /** what helps against summer heat: a blind/curtain in the room, the outdoor temperature (°C) */
  shade?: boolean;
  outdoor?: number;
  /**
   * the airing window from the hourly forecast – the same one the hint line uses (#186): when it is ≥ 5 K cooler
   * outside. null: not within 24 h · undefined: no forecast (then the outdoor temperature right now decides).
   * Asked only for summer heat.
   */
  airing?: () => { now: boolean; from: number; tomorrow: boolean } | null | undefined;
  now: number;
}

/** what helps against heat, as tip codes (texts: reason.regulation.tip_<code>) and when airing helps; `indoor` in °C */
export function heatTips(indoor: number, i: Pick<RegulationInput, 'shade' | 'outdoor' | 'canCool' | 'act' | 'airing'>): { tips: string[]; from?: number } {
  const tips: string[] = [];
  let from: number | undefined;
  if (i.shade) tips.push('shade');
  // airing: the same rule as the hint line – only when it is ≥ 5 K cooler outside (#186)
  const w = i.airing?.();
  if (w) {
    tips.push(w.now ? 'air_now' : w.tomorrow ? 'air_tomorrow' : 'air_from');
    if (!w.now) from = w.from;
  } else if (w === undefined && i.outdoor !== undefined) tips.push(i.outdoor <= indoor - AIRING_DELTA ? 'air_now' : 'air_night');
  if (i.canCool) tips.push(i.act === 'cooling' ? 'cooling' : 'cool');
  // nothing known at all: the general advice; a forecast without a cool hour stays silent about airing
  if (!tips.length && w === undefined) tips.push('air_night');
  return { tips, ...(from !== undefined ? { from } : {}) };
}

/**
 * The reasons behind the traffic light, most important first; [] = no traffic light (no reading).
 * Tone = the worst severity (ok / warn / crit). Usually one reason; summer heat puts a heat note in front.
 */
export function regulationReasons(i: RegulationInput): Reason[] {
  const { act } = i;
  const reg = regulation(i.reading, act, { canCool: i.canCool, season: i.season, trend: i.trend, settling: i.settling, minSlope: i.minSlope });
  if (!reg) return [];
  const delta = reg.delta;
  const working = act === 'heating' || act === 'cooling';
  if (i.window) {
    const entity = i.window.entity;
    // heating (or cooling) against an open window: no fault, but wasted energy
    if (working && reg.tone !== 'ok' && (reg.correcting || reg.reason === 'not_reaching')) {
      return [{ code: 'regulation.window_heating', severity: 'warn', entity, values: { delta } }];
    }
    // aired on purpose, the controller rests or has lowered its setpoint (the valves are still closing): the deviation
    // is intended – but in the heating season not for an hour: from twice the shock-ventilation time the room cools (#186)
    if (!working || delta > 0) {
      if (i.season !== 'summer' && i.window.openMin > airingLimitMinutes(i.outdoor)) {
        const airing = airingMinutes(i.outdoor);
        return [{ code: 'regulation.window_long', severity: 'warn', entity, values: { open_min: i.window.openMin, ...(airing ? { airing } : {}) } }];
      }
      return [{ code: delta > REGULATION_OK ? 'regulation.window_setback' : 'regulation.window_open', severity: 'ok', entity, values: { open_min: i.window.openMin } }];
    }
  } else if (reg.tone !== 'ok' && delta < 0 && i.windowClosedRecently) {
    // just closed: the room warms up again – no amber while it catches up
    return [{ code: 'regulation.window_closed', severity: 'ok', values: { delta } }];
  }
  const main: Reason = { code: `regulation.${reg.reason}` as ReasonCode, severity: reg.tone, values: { delta } };
  // catching up for a long time: did the room hold its setpoint (for an hour) at all within stuck_after?
  if ((reg.reason === 'correcting' || reg.reason === 'not_reaching') && i.stuckHours > 0 && i.stuck) {
    const st = i.stuck(delta < 0 ? 'heat' : 'cool');
    if (st) {
      if (st.stuck) {
        // heating outside the season (transition, summer): the plant may simply be off – a note, not a fault
        const fault = delta > 0 || i.season === undefined || i.season === 'heating';
        return [
          {
            code: fault ? 'regulation.stuck' : 'regulation.stuck_transition',
            severity: fault ? 'crit' : 'warn',
            values: { delta, hours: i.stuckHours, reached: st.lastAt ?? 'never' },
          },
        ];
      }
      if (st.lastAt !== undefined && i.now - st.lastAt > LAST_REACHED_NOTE_MS) main.values!.reached = st.lastAt;
    }
  }
  // summer heat (≥ 26 °C): amber with what helps – shade, air, cool. Judged in °C, shown as HA shows it (#202)
  const cur = i.reading.current;
  const c = cur !== undefined ? toCelsius(cur, i.reading.unit) : undefined;
  if (cur !== undefined && c !== undefined && c >= HEAT_LIMIT && reg.tone !== 'crit') {
    const t = heatTips(c, i);
    return [{ code: 'regulation.heat', severity: c >= HEAT_CRIT ? 'crit' : 'warn', values: { temp: cur, tips: t.tips.join(','), ...(t.from !== undefined ? { air_from: t.from } : {}) } }, main];
  }
  return [main];
}
