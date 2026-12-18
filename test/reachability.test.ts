import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reachability } from '../src/core/reachability.js';
import { uptimeBins } from '../src/core/history.js';

const M = 60_000;
const H = 60 * M;
const p = (t: number, v: number) => ({ t, v });

test('reachability: share, outages, outage time, longest outage', () => {
  // 0–10 h up · 10 h 10 min down · up again · 12 h down 1 h · up until 24 h
  const pts = [p(0, 1), p(10 * H, 0), p(10 * H + 10 * M, 1), p(12 * H, 0), p(13 * H, 1)];
  const r = reachability(pts, 0, 24 * H);
  assert.equal(r.outages, 2);
  assert.equal(r.downMs, 70 * M);
  assert.equal(r.longestMs, H);
  assert.equal(r.ratio, (24 * H - 70 * M) / (24 * H));
  assert.equal(r.up, true);
  // short ones (< 30 min, over, started inside): only the 10-minute one
  assert.deepEqual([r.shortOutages, r.shortDownMs], [1, 10 * M]);
  assert.deepEqual(r.periods.map((x) => x.state), ['up', 'down', 'up', 'down', 'up']);
});

test('reachability: an outage running at the range start counts, a running one is never "short"', () => {
  const pts = [p(-2 * H, 0), p(H, 1), p(23 * H + 50 * M, 0)];
  const r = reachability(pts, 0, 24 * H);
  assert.equal(r.outages, 2);
  assert.equal(r.downMs, H + 10 * M);
  assert.equal(r.longestMs, H, 'clipped to the range');
  assert.equal(r.shortOutages, 0, 'the first started before the range, the last is still running');
  assert.equal(r.up, false);
});

test('reachability: a pause running now is grey – neither outage nor in the share', () => {
  const pts = [p(0, 1), p(5 * H, 0), p(5 * H + 5 * M, 1), p(20 * H, 0)];
  const r = reachability(pts, 0, 24 * H, { pausedNow: true });
  assert.equal(r.outages, 1, 'earlier outages still count (no pause history in HA)');
  assert.equal(r.pausedMs, 4 * H);
  assert.equal(r.ratio, (20 * H - 5 * M) / (20 * H));
  assert.equal(r.periods[r.periods.length - 1].state, 'paused');
  // not paused: the same running outage is an outage
  assert.equal(reachability(pts, 0, 24 * H).outages, 2);
  // paused, but online right now: nothing grey
  assert.equal(reachability([p(0, 0), p(H, 1)], 0, 24 * H, { pausedNow: true }).pausedMs, 0);
});

test('reachability: no data – nothing known', () => {
  const r = reachability([], 0, 24 * H);
  assert.deepEqual([r.ratio, r.up, r.outages, r.periods.length], [undefined, undefined, 0, 0]);
  // points only after the range: nothing known either
  assert.equal(reachability([p(25 * H, 1)], 0, 24 * H).ratio, undefined);
});

test('uptime bars: a pause running now is a grey bar, the longest outage comes along', () => {
  const pts = [p(0, 1), p(2 * H, 0), p(2 * H + 20 * M, 1), p(20 * H, 0)];
  const u = uptimeBins(pts, 0, 24 * H, 24, { pausedNow: true });
  assert.deepEqual(u.bins.slice(20).map((b) => b.level), ['paused', 'paused', 'paused', 'paused']);
  assert.equal(u.bins[2].level, 'dip');
  assert.equal(u.outages, 1);
  assert.equal(u.longestMs, 20 * M);
  assert.equal(u.pausedMs, 4 * H);
  assert.equal(uptimeBins(pts, 0, 24 * H, 24).bins[22].level, 'down', 'without the pause: red');
});
