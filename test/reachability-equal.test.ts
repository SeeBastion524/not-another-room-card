// C2 (#181): one reachability model for the uptime bars and the "flaky" check. Before the move both are copied
// here as they were; on many generated histories the new code must give exactly the same numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uptimeBins, parseAvailability, parseSeries } from '../src/core/history.js';
import { linkStat, FLAKY, LINK_WINDOW_MS } from '../src/core/link-quality.js';

type Point = { t: number; v: number };
const parse = (entries: any[] | undefined, reach: boolean): Point[] => (reach ? parseAvailability(entries) : parseSeries(entries));

function oldUptimeBins(
  pts: Point[],
  t0: number,
  t1: number,
  n: number,
): { bins: any[]; ratio?: number; outages: number; downMs: number } {
  const step = (t1 - t0) / n;
  const segs: Array<{ from: number; to: number; up: boolean }> = [];
  for (let i = 0; i < pts.length; i++) {
    const from = Math.max(t0, pts[i].t);
    const to = Math.min(t1, i + 1 < pts.length ? pts[i + 1].t : t1);
    if (to > from) segs.push({ from, to, up: pts[i].v > 0 });
  }
  let upAll = 0;
  let knownAll = 0;
  // outages in the range: each change from up (or the range start) to down counts once
  let outages = 0;
  let downMs = 0;
  segs.forEach((s, i) => {
    if (s.up) return;
    downMs += s.to - s.from;
    if (i === 0 || segs[i - 1].up) outages++;
  });
  const bins: any[] = [];
  for (let b = 0; b < n; b++) {
    const bf = t0 + b * step;
    const bt = bf + step;
    let up = 0;
    let down = 0;
    for (const s of segs) {
      const o = Math.min(bt, s.to) - Math.max(bf, s.from);
      if (o <= 0) continue;
      if (s.up) up += o;
      else down += o;
    }
    const known = up + down;
    upAll += up;
    knownAll += known;
    const d = known ? down / known : 0;
    const level: any = known < step * 0.05 ? 'none' : d === 0 ? 'up' : d < 0.5 ? 'dip' : 'down';
    bins.push({ from: bf, to: bt, up: known ? up / known : 0, down: d, known: known / step, level });
  }
  return { bins, ratio: knownAll ? upAll / knownAll : undefined, outages, downMs };
}

function oldLinkStat(entries: any[] | undefined, reach: boolean, now: number, windowMs = LINK_WINDOW_MS): any {
  const pts = parse(entries, reach).filter((p) => p.t <= now);
  if (!pts.length) return undefined;
  const t0 = now - windowMs;
  const isUp = (v: number): boolean => Number.isFinite(v) && v > 0;
  let outages = 0;
  let downMs = 0;
  let downSince: number | undefined;
  for (const p of pts) {
    if (!isUp(p.v)) {
      if (downSince === undefined) downSince = p.t;
    } else if (downSince !== undefined) {
      const d = p.t - downSince;
      // only short outages that started inside the window are "flaky"
      if (d > 0 && d < FLAKY.shortMs && downSince >= t0) {
        outages++;
        downMs += d;
      }
      downSince = undefined;
    }
  }
  return { up: isUp(pts[pts.length - 1].v), outages, downMs };
}

/** deterministic pseudo-random numbers (mulberry32) */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const H = 3_600_000;
const NOW = 100 * H;

/** a raw HA history: connection states or reachability, steps from a few seconds to many hours, some before the window */
function history(seed: number): { entries: any[]; reach: boolean } {
  const r = rng(seed);
  const reach = r() < 0.5;
  const states = reach ? ['21.5', '22', 'unavailable', 'unknown'] : ['on', 'off', 'home', 'not_home', 'unavailable', 'connected', 'disconnected'];
  const entries: any[] = [];
  let t = NOW - (24 + r() * 30) * H;
  while (t < NOW + H) {
    entries.push({ s: states[Math.floor(r() * states.length)], lu: t / 1000 });
    const pick = r();
    t += pick < 0.3 ? r() * 60_000 : pick < 0.7 ? r() * 40 * 60_000 : r() * 6 * H;
  }
  return { entries, reach };
}

test('reachability: uptime bars as before (ratio, outages, outage time, every bin)', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const { entries, reach } = history(seed);
    const pts = parse(entries, reach);
    for (const [t0, t1, n] of [[NOW - 24 * H, NOW, 60], [NOW - 6 * H, NOW, 60], [NOW - 72 * H, NOW, 24], [NOW - 3 * H, NOW - H, 7]]) {
      const { bins, ratio, outages, downMs } = uptimeBins(pts, t0, t1, n);
      assert.deepEqual({ bins, ratio, outages, downMs }, oldUptimeBins(pts, t0, t1, n), `seed ${seed} range ${(t1 - t0) / H} h`);
    }
  }
});

test('reachability: flaky statistics as before (short outages, their time, up now)', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const { entries, reach } = history(seed);
    for (const now of [NOW, NOW - 5 * H]) assert.deepEqual(linkStat(entries, reach, now), oldLinkStat(entries, reach, now), `seed ${seed}`);
  }
  assert.equal(linkStat([], true, NOW), undefined);
  assert.ok(FLAKY.shortMs > 0);
});
