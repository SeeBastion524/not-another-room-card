import { test } from 'node:test';
import assert from 'node:assert/strict';
import { co2Level, co2Sustained, airingMinutes, airingLimitMinutes, isCo2, airReason, CO2_HOLD_MS } from '../src/core/air.js';

test('co2: UBA levels', () => {
  assert.equal(co2Level(650), 'good');
  assert.equal(co2Level(1000), 'stale');
  assert.equal(co2Level(2000), 'stale');
  assert.equal(co2Level(2001), 'bad');
});

test('co2: bad only after 15 min above 2000 ppm', () => {
  const now = 10_000_000;
  const start = now - CO2_HOLD_MS;
  assert.equal(co2Sustained(2300, [{ t: start - 60_000, v: 2100 }, { t: now - 300_000, v: 2200 }], now), true);
  assert.equal(co2Sustained(2300, [{ t: start - 60_000, v: 1900 }, { t: now - 300_000, v: 2200 }], now), false);
  assert.equal(co2Sustained(2300, [{ t: start - 60_000, v: 2100 }, { t: now - 300_000, v: 1800 }], now), false);
  assert.equal(co2Sustained(2300, [{ t: now - 300_000, v: 2200 }], now), false);
  assert.equal(co2Sustained(1500, [{ t: start - 60_000, v: 2100 }], now), false);
});

test('co2: airing time by outdoor temperature, sensor detection', () => {
  assert.equal(airingMinutes(undefined), undefined);
  assert.equal(airingMinutes(-3), '3–5');
  assert.equal(airingMinutes(10), '10–15');
  assert.equal(airingMinutes(22), '20–30');
  // #199: "too long" from 1.5 × the upper time
  assert.deepEqual([airingLimitMinutes(-3), airingLimitMinutes(10), airingLimitMinutes(22), airingLimitMinutes(undefined)], [8, 23, 45, 23]);
  assert.equal(isCo2(<any>{ entity_id: 'sensor.x', state: '800', attributes: { device_class: 'carbon_dioxide' } }), true);
  assert.equal(isCo2(<any>{ entity_id: 'sensor.wz_co2', state: '800', attributes: { unit_of_measurement: 'ppm' } }), true);
  assert.equal(isCo2(<any>{ entity_id: 'sensor.voc', state: '800', attributes: { unit_of_measurement: 'ppm' } }), false);
});

test('co2 reason: green below 1000, advice only (info) up to sustained bad air, then amber – never red', () => {
  const r = (ppm: number, sustained = false) => { const x = airReason('sensor.co2', ppm, sustained); return `${x.code}:${x.severity}`; };
  assert.equal(r(800), 'air.good:ok');
  assert.equal(r(1200), 'air.stale:info');
  assert.equal(r(2300), 'air.bad_short:info');
  assert.equal(r(2300, true), 'air.bad:warn');
  assert.equal(r(1200, true), 'air.stale:info', 'sustained only counts above 2000');
  assert.deepEqual(airReason('sensor.co2', 1200, false).values, { ppm: 1200 });
});
