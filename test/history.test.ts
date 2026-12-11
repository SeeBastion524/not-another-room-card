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
