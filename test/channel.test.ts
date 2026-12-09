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
  assert.equal(localize('de-DE', 'ui.target'), 'Soll');
  assert.equal(localize('fr', 'ui.target'), 'Target');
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

test('heat demand: mean valve opening, fallback without valves', async () => {
  const { heatDemand } = await import('../src/core/channel.js');
  const st = (state) => ({ entity_id: '', state, attributes: {}, last_changed: '', last_updated: '' });
  const states = { 'sensor.v1': st('0'), 'sensor.v2': st('40'), 'sensor.v3': st('80') };
  const ch: any = { climate: 'climate.x', actuators: { members: [{ entity: 'sensor.v1' }, { entity: 'sensor.v2' }, { entity: 'sensor.v3' }], display: 'segments' } };
  assert.ok(Math.abs(heatDemand(states, ch, 'heating') - 0.4) < 1e-9);
  assert.equal(heatDemand({ 'sensor.v1': st('0') }, <any>{ actuators: { members: [{ entity: 'sensor.v1' }] } }, 'idle'), 0);
  assert.equal(heatDemand({}, { climate: 'climate.x' }, 'heating'), 0.6);
  assert.equal(heatDemand({}, { climate: 'climate.x' }, 'idle'), 0);
});
