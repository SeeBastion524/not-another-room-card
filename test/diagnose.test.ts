import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diagnosticExport } from '../src/core/diagnose.js';

const st = (state: string, attributes: Record<string, unknown> = {}) => ({ state, attributes, last_changed: '2026-12-14T10:00:00Z', last_updated: '2026-12-14T10:00:00Z' });
const hass = {
  config: { version: '2026.12.1' },
  locale: { language: 'de' },
  areas: { wohnzimmer_konrad: { area_id: 'wohnzimmer_konrad', name: 'Wohnzimmer Konrad' } },
  devices: {
    bridge1: { id: 'bridge1', name: 'Zigbee Bridge Keller', manufacturer: 'Zigbee2MQTT', via_device_id: null },
    thermo: { id: 'thermo', name: 'Thermostat Konrad', manufacturer: 'Danfoss', model: 'eTRV0100', via_device_id: 'bridge1', area_id: 'wohnzimmer_konrad', serial_number: 'SN123' },
    plug: { id: 'plug', name: 'Steckdose Frieda', via_device_id: 'bridge1' },
  },
  entities: {
    'climate.thermostat_konrad': { device_id: 'thermo', platform: 'mqtt' },
    'sensor.thermostat_konrad_battery': { device_id: 'thermo', platform: 'mqtt', entity_category: 'diagnostic' },
    'binary_sensor.bridge_keller_connection_state': { device_id: 'bridge1', platform: 'mqtt', entity_category: 'diagnostic' },
    'switch.steckdose_frieda': { device_id: 'plug', platform: 'mqtt' },
    'device_tracker.handy_frieda': { platform: 'unifi' },
  },
  states: {
    'climate.thermostat_konrad': st('heat', { friendly_name: 'Thermostat Konrad', current_temperature: 19.5, temperature: 21, ip_address: '192.0.2.44' }),
    'sensor.thermostat_konrad_battery': st('8', { friendly_name: 'Thermostat Konrad Batterie', device_class: 'battery', unit_of_measurement: '%' }),
    'binary_sensor.bridge_keller_connection_state': st('off', { friendly_name: 'Bridge Keller Verbindung', device_class: 'connectivity' }),
    'switch.steckdose_frieda': st('unavailable', { friendly_name: 'Steckdose Frieda' }),
    'device_tracker.handy_frieda': st('home', { friendly_name: 'Handy Frieda', essid: 'WLAN-Frieda', mac: 'aa:bb:cc:dd:ee:ff', ip: '192.0.2.50' }),
    'weather.home': st('cloudy', { friendly_name: 'Zuhause', temperature: 3, humidity: 80, latitude: 47.3 }),
  },
};
const config = {
  type: 'custom:not-another-room-card',
  name: 'Wohnzimmer Konrad',
  area: 'wohnzimmer_konrad',
  header: [{ channels: [{ climate: 'climate.thermostat_konrad' }] }],
  elements: ['switch.steckdose_frieda', 'sensor.gibt_es_nicht_frieda'],
};
const reasons = [
  { code: 'device.unavailable', severity: 'crit', entity: 'switch.steckdose_frieda', device: 'plug', values: { gateway: 'Zigbee Bridge Keller', gateway_id: 'bridge1' } },
  { code: 'device.battery_critical', severity: 'crit', entity: 'sensor.thermostat_konrad_battery', device: 'thermo', values: { percent: 8 } },
  { code: 'device.missing', severity: 'crit', entity: 'sensor.gibt_es_nicht_frieda' },
  { code: 'regulation.correcting', severity: 'warn', values: { delta: -1.5 } },
] as any;
const run = (cfg: object = config) => diagnosticExport({ hass: hass as any, config: cfg, reasons, issues: ['elements[1]: config.missing'], version: '0.9.6', now: Date.parse('2026-12-14T12:00:00Z') });

test('export: no names, areas, IP/MAC, SSID, serials or coordinates – only what replays the card', () => {
  const out = JSON.stringify(run());
  for (const secret of ['Konrad', 'konrad', 'Frieda', 'frieda', 'Keller', '192.0.2', 'aa:bb', 'WLAN', 'SN123', '47.3']) assert.ok(!out.includes(secret), `leaked: ${secret}`);
});

test('export: fixture format the runner reads directly, plus meta, hints and reasons', () => {
  const e = run();
  assert.equal(e.meta.source, 'export');
  assert.equal(e.meta.ha, '2026.12.1');
  assert.equal(e.meta.card, '0.9.6');
  assert.equal(e.meta.now, '2026-12-14T12:00:00.000Z');
  assert.equal(e.meta.language, 'de');
  assert.deepEqual(e.issues, ['elements[1]: config.missing']);
  assert.equal(e.cards.length, 1);
  assert.equal((e.cards[0] as any).name, 'Karte 1');
  // the card's entities, the device's battery, the gateway with its connection sensor (the "gateway offline" cause), weather
  const ids = Object.keys(e.states);
  assert.ok(ids.some((id) => id.startsWith('climate.')) && ids.some((id) => id.endsWith('_battery')));
  assert.ok(ids.some((id) => id.startsWith('binary_sensor.') && id.endsWith('_connection_state')), 'gateway entities for #177');
  assert.ok(ids.includes(Object.keys(e.states).find((id) => id.startsWith('weather.'))!));
  assert.ok(!ids.some((id) => id.startsWith('device_tracker.')), 'no network clients without clients:');
});

test('export: reasons rewritten with the same neutral ids and names', () => {
  const e = run();
  const cfg = e.cards[0] as any;
  const [plug, missing] = cfg.elements;
  const unavailable = e.reasons.find((r) => r.code === 'device.unavailable')!;
  assert.equal(unavailable.entity, plug, 'same id as in the card');
  assert.match(String(unavailable.values?.gateway), /^Gerät \d+$/);
  assert.equal(e.devices[String(unavailable.values?.gateway_id)].name, unavailable.values?.gateway);
  assert.equal(e.devices[unavailable.device!].via_device_id, unavailable.values?.gateway_id);
  // a missing entity: neutral in the card and in the reason alike
  assert.match(missing, /^sensor\.unknown\d+$/);
  assert.equal(e.reasons.find((r) => r.code === 'device.missing')!.entity, missing);
  assert.equal(e.reasons.find((r) => r.code === 'device.battery_critical')!.values?.percent, 8);
  assert.deepEqual(e.reasons.find((r) => r.code === 'regulation.correcting')!.values, { delta: -1.5 });
});

test('export: network clients only for a card that lists them', () => {
  const e = run({ ...config, clients: { entity: 'climate.thermostat_konrad', attribute: 'essid', value: 'WLAN-Frieda' } });
  const tracker = Object.keys(e.states).find((id) => id.startsWith('device_tracker.'));
  assert.ok(tracker);
  const out = JSON.stringify(e);
  assert.ok(!out.includes('aa:bb') && !out.includes('192.0.2') && !out.includes('Frieda'));
  // the network name is neutral – the same in the client and in the card's filter
  assert.equal(e.states[tracker].attributes?.essid, 'wlan1');
  assert.equal((e.cards[0] as any).clients.value, 'wlan1');
});

test('export: a device card that names its device keeps it – neutral id, with its entities', () => {
  const e = run({ type: 'custom:not-another-device-card', device: 'thermo', name: 'Heizung Konrad' });
  const cfg = e.cards[0] as any;
  assert.match(cfg.device, /^dev\d+$/);
  assert.equal(e.devices[cfg.device].model, 'eTRV0100');
  assert.ok(Object.values(e.entities).some((x: any) => x.device_id === cfg.device), 'its entities come along');
  assert.ok(!JSON.stringify(e).includes('Konrad'));
});
