import { test } from 'node:test';
import assert from 'node:assert/strict';

test('device IP: tracker attribute first, then other attributes, then an address-valued sensor', async () => {
  const { deviceIp, isIp } = await import('../src/core/devices.js');
  assert.ok(isIp('192.0.2.10') && isIp('2001:db8::1') && !isIp('router.local') && !isIp('300.1.1.1'));
  const entities = {
    'sensor.r_ip': { entity_id: 'sensor.r_ip', device_id: 'r' },
    'device_tracker.r': { entity_id: 'device_tracker.r', device_id: 'r' },
    'sensor.x_wan': { entity_id: 'sensor.x_wan', device_id: 'x' },
  };
  const st = (state, attributes = {}) => ({ state, attributes, last_changed: '', last_updated: '' });
  assert.equal(deviceIp('r', entities, <any>{ 'device_tracker.r': st('home', { ip: '192.0.2.10' }), 'sensor.r_ip': st('198.51.100.1') }), '192.0.2.10');
  assert.equal(deviceIp('r', entities, <any>{ 'device_tracker.r': st('home'), 'sensor.r_ip': st('198.51.100.1') }), '198.51.100.1');
  assert.equal(deviceIp('x', entities, <any>{ 'sensor.x_wan': st('online') }), undefined);
});

test('device IP: linked tracker and router tracker with the same MAC', async () => {
  const { deviceIp } = await import('../src/core/devices.js');
  const entities = { 'sensor.m_power': { entity_id: 'sensor.m_power', device_id: 'm' } };
  const st = (state, attributes = {}) => ({ state, attributes, last_changed: '', last_updated: '' });
  const states: any = { 'sensor.m_power': st('5'), 'device_tracker.meter': st('home', { ip: '192.0.2.20', mac: 'AA:BB:CC:00:00:01' }) };
  assert.equal(deviceIp('m', entities, states), undefined);
  assert.equal(deviceIp('m', entities, states, { extra: ['device_tracker.meter'] }), '192.0.2.20');
  assert.equal(deviceIp('m', entities, states, { device: { id: 'm', connections: [['mac', 'aa:bb:cc:00:00:01']] } }), '192.0.2.20');
});
