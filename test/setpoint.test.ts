import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setpointScale } from '../src/core/setpoint.js';
import { domain, parseAvailability, uptimeBins } from '../src/core/history.js';

test('setpoint bar: 15–28 °C by default, widened by values, clamped to device limits', () => {
  const a = setpointScale(5, 30, [20, 24], [21, 20.5]);
  assert.equal(a.lo, 15);
  assert.equal(a.hi, 28);
  assert.equal(a.pos(15), 0);
  assert.equal(a.pos(28), 100);
  const b = setpointScale(5, 30, [20, 24], [12, 29.5]);
  assert.equal(b.lo, 11);
  assert.equal(b.hi, 30);
  const c = setpointScale(16, 26, [20, 24], [21]);
  assert.deepEqual([c.lo, c.hi], [16, 26]);
});

test('setpoint gradient: green inside the comfort range, amber outside', () => {
  const g = setpointScale(5, 30, [20, 24], [21]).gradient('G', 'Y');
  assert.match(g, /G 38\.5%, G 69\.2%/);
  assert.ok(g.startsWith('linear-gradient(90deg, Y 0%'));
  assert.ok(g.endsWith('Y 100%)'));
});

test('availability: unavailable = outage, any other state = reachable', () => {
  const pts = parseAvailability([
    { s: '12', lu: 0 },
    { s: '13', lu: 10 },
    { s: 'unavailable', lu: 20 },
    { s: '14', lu: 30 },
  ]);
  assert.deepEqual(pts, [
    { t: 0, v: 1 },
    { t: 20_000, v: 0 },
    { t: 30_000, v: 1 },
  ]);
  const r = uptimeBins(pts, 0, 40_000, 4);
  assert.equal(r.outages, 1);
  assert.equal(r.downMs, 10_000);
});

test('domain: never below 0 for non-negative data', () => {
  assert.equal(domain([[{ t: 0, v: 0 }, { t: 1, v: 1.5 }]]).vMin, 0);
  assert.ok(domain([[{ t: 0, v: -3 }, { t: 1, v: 1 }]]).vMin < 0);
});

test('decimate: busy series → min/max per bucket, peaks and gaps kept, short series unchanged', async () => {
  const { decimate } = await import('../src/core/history.js');
  const pts = Array.from({ length: 1000 }, (_, i) => ({ t: i, v: i === 500 ? 99 : i % 3 }));
  pts[700] = { t: 700, v: NaN };
  const d = decimate(pts, 0, 1000, 10);
  assert.ok(d.length <= 10 * 2 + 1);
  assert.ok(d.some((p) => p.v === 99));
  assert.ok(d.some((p) => Number.isNaN(p.v)));
  for (let i = 1; i < d.length; i++) assert.ok(d[i].t >= d[i - 1].t);
  const few = pts.slice(0, 15);
  assert.equal(decimate(few, 0, 1000, 10), few);
});

test('count series: whole numbers without unit; step area closes at the baseline', async () => {
  const { isCountSeries, stepAreaPath } = await import('../src/core/history.js');
  assert.equal(isCountSeries([{ t: 0, v: 2 }, { t: 1, v: NaN }, { t: 2, v: 3 }], ''), true);
  assert.equal(isCountSeries([{ t: 0, v: 2.5 }], ''), false);
  assert.equal(isCountSeries([{ t: 0, v: 2 }], 'W'), false);
  assert.equal(isCountSeries([], ''), false);
  const s = { t0: 0, t1: 10, x0: 0, x1: 100, vMin: 0, vMax: 4, y0: 0, y1: 40 };
  const d = stepAreaPath(s, [{ t: 0, v: 2 }, { t: 5, v: 3 }]);
  assert.match(d, /^M0 40 V20 H50 V10 H100 V40 Z$/);
});

test('radial slots: sequence places items left to right in their order', async () => {
  const { radialSlots } = await import('../src/core/radial.js');
  const seq = radialSlots(4, 180, undefined, true);
  for (let i = 1; i < seq.length; i++) assert.ok(seq[i].x > seq[i - 1].x);
  const pri = radialSlots(4, 180);
  assert.ok(!(pri[1].x > pri[0].x && pri[2].x > pri[1].x && pri[3].x > pri[2].x));
});
