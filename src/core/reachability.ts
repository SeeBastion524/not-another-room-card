// Reachability over a time range (C2, #181): ONE calculation for the uptime bars in the detail window and the
// "flaky" check on the card (device.flaky). From a history of up/down points: periods (up / down / paused),
// share reachable, outages, outage time, longest outage, and the short outages that make a device "flaky".
// Pauses: Home Assistant keeps no history of the pause label – only the outage running right now of a device that
// is paused (or switched off on purpose) now counts as paused; it counts neither as outage nor in the share.
// Pure, unit-tested. The same model feeds the pulse (D1) and later the companion integration (F2).
import type { Point } from './history.js';

export type ReachState = 'up' | 'down' | 'paused';

export interface ReachPeriod {
  from: number;
  to: number;
  state: ReachState;
}

export interface Reachability {
  /** maximal periods inside the range, in order */
  periods: ReachPeriod[];
  /** up / (up + down) – paused time does not count; undefined without data */
  ratio?: number;
  /** outages inside the range (an outage running at the start counts) */
  outages: number;
  downMs: number;
  longestMs: number;
  /** outages shorter than `shortMs` that started inside the range and are over – the "flaky" ones */
  shortOutages: number;
  shortDownMs: number;
  pausedMs: number;
  /** connected at the end of the range (last known value), undefined without data */
  up?: boolean;
}

export interface ReachOptions {
  /** the device is paused (or its network switched off) right now: its running outage is a pause */
  pausedNow?: boolean;
  /** what counts as a short outage (default 30 min) */
  shortMs?: number;
}

const isUp = (v: number): boolean => Number.isFinite(v) && v > 0;

export function reachability(pts: Point[], t0: number, t1: number, opts: ReachOptions = {}): Reachability {
  const shortMs = opts.shortMs ?? 30 * 60_000;
  // runs: consecutive points with the same up/down, up to the end of the range
  const runs: Array<{ from: number; up: boolean }> = [];
  for (const p of pts) {
    if (p.t > t1) break;
    const up = isUp(p.v);
    if (!runs.length || runs[runs.length - 1].up !== up) runs.push({ from: p.t, up });
  }
  const res: Reachability = { periods: [], outages: 0, downMs: 0, longestMs: 0, shortOutages: 0, shortDownMs: 0, pausedMs: 0 };
  if (!runs.length) return res;
  res.up = runs[runs.length - 1].up;
  let upMs = 0;
  runs.forEach((run, i) => {
    const last = i === runs.length - 1;
    const end = last ? t1 : runs[i + 1].from;
    // flaky: short, started inside the range, already over
    if (!run.up && !last && run.from >= t0) {
      const d = end - run.from;
      if (d > 0 && d < shortMs) {
        res.shortOutages++;
        res.shortDownMs += d;
      }
    }
    const from = Math.max(t0, run.from);
    const to = Math.min(t1, end);
    if (to <= from) return;
    const state: ReachState = run.up ? 'up' : last && opts.pausedNow ? 'paused' : 'down';
    res.periods.push({ from, to, state });
    const d = to - from;
    if (state === 'up') upMs += d;
    else if (state === 'paused') res.pausedMs += d;
    else {
      res.outages++;
      res.downMs += d;
      res.longestMs = Math.max(res.longestMs, d);
    }
  });
  const known = upMs + res.downMs;
  if (known > 0) res.ratio = upMs / known;
  return res;
}
