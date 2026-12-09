import { test } from 'node:test';
import assert from 'node:assert/strict';
import { badgeFor, badgeMap } from '../src/core/badges.js';

const st = (attributes) => ({ entity_id: '', state: 'on', attributes, last_changed: '', last_updated: '' });
const states = {
  'binary_sensor.leak': st({ device_class: 'moisture', friendly_name: 'Wasser' }),
  'binary_sensor.p': st({ device_class: 'problem', friendly_name: 'Problem' }),
  'binary_sensor.x': st({ device_class: 'vibration', friendly_name: 'Rütteln' }),
  'update.fw': st({ friendly_name: 'Firmware' }),
};

test('badge per reason: category icon, unknown class → dot, offline/paused → none', () => {
  assert.equal(badgeFor({ kind: 'problem', entity: 'binary_sensor.leak', level: 'crit' }, states).icon, 'mdi:water-alert');
  assert.equal(badgeFor({ kind: 'problem', entity: 'binary_sensor.x', level: 'warn' }, states).icon, undefined);
  assert.equal(badgeFor({ kind: 'update', entity: 'update.fw' }, states).tone, 'info');
  assert.equal(badgeFor({ kind: 'unavailable', entity: 'a' }, states).icon, 'mdi:link-variant-off');
  assert.equal(badgeFor({ kind: 'paused', entity: 'a' }, states).icon, 'mdi:pause');
});

test('badge map: worst event of the device on all its entities', () => {
  const m = badgeMap(
    [{ entities: ['switch.a', 'sensor.a'], level: 'warn', reasons: [{ kind: 'update', entity: 'update.fw' }, { kind: 'problem', entity: 'binary_sensor.p', level: 'warn' }] }],
    states,
  );
  assert.equal(m.get('switch.a').icon, 'mdi:alert-circle');
  assert.equal(m.get('sensor.a').tone, 'warn');
});
