import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dewPoint, surfaceTemp, surfaceHumidity, mouldRisk, humidityComfort, airingHint, findOutdoor, climateInsight } from '../src/core/comfort.js';

const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

test('dew point (Magnus): 20 °C / 50 % ≈ 9.3 °C', () => {
  near(dewPoint(20, 50), 9.3, 0.1);
  assert.equal(dewPoint(20, 0), undefined);
});

test('LfU example: 20 °C, 50 %, wall 12.6 °C → about 80 % at the wall', () => {
  near(surfaceHumidity(20, 50, 12.6), 80, 1);
});

test('DIN 4108-2 reference: 20 °C inside, −5 °C outside, fRsi 0.7 → 12.5 °C surface', () => {
  near(surfaceTemp(20, -5), 12.5, 0.01);
});

test('mould risk: surface-based with outdoor temperature, room-based without', () => {
  assert.equal(mouldRisk(20, 50, -5).level, 'high'); // ≈ 80 % at the coldest spot
  assert.equal(mouldRisk(21, 40, 5).level, 'low');
  assert.equal(mouldRisk(20, 45, -5).level, 'raised');
  assert.equal(mouldRisk(21, 55).level, 'low');
  assert.equal(mouldRisk(21, 65).level, 'raised');
  assert.equal(mouldRisk(21, 72).level, 'high');
  assert.equal(mouldRisk(22, 65, 25).level, 'raised'); // summer: outdoor warmer → room rule
});

test('comfort band 40–60 % (UBA)', () => {
  assert.equal(humidityComfort(38), 'dry');
  assert.equal(humidityComfort(40), 'ok');
  assert.equal(humidityComfort(60), 'ok');
  assert.equal(humidityComfort(61), 'humid');
});

test('airing hint', () => {
  assert.equal(airingHint(11, 4, 65, 'raised'), 'helps');
  assert.equal(airingHint(11, 10.5, 65, 'raised'), undefined); // outside not drier enough
  assert.equal(airingHint(6.5, 3, 35, 'low'), 'dries');
  assert.equal(airingHint(8, 4, 50, 'low'), undefined);
});

test('outdoor: explicit, home forecast, first weather entity; °F converted', () => {
  const st = (attributes) => ({ entity_id: '', state: 'cloudy', attributes, last_changed: '', last_updated: '' });
  const states = {
    'weather.a': st({ temperature: 41, temperature_unit: '°F', humidity: 80 }),
    'weather.b': st({ temperature: 3 }),
  };
  const o = findOutdoor(states);
  assert.equal(o.entity, 'weather.a');
  near(o.temp, 5, 0.01);
  assert.equal(findOutdoor({ ...states, 'weather.forecast_home': st({ temperature: 2, humidity: 90 }) }).entity, 'weather.forecast_home');
  assert.equal(findOutdoor(states, 'weather.b').rh, undefined);
  assert.equal(findOutdoor({}), undefined);
  const ins = climateInsight(21, 62, { entity: 'weather.x', temp: 2, rh: 85 });
  assert.equal(ins.comfort, 'humid');
  assert.equal(ins.airing, 'helps');
});

test('cold storage: detection and advice (BfR 7 °C / −18 °C)', async () => {
  const { coldStorageKind, coldAdvice } = await import('../src/core/comfort.js');
  assert.equal(coldStorageKind({ min_temp: 2, max_temp: 9, hvac_modes: ['cool'] }), 'fridge');
  assert.equal(coldStorageKind({ min_temp: -26, max_temp: -15, hvac_modes: ['cool'] }), 'freezer');
  assert.equal(coldStorageKind({ min_temp: 5, max_temp: 30, hvac_modes: ['auto', 'heat'] }), undefined);
  assert.equal(coldStorageKind({ max_temp: 9, hvac_modes: ['heat', 'cool'] }), undefined);
  assert.equal(coldAdvice('fridge', 8), 'too_warm');
  assert.equal(coldAdvice('fridge', 7), 'ok');
  assert.equal(coldAdvice('fridge', 3), 'colder_than_needed');
  assert.equal(coldAdvice('freezer', -18), 'ok');
  assert.equal(coldAdvice('freezer', -16), 'too_warm');
  assert.equal(coldAdvice('freezer', -22), 'colder_than_needed');
});

test('building state moves the coldest wall spot: 21 °C / 58 % at 1 °C outside', async () => {
  const { mouldRisk, BUILDING_FACTOR } = await import('../src/core/comfort.js');
  const old = mouldRisk(21, 58, 1, BUILDING_FACTOR.old);
  const ins = mouldRisk(21, 58, 1, BUILDING_FACTOR.insulated);
  assert.equal(old.level, 'high');
  assert.equal(ins.level, 'low');
  assert.ok(ins.surfaceRh < 70 && old.surfaceRh > 80);
});

test('config: building / surface_factor', async () => {
  const { normalizeRoomCardConfig } = await import('../src/core/config/normalize.js');
  const n = (extra) => normalizeRoomCardConfig({ type: 'x', name: 'Y', ...extra });
  assert.equal(n({}).surfaceFactor, 0.8);
  assert.equal(n({ building: 'old' }).surfaceFactor, 0.7);
  assert.equal(n({ building: 'insulated' }).surfaceFactor, 0.87);
  assert.equal(n({ building: 'old', surface_factor: 0.9 }).surfaceFactor, 0.9);
  assert.ok(n({ surface_factor: 2 }).issues.some((i) => i.path === 'surface_factor'));
});
