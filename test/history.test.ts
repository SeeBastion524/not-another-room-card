import { test } from 'node:test';
import assert from 'node:assert/strict';
import { energyFromPower } from '../src/core/history.js';
test('energy from power: each value holds until the next, clipped to the range', () => {
  const h = 3_600_000;
  // 600 W for one hour, then 0 W for one hour → 600 Wh
  assert.equal(energyFromPower([{ t: 0, v: 600 }, { t: h, v: 0 }], 0, 2 * h), 600);
  // value from before the range only counts inside it
  assert.equal(energyFromPower([{ t: -h, v: 1000 }, { t: h, v: 0 }], 0, 2 * h), 1000);
  // a gap counts as zero, the last value holds until the end
  assert.equal(energyFromPower([{ t: 0, v: NaN }, { t: h, v: 200 }], 0, 2 * h), 200);
});

import { rangeStart, tileDecimals, TODAY } from '../src/core/history.js';

test('range start: hours back, or local midnight for "today"', () => {
  const now = new Date(2026, 11, 11, 14, 30).getTime();
  assert.equal(rangeStart(6, now), now - 6 * 3_600_000);
  assert.equal(rangeStart(TODAY, now), new Date(2026, 11, 11, 0, 0).getTime());
  // right after midnight: a few minutes, not yesterday
  const early = new Date(2026, 11, 12, 0, 5).getTime();
  assert.equal(early - rangeStart(TODAY, early), 5 * 60_000);
});

test('tile decimals: own precision wins, capped – an increase never needs 3', () => {
  assert.equal(tileDecimals(1.2345, 3), 3);
  assert.equal(tileDecimals(1.2345, 3, 2), 2);
  assert.equal(tileDecimals(1.2345, 1, 2), 1);
  assert.equal(tileDecimals(5, undefined, 2), 2);
  assert.equal(tileDecimals(50, undefined, 2), 1);
  assert.equal(tileDecimals(500, undefined, 2), 0);
});
