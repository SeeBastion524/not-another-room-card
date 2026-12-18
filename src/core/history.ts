// History parsing and SVG path building for the detail sheet (concept §9.3).
// Pure functions – no chart library (performance budget, concept §12).
import { reachability, type ReachOptions } from './reachability.js';
import type { HomeAssistant } from './types.js';

export interface Point {
  t: number; // ms since epoch
  v: number; // NaN = gap (unavailable)
}

/** Compressed entry of the `history/history_during_period` websocket API. */
export interface RawEntry {
  s?: string;
  a?: Record<string, unknown>;
  lu?: number; // seconds
  lc?: number; // seconds
}

/** what a history call needs beyond ids and range: attributes (full response), only significant changes, the state at the start */
export interface HistoryOptions {
  attributes?: boolean;
  significant?: boolean;
  startState?: boolean;
}

/** the one way the card reads history: `history/history_during_period` for some entities in a range */
export function fetchHistory(hass: HomeAssistant, ids: string[], start: number | Date, end: number | Date, o: HistoryOptions = {}): Promise<Record<string, RawEntry[]>> {
  return hass.callWS<Record<string, RawEntry[]>>({
    type: 'history/history_during_period',
    start_time: new Date(start).toISOString(),
    end_time: new Date(end).toISOString(),
    entity_ids: ids,
    include_start_time_state: o.startState ?? true,
    significant_changes_only: !!o.significant,
    minimal_response: !o.attributes,
    no_attributes: !o.attributes,
  });
}

/** states that count as "on" (timeline stretches, 1 in a numeric series) */
export const ON = new Set(['on', 'open', 'opening', 'heat', 'heating', 'home', 'unlocked', 'playing', 'detected', 'connected', 'online']);
const GAP = new Set(['unavailable', 'unknown']);

/**
 * Extracts a numeric series. With `attribute`, values come from attributes (carried forward when an
 * entry has none, as the API omits unchanged attributes). Binary-like states map to 1/0.
 * Unavailable periods become gaps (NaN) so lines are not drawn across them.
 */
export function parseSeries(
  entries: RawEntry[] | undefined,
  attribute?: string,
  plausible: (v: number) => boolean = () => true,
): Point[] {
  const out: Point[] = [];
  if (!entries) return out;
  let attrs: Record<string, unknown> = {};
  for (const e of entries) {
    if (e.a) attrs = { ...attrs, ...e.a };
    const t = (e.lu ?? e.lc ?? 0) * 1000;
    if (e.s !== undefined && GAP.has(e.s)) {
      if (out.length && !Number.isNaN(out[out.length - 1].v)) out.push({ t, v: NaN });
      continue;
    }
    const raw = attribute ? attrs[attribute] : e.s;
    let v: number | undefined;
    if (typeof raw === 'number') v = raw;
    else if (typeof raw === 'string' && raw.trim() !== '' && !Number.isNaN(Number(raw))) v = Number(raw);
    else if (!attribute && typeof raw === 'string') v = ON.has(raw) ? 1 : 0;
    if (v !== undefined && Number.isFinite(v) && plausible(v)) out.push({ t, v });
  }
  return out;
}

/**
 * Reachability of an entity: 1 while it reports anything, 0 while unavailable/unknown – the uptime plot for
 * devices without their own connection sensor (radio thermostats, floor-heating controllers …).
 */
export function parseAvailability(entries: RawEntry[] | undefined): Point[] {
  const out: Point[] = [];
  for (const e of entries ?? []) {
    if (e.s === undefined) continue;
    const v = GAP.has(e.s) ? 0 : 1;
    if (out.length && out[out.length - 1].v === v) continue;
    out.push({ t: (e.lu ?? e.lc ?? 0) * 1000, v });
  }
  return out;
}

/**
 * Removes isolated spikes: a point that differs from both neighbours by more than `threshold`
 * while the neighbours agree (within threshold/2). Real changes persist, glitches do not.
 */
export function despike(pts: Point[], threshold: number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const c = pts[i + 1];
    if (a && c && ![a.v, b.v, c.v].some(Number.isNaN)) {
      if (Math.abs(b.v - a.v) > threshold && Math.abs(b.v - c.v) > threshold && Math.abs(a.v - c.v) <= threshold / 2) continue;
    }
    out.push(b);
  }
  return out;
}

/** Last known value at time t (NaN in a gap, undefined before the first point). */
export function valueAt(pts: Point[], t: number): number | undefined {
  let v: number | undefined;
  for (const p of pts) {
    if (p.t > t) break;
    v = p.v;
  }
  return v;
}

export interface Scale {
  t0: number;
  t1: number;
  x0: number;
  x1: number;
  vMin: number;
  vMax: number;
  y0: number; // top pixel (vMax)
  y1: number; // bottom pixel (vMin)
}

export function x(s: Scale, t: number): number {
  const f = (Math.min(s.t1, Math.max(s.t0, t)) - s.t0) / (s.t1 - s.t0 || 1);
  return round(s.x0 + f * (s.x1 - s.x0));
}

export function y(s: Scale, v: number): number {
  const f = (v - s.vMin) / (s.vMax - s.vMin || 1);
  return round(s.y1 - f * (s.y1 - s.y0));
}

/** Inverse of x(): pixel → time. */
export function tAt(s: Scale, px: number): number {
  const f = (px - s.x0) / (s.x1 - s.x0 || 1);
  return s.t0 + Math.min(1, Math.max(0, f)) * (s.t1 - s.t0);
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Nice y-domain around all values (padding, at least `minSpan` wide). */
export function domain(series: Point[][], minSpan = 2): { vMin: number; vMax: number } {
  const vals = series.flat().map((p) => p.v).filter((v) => !Number.isNaN(v));
  if (!vals.length) return { vMin: 0, vMax: 1 };
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  if (hi - lo < minSpan) {
    const mid = (hi + lo) / 2;
    lo = mid - minSpan / 2;
    hi = mid + minSpan / 2;
  }
  // never below 0 for data that is never negative (duty cycle, power, %) – a "-1" tick just confuses
  const floor = Math.min(...vals) >= 0 ? 0 : -Infinity;
  return { vMin: Math.max(floor, Math.floor(lo - 0.25)), vMax: Math.ceil(hi + 0.25) };
}

/** Polyline path with gaps; the last value is extended to the right edge ("now"). */
export function linePath(s: Scale, pts: Point[]): string {
  const d: string[] = [];
  let pen = false;
  for (const p of pts) {
    if (Number.isNaN(p.v)) {
      pen = false;
      continue;
    }
    d.push(`${pen ? 'L' : 'M'}${x(s, p.t)} ${y(s, p.v)}`);
    pen = true;
  }
  const last = pts[pts.length - 1];
  if (pen && last) d.push(`L${s.x1} ${y(s, last.v)}`);
  return d.join(' ');
}

/** Step path with gaps (setpoints only change in jumps). */
export function stepPath(s: Scale, pts: Point[]): string {
  let d = '';
  let pen = false;
  for (const p of pts) {
    if (Number.isNaN(p.v)) {
      if (pen) d += ` H${x(s, p.t)}`;
      pen = false;
      continue;
    }
    d += pen ? ` H${x(s, p.t)} V${y(s, p.v)}` : `${d ? ' ' : ''}M${x(s, p.t)} ${y(s, p.v)}`;
    pen = true;
  }
  return pen ? `${d} H${s.x1}` : d;
}

/** Closed area under a step path down to the baseline (counts: clients, persons …). */
export function stepAreaPath(s: Scale, pts: Point[]): string {
  const base = y(s, Math.max(s.vMin, 0));
  let d = '';
  let open = false;
  for (const p of pts) {
    if (Number.isNaN(p.v)) {
      if (open) d += ` H${x(s, p.t)} V${base} Z`;
      open = false;
      continue;
    }
    d += open ? ` H${x(s, p.t)} V${y(s, p.v)}` : `${d ? ' ' : ''}M${x(s, p.t)} ${base} V${y(s, p.v)}`;
    open = true;
  }
  return open ? `${d} H${s.x1} V${base} Z` : d;
}

/** a count (clients, persons, open windows): no unit, only whole numbers – drawn as steps, never diagonals */
export function isCountSeries(pts: Point[], unit: string): boolean {
  if (unit) return false;
  let any = false;
  for (const p of pts) {
    if (Number.isNaN(p.v)) continue;
    if (!Number.isInteger(p.v) || p.v < 0) return false;
    any = true;
  }
  return any;
}

/** Constant-value segments (for heatmap strips and on/off bars). */
export function segments(pts: Point[], t1: number): Array<{ from: number; to: number; v: number }> {
  const out: Array<{ from: number; to: number; v: number }> = [];
  for (let i = 0; i < pts.length; i++) {
    const v = pts[i].v;
    if (Number.isNaN(v)) continue;
    out.push({ from: pts[i].t, to: i + 1 < pts.length ? pts[i + 1].t : t1, v });
  }
  return out;
}

/** Nice tick values for a value axis (about 3–6 lines). */
export function valueTicks(vMin: number, vMax: number): number[] {
  const span = vMax - vMin;
  // 1 · 2 · 5 × 10^n, aiming at 3–6 lines for any range (0.5 … 3 000 W alike)
  const raw = span / 5 || 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  const step = Math.max(0.5, (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag);
  const out: number[] = [];
  for (let v = Math.ceil(vMin / step) * step; v <= vMax + 1e-9; v += step) out.push(Number(v.toFixed(4)));
  return out;
}

/** Hours between vertical grid lines for a time range. */
/** the range "today": since local midnight instead of a fixed number of hours */
export const TODAY = 0;

/** start of a range: `hours` back from `now`, or local midnight for TODAY (safe across daylight-saving changes) */
export function rangeStart(hours: number, now: number): number {
  if (hours !== TODAY) return now - hours * 3_600_000;
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** decimals of a tile value: the entity's own display precision, else by size – never more than `max` */
export function tileDecimals(v: number, own: number | null | undefined, max = 3): number {
  const d = typeof own === 'number' ? own : Math.abs(v) < 10 ? 2 : Math.abs(v) < 100 ? 1 : 0;
  return Math.min(d, max);
}

export function tickHours(rangeHours: number): number {
  return rangeHours <= 6 ? 1 : rangeHours <= 24 ? 6 : rangeHours <= 72 ? 12 : 24;
}

/** Full local hours divisible by `everyHours` within [t0, t1] (vertical grid lines). */
export function timeTicks(t0: number, t1: number, everyHours = 6): number[] {
  const out: number[] = [];
  const d = new Date(t0);
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  for (let t = d.getTime(); t < t1; t += 3600_000) {
    if (new Date(t).getHours() % everyHours === 0) out.push(t);
  }
  return out;
}

/** one bar of an uptime plot: share of known time that was up / down; `known` = share of the bin with data */
export interface UptimeBin {
  from: number;
  to: number;
  up: number;
  down: number;
  known: number;
  /** 'up' all good · 'dip' short outage (< half the bin) · 'down' mostly out · 'paused' expected offline · 'none' no data */
  level: 'up' | 'dip' | 'down' | 'paused' | 'none';
}

/**
 * Uptime plot like a status page: the range is cut into `n` bars; each bar is green when the connection held,
 * yellow for a short outage, red when it was mostly gone, grey for a pause running now. Points: 1 = up, 0 = down,
 * NaN = unavailable (counts as down). Before the first point nothing is known. Over the one reachability model
 * (C2): also availability, outages, outage time and the longest outage of the range.
 */
export function uptimeBins(
  pts: Point[],
  t0: number,
  t1: number,
  n: number,
  opts: ReachOptions = {},
): { bins: UptimeBin[]; ratio?: number; outages: number; downMs: number; longestMs: number; pausedMs: number } {
  const reach = reachability(pts, t0, t1, opts);
  const step = (t1 - t0) / n;
  let upAll = 0;
  let knownAll = 0;
  const bins: UptimeBin[] = [];
  for (let b = 0; b < n; b++) {
    const bf = t0 + b * step;
    const bt = bf + step;
    let up = 0;
    let down = 0;
    let paused = 0;
    for (const s of reach.periods) {
      const o = Math.min(bt, s.to) - Math.max(bf, s.from);
      if (o <= 0) continue;
      if (s.state === 'up') up += o;
      else if (s.state === 'down') down += o;
      else paused += o;
    }
    const known = up + down;
    upAll += up;
    knownAll += known;
    const d = known ? down / known : 0;
    const level: UptimeBin['level'] =
      paused > known && paused >= step * 0.05 ? 'paused' : known < step * 0.05 ? 'none' : d === 0 ? 'up' : d < 0.5 ? 'dip' : 'down';
    bins.push({ from: bf, to: bt, up: known ? up / known : 0, down: d, known: known / step, level });
  }
  return { bins, ratio: knownAll ? upAll / knownAll : undefined, outages: reach.outages, downMs: reach.downMs, longestMs: reach.longestMs, pausedMs: reach.pausedMs };
}

/** connection-like states – these get an uptime plot instead of a plain timeline */
export const LINK_STATES: ReadonlySet<string> = new Set(['connected', 'disconnected', 'online', 'offline', 'heartbeat_missed']);

/**
 * Fewer points for long, busy series (network traffic every few seconds = thousands of points): per time
 * bucket the lowest and the highest value in their order, so peaks stay visible. Gaps (NaN) are kept.
 * Series with at most 2 × buckets points come back unchanged.
 */
export function decimate(pts: Point[], t0: number, t1: number, buckets: number): Point[] {
  if (pts.length <= buckets * 2 || t1 <= t0) return pts;
  const span = (t1 - t0) / buckets;
  const out: Point[] = [];
  let cur = -1;
  let lo: Point | undefined;
  let hi: Point | undefined;
  const flush = (): void => {
    if (!lo || !hi) return;
    if (lo === hi) out.push(lo);
    else out.push(...(lo.t <= hi.t ? [lo, hi] : [hi, lo]));
    lo = hi = undefined;
  };
  for (const p of pts) {
    const b = Math.min(buckets - 1, Math.max(0, Math.floor((p.t - t0) / span)));
    if (b !== cur) {
      flush();
      cur = b;
    }
    if (Number.isNaN(p.v)) {
      flush();
      out.push(p);
      continue;
    }
    if (!lo || p.v < lo.v) lo = p;
    if (!hi || p.v > hi.v) hi = p;
  }
  flush();
  return out;
}

/**
 * Energy from a power series in the range [t0, t1]: every value holds until the next one (HA reports changes,
 * statistics are period means). Gaps (NaN) count as zero. Result in value-unit × hours (W → Wh, kW → kWh).
 */
export function energyFromPower(pts: Point[], t0: number, t1: number): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const v = pts[i].v;
    if (!Number.isFinite(v)) continue;
    const a = Math.max(pts[i].t, t0);
    const b = Math.min(i + 1 < pts.length ? pts[i + 1].t : t1, t1);
    if (b > a) sum += v * (b - a);
  }
  return sum / 3_600_000;
}
