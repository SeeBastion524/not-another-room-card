import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readChannel, deviation, activity, aggregate } from '../src/core/channel.js';
import { localize } from '../src/i18n/index.js';

const st = (entity_id, state, attributes = {}) => ({ entity_id, state, attributes, last_changed: '', last_updated: '' });

// Values modeled on a real export (HmIP heating group has no hvac_action).
const states = {
  'climate.arbeitszimmer': st('climate.arbeitszimmer', 'heat', {
    current_temperature: 18.2, temperature: 19.0, current_humidity: 45, min_temp: 5, max_temp: 30,
  }),
  'sensor.l': st('sensor.l', '24', { unit_of_measurement: '%' }),
  'sensor.r': st('sensor.r', '28', { unit_of_measurement: '%' }),
  'climate.kuhl': st('climate.kuhl', 'cool', { current_temperature: 8, temperature: 8, target_temp_step: 1, temperature_unit: '°C' }),
  'sensor.temp': st('sensor.temp', '20.8', { unit_of_measurement: '°C' }),
  'number.soll': st('number.soll', '20.5'),
  'sensor.dead': st('sensor.dead', 'unavailable'),
  'binary_sensor.a': st('binary_sensor.a', 'on'),
  'binary_sensor.b': st('binary_sensor.b', 'off'),
};

test('climate channel reading', () => {
  const r = readChannel(states, { climate: 'climate.arbeitszimmer' });
  assert.equal(r.current, 18.2);
  assert.equal(r.target, 19);
  assert.equal(r.humidity, 45);
  assert.equal(r.unavailable, false);
});

test('sensor + number channel', () => {
  const r = readChannel(states, { current: 'sensor.temp', target: 'number.soll' });
  assert.equal(r.current, 20.8);
  assert.equal(r.target, 20.5);
  assert.equal(r.unit, '°C');
});

test('unavailable source', () => {
  assert.equal(readChannel(states, { current: 'sensor.dead' }).unavailable, true);
  assert.equal(readChannel(states, { climate: 'climate.missing' }).unavailable, true);
  assert.equal(deviation(readChannel(states, { current: 'sensor.dead' })), 'unknown');
});

test('deviation comfort and limit', () => {
  assert.equal(deviation({ current: 18.2, target: 19, unavailable: false }), 'cold');
  assert.equal(deviation({ current: 20.8, target: 20.5, unavailable: false }), 'neutral');
  assert.equal(deviation({ current: 22, target: 20.5, unavailable: false }), 'warm');
  assert.equal(deviation({ current: 8, target: 8, unavailable: false }, 'limit', 1), 'neutral');
  assert.equal(deviation({ current: 10, target: 8, unavailable: false }, 'limit', 1), 'warn');
  assert.equal(deviation({ current: 12, target: 8, unavailable: false }, 'limit', 1), 'crit');
  assert.equal(deviation({ current: 5, target: 8, unavailable: false }, 'limit', 1), 'neutral');
});

test('activity falls back to actuators when hvac_action is missing', () => {
  const ch: any = { climate: 'climate.arbeitszimmer', actuators: { members: [{ entity: 'sensor.l' }, { entity: 'sensor.r' }], display: 'segments' } };
  assert.equal(activity(states, ch, readChannel(states, ch)), 'heating');
  const closed = { ...states, 'sensor.l': st('sensor.l', '0'), 'sensor.r': st('sensor.r', '0') };
  assert.equal(activity(closed, ch, readChannel(closed, ch)), 'idle');
});

test('aggregate', () => {
  const m = [{ entity: 'sensor.l' }, { entity: 'sensor.r' }, { entity: 'sensor.dead' }];
  assert.equal(aggregate(states, m, 'mean').value, 26);
  assert.equal(aggregate(states, m, 'max').value, 28);
  assert.equal(aggregate(states, m, 'mean').unavailableCount, 1);
  const b = [{ entity: 'binary_sensor.a' }, { entity: 'binary_sensor.b' }];
  assert.equal(aggregate(states, b, 'any').value, 1);
  assert.equal(aggregate(states, b, 'all').value, 0);
  assert.equal(aggregate(states, b, 'count_active').value, 1);
});

test('i18n', () => {
  assert.equal(localize('de-DE', 'ui.target'), 'Sollwert');
  assert.equal(localize('fr', 'ui.target'), 'Setpoint');
  assert.equal(localize('de', 'config.invalid_entity', { value: 'x' }), '„x“ ist keine gültige Entity-ID.');
  assert.equal(localize('de', 'no.such.key'), 'no.such.key');
});

test('regulation tone: 0.5 K green, 1 K amber, more red – heating up stays amber', async () => {
  const { regulation } = await import('../src/core/channel.js');
  const r = (current, target) => ({ unavailable: false, current, target });
  assert.equal(regulation(r(21.3, 21), 'idle').tone, 'ok');
  assert.equal(regulation(r(21.5, 21), 'idle').tone, 'ok');
  assert.equal(regulation(r(21.8, 21), 'idle').tone, 'warn');
  assert.equal(regulation(r(22.5, 21), 'idle').tone, 'crit');
  assert.equal(regulation(r(19.0, 21), 'idle').tone, 'crit');
  const up = regulation(r(19.0, 21), 'heating');
  assert.equal(up.tone, 'warn');
  assert.equal(up.correcting, true);
  assert.equal(regulation(r(22.5, 21), 'heating').tone, 'crit'); // too warm while heating: not correcting
  assert.equal(regulation({ unavailable: false, current: 21 }, 'idle'), undefined);
});

test('°F (#202): thermostats read in the system unit, defaults converted, own tolerance as written', async () => {
  const { regulation, deviationReason, perK, toCelsius, fromCelsius } = await import('../src/core/channel.js');
  const f = { 'climate.f': st('climate.f', 'heat', { current_temperature: 71.4, temperature: 70, hvac_modes: ['heat', 'cool'] }) };
  // no temperature_unit on a thermostat: the system's unit decides
  assert.equal(readChannel(f, { climate: 'climate.f' }).unit, '°C');
  const r = readChannel(f, { climate: 'climate.f' }, '°F');
  assert.equal(r.unit, '°F');
  assert.equal(perK('°F'), 1.8);
  assert.equal(perK('°C'), 1);
  assert.equal(toCelsius(212, '°F'), 100);
  assert.equal(fromCelsius(-40, '°F'), -40);
  // +1.4 °F = +0.78 K: amber, not red (red only above 1 K)
  const reg = regulation(r, 'idle')!;
  assert.equal(reg.tone, 'warn');
  assert.ok(Math.abs(reg.delta - 1.4 / 1.8) < 1e-9, 'delta in K');
  // deviation: default 0.5 K = 0.9 °F, an own tolerance stays in the unit the user sees
  assert.equal(deviation({ current: 70.8, target: 70, unit: '°F', unavailable: false }), 'neutral');
  assert.equal(deviation({ current: 70.8, target: 70, unit: '°C', unavailable: false }), 'warm');
  assert.equal(deviation({ current: 70.8, target: 70, unit: '°F', unavailable: false }, 'comfort', 0.5), 'warm');
  // limit semantics, default 1 K = 1.8 °F: red only from 3 × that
  assert.equal(deviation({ current: 41, target: 39, unit: '°F', unavailable: false }, 'limit', undefined, 1), 'warn');
  assert.equal(deviation({ current: 45, target: 39, unit: '°F', unavailable: false }, 'limit', undefined, 1), 'crit');
  // the reason carries K; another quantity keeps its own unit
  const why = deviationReason({ current: 42.8, target: 39.2, unit: '°F', unavailable: false }, 'warn', 'climate.k')!;
  assert.ok(Math.abs(Number(why.values!.delta) - 2) < 1e-9);
  assert.equal(why.values!.unit, undefined);
  assert.equal(deviationReason({ current: 70, target: 60, unit: '%', unavailable: false }, 'warn', 'sensor.x')!.values!.unit, '%');
  // heating while 0.7 °F below (0.39 K): within the default 0.5 K – not "heating"
  const idle = { 'climate.f': st('climate.f', 'heat', { current_temperature: 69.3, temperature: 70 }) };
  assert.equal(activity(idle, {}, { current: 69.3, target: 70, unit: '°F', unavailable: false }), 'idle');
  assert.equal(activity(idle, {}, { current: 69.3, target: 70, unit: '°C', unavailable: false }), 'heating');
});
