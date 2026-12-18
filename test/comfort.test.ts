import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dewPoint, surfaceTemp, surfaceHumidity, mouldRisk, humidityComfort, airingHint, findOutdoor, climateInsight, humidityReason, mouldReason, coldReason, frostReason, comfortTempReason } from '../src/core/comfort.js';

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

test('airing hint (#205): outside air at room temperature vs. the room – helps from 5 points drier, worse from 3 wetter', () => {
  // (room %, outside air in the room %, risk)
  assert.equal(airingHint(65, 40, 'raised'), 'helps');
  assert.equal(airingHint(65, 60, 'raised'), 'helps');
  assert.equal(airingHint(65, 61, 'raised'), undefined, 'not drier enough');
  assert.equal(airingHint(65, 67, 'raised'), undefined, 'not wetter enough');
  assert.equal(airingHint(65, 68, 'raised'), 'worse');
  assert.equal(airingHint(35, 20, 'low'), 'dries');
  assert.equal(airingHint(50, 30, 'low'), undefined, 'room fine: no tip');
});

test('rhAt (#205): the outside air in the room terms – water kept, temperature changed', async () => {
  const { rhAt, condenses, AIRING_HELPS, AIRING_WORSE } = await import('../src/core/comfort.js');
  // the garage: 8 °C / 81 % outside is 95 % at 5.7 °C – wetter than the garage's 86 %, though 81 < 86
  near(rhAt(8, 81, 5.7), 94.9, 0.2);
  // winter: 0 °C / 90 % outside is 22 % at 21 °C – "90 % outside and I should air?"
  near(rhAt(0, 90, 21), 22.2, 0.2);
  near(rhAt(21, rhAt(0, 90, 21), 0), 90, 1e-9);
  near(rhAt(15, 60, 15), 60, 1e-9);
  // summer cellar: 25 °C / 60 % outside condenses at 12 °C
  assert.ok(condenses(rhAt(25, 60, 12)));
  assert.ok(!condenses(99.4) && condenses(99.5));
  assert.equal(AIRING_HELPS, 5);
  assert.equal(AIRING_WORSE, 3);
  // the garage as a whole: risk high, tip "worse", numbers behind it
  const ins = climateInsight(5.7, 86, { entity: 'weather.x', temp: 8, rh: 81 });
  assert.equal(ins.airing, 'worse');
  near(ins.outsideHere!, 94.9, 0.2);
  near(ins.outsideAh!, 6.7, 0.05);
  near(ins.insideAh!, 6.1, 0.05);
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

test('reasons: humidity (amber outside 40–60 %), mould (unheated at most amber), cold zones (too warm amber, colder only a note)', () => {
  const c = (r) => `${r.code}:${r.severity}`;
  assert.equal(c(humidityReason('sensor.rh', 50)), 'climate.humidity_ok:ok');
  // #186: dry amber only below 35 %, 35–40 % a quiet note
  assert.equal(c(humidityReason('sensor.rh', 37)), 'climate.humidity_low:info');
  assert.equal(c(humidityReason('sensor.rh', 34)), 'climate.humidity_dry:warn');
  // humid amber only with a raised mould risk (unknown risk: the room-air rule – raised)
  assert.equal(c(humidityReason(undefined, 66)), 'climate.humidity_humid:warn');
  assert.equal(c(humidityReason(undefined, 62, 'raised')), 'climate.humidity_humid:warn');
  assert.equal(c(humidityReason(undefined, 62, 'low')), 'climate.humidity_high:info');
  assert.deepEqual(humidityReason('sensor.rh', 66).values, { value: 66, lo: 40, hi: 60, dry: 35 });
  assert.equal(c(mouldReason({ level: 'low' })), 'climate.mould_low:ok');
  assert.equal(c(mouldReason({ level: 'raised' })), 'climate.mould_raised:warn');
  assert.equal(c(mouldReason({ level: 'high', surfaceRh: 93, dewPoint: 12.9 })), 'climate.mould_high:crit');
  assert.equal(c(mouldReason({ level: 'high' }, true)), 'climate.mould_high:warn');
  assert.deepEqual(mouldReason({ level: 'high', surfaceRh: 93, dewPoint: 12.9 }).values, { surface_rh: 93, dew_point: 12.9 });
  assert.equal(c(coldReason('fridge', 5, 'climate.k')), 'cold.ok:ok');
  assert.equal(c(coldReason('fridge', 8, 'climate.k')), 'cold.too_warm:warn');
  assert.equal(c(coldReason('freezer', -22, 'climate.g')), 'cold.colder_than_needed:info');
  assert.deepEqual(coldReason('fridge', 8, 'climate.k', 'Kühlschrank').values, { kind: 'fridge', temp: 8, label: 'Kühlschrank' });
  // #186: with its setpoint – warmer than recommended on purpose is no fault, not holding it is
  assert.equal(c(coldReason('fridge', 8.3, 'climate.k', undefined, 8)), 'cold.setpoint_high:info');
  assert.equal(c(coldReason('fridge', 9.4, 'climate.k', undefined, 8)), 'cold.not_holding:warn');
  assert.equal(c(coldReason('fridge', 5, 'climate.k', undefined, 5)), 'cold.ok:ok');
  assert.equal(c(coldReason('fridge', 3, 'climate.k', undefined, 3)), 'cold.colder_than_needed:info');
  assert.equal(c(coldReason('freezer', -16.5, 'climate.g', undefined, -18)), 'cold.not_holding:warn');
  assert.equal(c(coldReason('freezer', -16, 'climate.g', undefined, -16)), 'cold.setpoint_high:info');
});

// ---------- #193: by kind of room ----------

test('frost: heated amber ≤ 10 / red ≤ 5 °C, unheated amber ≤ 3 / red ≤ 1 °C, outdoor none', () => {
  const sev = (t: number, k: 'heated' | 'unheated' | 'outdoor') => frostReason('sensor.t', t, k)?.severity;
  assert.equal(sev(10.5, 'heated'), undefined);
  assert.equal(sev(10, 'heated'), 'warn');
  assert.equal(sev(5, 'heated'), 'crit');
  assert.equal(frostReason('sensor.t', 4, 'heated')?.code, 'climate.frost_heating');
  assert.equal(sev(3.1, 'unheated'), undefined);
  assert.equal(sev(3, 'unheated'), 'warn');
  assert.equal(sev(1, 'unheated'), 'crit');
  assert.equal(frostReason('sensor.t', 2, 'unheated')?.code, 'climate.frost_pipes');
  assert.equal(sev(-5, 'outdoor'), undefined);
});

test('comfort range: heated without thermostat 3 / 5 K below; unheated only with an own range, as written', () => {
  const r = (t: number, kind: 'heated' | 'unheated', own = false, thermostat = false, range: [number, number] = [20, 24]) => {
    const x = comfortTempReason('sensor.t', t, range, kind, own, thermostat);
    return x ? `${x.code.slice(8)}:${x.severity}` : undefined;
  };
  assert.equal(r(17, 'heated'), undefined, 'exactly 3 K below: still fine');
  assert.equal(r(16.9, 'heated'), 'temp_low:warn');
  assert.equal(r(14.9, 'heated'), 'temp_low:crit');
  assert.equal(r(29, 'heated'), undefined, 'above: the heat rule speaks');
  assert.equal(r(10, 'heated', false, true), undefined, 'a thermostat judges itself');
  assert.equal(r(10, 'unheated'), undefined, 'cellar without an own range: quiet');
  assert.equal(r(4, 'unheated', true, false, [5, 18]), 'temp_low:warn');
  assert.equal(r(1.5, 'unheated', true, false, [5, 18]), 'temp_low:crit');
  assert.equal(r(19, 'unheated', true, false, [5, 18]), 'temp_high:warn');
  assert.equal(r(21.5, 'unheated', true, false, [5, 18]), 'temp_high:crit');
});

test('humidity: below 25 % red (#193); airing brings in more water when the outside air holds more ("worse")', () => {
  assert.equal(humidityReason('sensor.rh', 30).severity, 'warn');
  assert.equal(humidityReason('sensor.rh', 24).severity, 'crit');
  // summer cellar: 14 °C, 75 % inside – 25 °C, 60 % outside would be 113 % in the cellar
  assert.equal(climateInsight(14, 75, { entity: 'weather.x', temp: 25, rh: 60 }).airing, 'worse');
  assert.equal(climateInsight(14, 75, { entity: 'weather.x', temp: 5, rh: 80 }).airing, 'helps');
  assert.equal(climateInsight(14, 50, { entity: 'weather.x', temp: 25, rh: 60 }).airing, undefined, 'not humid: no advice');
});

test('cold zones in °F (#202): judged against the °C recommendation, shown as HA shows them', () => {
  const c = (r: { code: string; severity: string }) => `${r.code}:${r.severity}`;
  // 44 °F = 6.7 °C: within 4–7 °C
  assert.equal(c(coldReason('fridge', 44, 'climate.k', undefined, undefined, '°F')), 'cold.ok:ok');
  assert.equal(c(coldReason('fridge', 46, 'climate.k', undefined, undefined, '°F')), 'cold.too_warm:warn');
  assert.equal(c(coldReason('freezer', 0, 'climate.g', undefined, undefined, '°F')), 'cold.ok:ok');
  assert.equal(c(coldReason('freezer', -6, 'climate.g', undefined, undefined, '°F')), 'cold.colder_than_needed:info');
  // own setpoint: 1.5 °F above it is 0.83 K – still holding (from 1 K on not)
  assert.equal(c(coldReason('fridge', 40.5, 'climate.k', undefined, 39, '°F')), 'cold.ok:ok');
  assert.equal(c(coldReason('fridge', 41.5, 'climate.k', undefined, 39, '°F')), 'cold.not_holding:warn');
  // setpoint 46 °F (7.8 °C) is above 7 °C
  assert.equal(c(coldReason('fridge', 46, 'climate.k', undefined, 46, '°F')), 'cold.setpoint_high:info');
  assert.deepEqual(coldReason('fridge', 46, 'climate.k', undefined, 46, '°F').values, { kind: 'fridge', temp: 46, target: 46 });
});

test('cold zones in °F (#202): detected from max_temp in °F, band as the texts show it', async () => {
  const { coldStorageKind, coldBand } = await import('../src/core/comfort.js');
  assert.equal(coldStorageKind({ max_temp: 46, hvac_modes: ['cool'] }, '°F'), 'fridge');
  assert.equal(coldStorageKind({ max_temp: 10, hvac_modes: ['cool'] }, '°F'), 'freezer');
  assert.equal(coldStorageKind({ max_temp: 86, hvac_modes: ['cool'] }, '°F'), undefined);
  assert.deepEqual(coldBand('fridge', '°F'), [39, 45]);
  assert.deepEqual(coldBand('freezer', '°F'), [-4, 0]);
  assert.deepEqual(coldBand('freezer'), [-20, -18]);
});
