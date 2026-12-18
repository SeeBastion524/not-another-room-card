import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeAlarms, safetyKind, safetyReason } from '../src/core/safety.js';

const st: any = (id, state, dc) => ({ entity_id: id, state, attributes: dc ? { device_class: dc } : {} });

test('safety: kinds by device class, binary sensors only', () => {
  assert.equal(safetyKind(st('binary_sensor.rauch', 'off', 'smoke')), 'smoke');
  assert.equal(safetyKind(st('binary_sensor.leck', 'on', 'moisture')), 'moisture');
  assert.equal(safetyKind(st('sensor.co', '3', 'carbon_monoxide')), undefined);
  assert.equal(safetyKind(st('binary_sensor.tuer', 'on', 'door')), undefined);
});

test('safety: active alarms, most severe first, each entity once', () => {
  const states: any = {
    'binary_sensor.leck': st('binary_sensor.leck', 'on', 'moisture'),
    'binary_sensor.rauch': st('binary_sensor.rauch', 'on', 'smoke'),
    'binary_sensor.rauch2': st('binary_sensor.rauch2', 'off', 'smoke'),
    'binary_sensor.gas': st('binary_sensor.gas', 'unavailable', 'gas'),
  };
  const a = activeAlarms(['binary_sensor.leck', 'binary_sensor.rauch', 'binary_sensor.rauch', 'binary_sensor.rauch2', 'binary_sensor.gas'], states);
  assert.deepEqual(a.map((x) => x.kind), ['smoke', 'moisture']);
});

test('occupancy: presence/motion on the card or explicit, undefined without sensors', async () => {
  const { occupied } = await import('../src/core/safety.js');
  const states = {
    'binary_sensor.pm': st('binary_sensor.pm', 'off', 'presence'),
    'binary_sensor.motion': st('binary_sensor.motion', 'on', 'motion'),
    'binary_sensor.tuer': st('binary_sensor.tuer', 'on', 'door'),
    'input_boolean.da': st('input_boolean.da', 'on'),
  };
  assert.equal(occupied([], ['binary_sensor.tuer'], states), undefined);
  assert.deepEqual(occupied([], ['binary_sensor.pm'], states), { on: false, entity: undefined });
  assert.deepEqual(occupied([], ['binary_sensor.pm', 'binary_sensor.motion'], states), { on: true, entity: 'binary_sensor.motion' });
  assert.deepEqual(occupied(['input_boolean.da'], [], states), { on: true, entity: 'input_boolean.da' });
});

test('safety reason: always red, code per kind', () => {
  assert.deepEqual(safetyReason({ entity: 'binary_sensor.rauch', kind: 'smoke' }), { code: 'safety.smoke', severity: 'crit', entity: 'binary_sensor.rauch' });
});
