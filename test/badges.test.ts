import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reasonBadge, badgeMap } from '../src/core/badges.js';

const st = (attributes) => ({ entity_id: '', state: 'on', attributes, last_changed: '', last_updated: '' });
const states = {
  'binary_sensor.leak': st({ device_class: 'moisture', friendly_name: 'Wasser' }),
  'binary_sensor.p': st({ device_class: 'problem', friendly_name: 'Problem' }),
  'binary_sensor.x': st({ device_class: 'vibration', friendly_name: 'Rütteln' }),
  'update.fw': st({ friendly_name: 'Firmware' }),
};

test('badge per reason: category icon, unknown class → dot, offline/paused → none', () => {
  const leak = reasonBadge({ code: 'device.problem', severity: 'crit', entity: 'binary_sensor.leak', values: { device_class: 'moisture' } }, states);
  assert.equal(leak.icon, 'mdi:water-alert');
  assert.equal(leak.title, 'Wasser');
  assert.equal(reasonBadge({ code: 'device.problem', severity: 'warn', entity: 'binary_sensor.x', values: { device_class: 'vibration' } }, states).icon, undefined);
  assert.equal(reasonBadge({ code: 'device.update', severity: 'info', entity: 'update.fw' }, states).tone, 'info');
  assert.equal(reasonBadge({ code: 'device.unavailable', severity: 'crit', entity: 'a' }, states).icon, 'mdi:link-variant-off');
  assert.equal(reasonBadge({ code: 'device.paused', severity: 'paused', entity: 'a' }, states).icon, 'mdi:pause');
  assert.equal(reasonBadge({ code: 'device.dormant', severity: 'paused', entity: 'a' }, states), undefined);
  const crit = reasonBadge({ code: 'device.battery_critical', severity: 'crit', entity: 'a', values: { percent: 5 } }, states);
  assert.deepEqual([crit.icon, crit.tone, crit.rank], ['mdi:battery-alert-variant-outline', 'crit', 29]);
});

test('badge map: worst event of the device on all its entities', () => {
  const m = badgeMap(
    [{ entities: ['switch.a', 'sensor.a'], level: 'warn', reasons: [{ code: 'device.update', severity: 'info', entity: 'update.fw' }, { code: 'device.problem', severity: 'warn', entity: 'binary_sensor.p', values: { device_class: 'problem' } }] }],
    states,
  );
  assert.equal(m.get('switch.a').icon, 'mdi:alert-circle');
  assert.equal(m.get('sensor.a').tone, 'warn');
});
