import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deviceInfo, primaryEntities, resolveDeviceId } from '../src/core/device.js';

const entities: any = {
  'sensor.gw_clients': { entity_id: 'sensor.gw_clients', device_id: 'gw' },
  'sensor.gw_cpu': { entity_id: 'sensor.gw_cpu', device_id: 'gw', entity_category: 'diagnostic' },
  'switch.gw_led': { entity_id: 'switch.gw_led', device_id: 'gw', entity_category: 'config' },
  'button.gw_restart': { entity_id: 'button.gw_restart', device_id: 'gw' },
  'update.gw_fw': { entity_id: 'update.gw_fw', device_id: 'gw' },
  'sensor.gw_hidden': { entity_id: 'sensor.gw_hidden', device_id: 'gw', hidden: true },
  'sensor.gw_off': { entity_id: 'sensor.gw_off', device_id: 'gw', disabled_by: 'user' },
  'sensor.gw_rx': { entity_id: 'sensor.gw_rx', device_id: 'gw' },
  'sensor.other': { entity_id: 'sensor.other', device_id: 'ap' },
};
const devices = { gw: { id: 'gw', name: 'UCG Ultra', model: 'UCG-Ultra', sw_version: '4.1.13', manufacturer: 'Ubiquiti', area_id: 'buero' } };

test('device: found by id or by any of its entities', () => {
  assert.equal(resolveDeviceId({ device: 'gw' }, entities, devices), 'gw');
  assert.equal(resolveDeviceId({ entity: 'sensor.gw_cpu' }, entities, devices), 'gw');
  assert.equal(resolveDeviceId({ device: 'nope' }, entities, devices), undefined);
  assert.equal(resolveDeviceId({ entity: 'sensor.unknown' }, entities, devices), undefined);
});

test('device: main entities only – no diagnostic/config, hidden, disabled or actions', () => {
  assert.deepEqual(primaryEntities('gw', entities), ['sensor.gw_clients', 'sensor.gw_rx']);
  assert.deepEqual(primaryEntities('none', entities), []);
});

test('device: info line from the registry, entities passed through', () => {
  const parts = deviceInfo(devices.gw, ['model', 'firmware', 'area', 'sensor.gw_ip', 'manufacturer'], (id) => (id === 'buero' ? 'Büro' : undefined));
  assert.deepEqual(parts, [
    { kind: 'text', key: 'model', value: 'UCG-Ultra' },
    { kind: 'text', key: 'firmware', value: '4.1.13' },
    { kind: 'text', key: 'area', value: 'Büro' },
    { kind: 'entity', entity: 'sensor.gw_ip' },
    { kind: 'text', key: 'manufacturer', value: 'Ubiquiti' },
  ]);
  assert.deepEqual(deviceInfo(undefined, ['model', 'sensor.x_ip']), [{ kind: 'entity', entity: 'sensor.x_ip' }]);
});

test('device: info items as objects – attribute and icon', () => {
  assert.deepEqual(
    deviceInfo(devices.gw, [{ entity: 'device_tracker.gw', attribute: 'ip', icon: 'mdi:ip-network-outline' }, { key: 'firmware', icon: 'mdi:memory' }]),
    [
      { kind: 'entity', entity: 'device_tracker.gw', attribute: 'ip', icon: 'mdi:ip-network-outline' },
      { kind: 'text', key: 'firmware', value: '4.1.13', icon: 'mdi:memory' },
    ],
  );
});

test('device info: fixed text from the configuration', () => {
  const parts = deviceInfo(undefined, [{ text: '5 GHz', icon: 'mdi:wifi' }, { text: '' }]);
  assert.deepEqual(parts, [{ kind: 'text', key: 'text', value: '5 GHz', icon: 'mdi:wifi' }]);
});
