import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connectedClients, deviceMac } from '../src/core/clients.js';

const tr = (id, state, attrs, since = '2026-12-08T08:00:00Z') => ({ entity_id: id, state, attributes: attrs, last_changed: since });

test('clients: connected trackers with matching attribute, sorted by name', () => {
  const states: any = {
    'device_tracker.b': tr('device_tracker.b', 'home', { friendly_name: 'Laptop', essid: 'MeinWLAN' }),
    'device_tracker.a': tr('device_tracker.a', 'home', { friendly_name: 'Handy', essid: 'meinwlan' }),
    'device_tracker.c': tr('device_tracker.c', 'not_home', { friendly_name: 'Tablet', essid: 'MeinWLAN' }),
    'device_tracker.d': tr('device_tracker.d', 'home', { friendly_name: 'Lampe', essid: 'MeinWLAN_IoT' }),
    'sensor.x': tr('sensor.x', 'home', { essid: 'MeinWLAN' }),
  };
  const rows = connectedClients(states, 'essid', 'MeinWLAN');
  assert.deepEqual(rows.map((r) => r.name), ['Handy', 'Laptop']);
  assert.equal(rows[0].since, Date.parse('2026-12-08T08:00:00Z'));
  assert.equal(connectedClients(states, 'ap_mac', 'x').length, 0);
});

test('clients: device MAC from registry connections', () => {
  assert.equal(deviceMac({ id: 'd', connections: [['upnp', 'u'], ['mac', 'aa:bb']] }), 'aa:bb');
  assert.equal(deviceMac({ id: 'd' }), undefined);
});
