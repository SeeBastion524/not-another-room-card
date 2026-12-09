import { test } from 'node:test';
import assert from 'node:assert/strict';
import { absoluteHumidity, combineSeries, absHumidityFactor } from '../src/core/humidity.js';
import { normalizeRoomCardConfig } from '../src/core/config/normalize.js';

test('absolute humidity (Magnus): 20 °C / 50 % ≈ 8.6 g/m³, heating keeps it, implausible input rejected', () => {
  assert.ok(Math.abs(absoluteHumidity(20, 50) - 8.63) < 0.05);
  assert.ok(Math.abs(absoluteHumidity(0, 100) - 4.85) < 0.05);
  // same air heated from 18 to 22 °C: relative humidity drops, absolute stays
  const ah = absoluteHumidity(18, 60);
  const rhAt22 = (ah / absoluteHumidity(22, 100)) * 100;
  assert.ok(rhAt22 < 60 && Math.abs(absoluteHumidity(22, rhAt22) - ah) < 1e-9);
  assert.equal(absoluteHumidity(20, 120), undefined);
  assert.equal(absoluteHumidity(-327.68, 50), undefined);
});

test('combineSeries merges change points, carries values forward, keeps gaps', () => {
  const t = [{ t: 0, v: 20 }, { t: 10, v: 22 }, { t: 30, v: NaN }];
  const h = [{ t: 5, v: 50 }, { t: 20, v: 40 }];
  const out = combineSeries(t, h, (a, b) => a + b);
  assert.deepEqual(out.map((p) => p.t), [5, 10, 20, 30]);
  assert.deepEqual(out.slice(0, 3).map((p) => p.v), [70, 72, 62]);
  assert.ok(Number.isNaN(out[3].v));
});

test('config: absolute_humidity true → computed, entity → sensor, other → issue', () => {
  const m = normalizeRoomCardConfig({
    type: 'x',
    name: 'Bad',
    header: [
      { entity: 'climate.bad', attribute: 'current_humidity', absolute_humidity: true },
      { entity: 'sensor.feuchte', absolute_humidity: 'sensor.abs_feuchte' },
      { entity: 'sensor.feuchte2', absolute_humidity: 3 },
    ],
  });
  assert.equal((<any>m.header[0]).absoluteHumidity, 'computed');
  assert.equal((<any>m.header[1]).absoluteHumidity, 'sensor.abs_feuchte');
  assert.equal((<any>m.header[2]).absoluteHumidity, undefined);
  assert.ok(m.issues.some((i) => i.path === 'header[2].absolute_humidity'));
});

test('absolute humidity sensors are shown in g/m³ whatever their unit', () => {
  assert.equal(absHumidityFactor('g/m³'), 1);
  assert.equal(absHumidityFactor('mg/m³'), 0.001);
  assert.equal(absHumidityFactor('mg/m3'), 0.001);
  assert.equal(absHumidityFactor('kg/m³'), 1000);
  assert.equal(absHumidityFactor(undefined), 1);
  assert.ok(Math.abs(6991.5 * absHumidityFactor('mg/m³') - 6.9915) < 1e-9);
});
