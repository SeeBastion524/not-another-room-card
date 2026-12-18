import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deviceHealth, healthIndex, healthWatchIds, worst } from '../src/core/health.js';
import { normalizeRoomCardConfig } from '../src/core/config/normalize.js';

const st = (state, attributes = {}) => ({ entity_id: '', state, attributes, last_changed: '', last_updated: '' });
const states = {
  'climate.wz': st('auto'),
  'sensor.wz1': st('40', { unit_of_measurement: '%' }),
  'sensor.wz2': st('unavailable'),
  'binary_sensor.wth_battery': st('on', { device_class: 'battery' }),
  'sensor.zb_battery': st('8', { device_class: 'battery', unit_of_measurement: '%' }),
  'sensor.solarbank_soc': st('5', { device_class: 'battery', unit_of_measurement: '%' }),
  'sensor.zb_temp': st('21'),
  'sensor.template': st('3'),
};
const entities: any = {
  'climate.wz': { entity_id: 'climate.wz', device_id: 'wth' },
  'binary_sensor.wth_battery': { entity_id: 'binary_sensor.wth_battery', device_id: 'wth', entity_category: 'diagnostic' },
  'sensor.wz1': { entity_id: 'sensor.wz1', device_id: 'fal' },
  'sensor.wz2': { entity_id: 'sensor.wz2', device_id: 'fal' },
  'sensor.zb_temp': { entity_id: 'sensor.zb_temp', device_id: 'zb' },
  'sensor.zb_battery': { entity_id: 'sensor.zb_battery', device_id: 'zb', entity_category: 'diagnostic' },
  'sensor.solarbank_soc': { entity_id: 'sensor.solarbank_soc', device_id: 'sb' },
};
const devices = { wth: { id: 'wth', name: 'Wandthermostat' }, fal: { id: 'fal', name: 'FBH' }, zb: { id: 'zb', name: 'Zigbee' }, sb: { id: 'sb', name: 'Solarbank' } };

test('battery index: binary battery always, battery sensor only as diagnostic (storage SoC excluded)', () => {
  const idx = healthIndex(entities, states).batteries;
  assert.deepEqual(idx.get('wth'), ['binary_sensor.wth_battery']);
  assert.deepEqual(idx.get('zb'), ['sensor.zb_battery']);
  assert.equal(idx.get('sb'), undefined);
});

test('device health: unavailable → crit, low battery → warn/crit, problems first, no-device entities kept', () => {
  const idx = healthIndex(entities, states).batteries;
  const h = deviceHealth(['sensor.template', 'climate.wz', 'sensor.wz1', 'sensor.wz2', 'sensor.zb_temp', 'sensor.gone'], states, entities, devices, idx);
  const by = Object.fromEntries(h.map((d) => [d.device?.id ?? d.entities[0], d]));
  assert.equal(by.fal.level, 'crit');
  assert.deepEqual(by.fal.reasons, [{ code: 'device.unavailable', severity: 'crit', entity: 'sensor.wz2', device: 'fal' }]);
  assert.equal(by.wth.level, 'warn');
  assert.equal(by.zb.level, 'crit');
  assert.equal(by.zb.battery.value, 8);
  assert.equal(by['sensor.template'].level, 'ok');
  assert.equal(by['sensor.gone'].reasons[0].code, 'device.missing');
  assert.equal(by['sensor.gone'].reasons[0].device, undefined, 'no device: no device id');
  // crit first in card order, then warn, then ok
  assert.deepEqual(h.map((d) => d.device?.id ?? d.entities[0]), ['fal', 'zb', 'sensor.gone', 'wth', 'sensor.template']);
  assert.equal(worst(h.map((d) => d.level)), 'crit');
  assert.equal(worst([]), 'ok');
});

test('health watch ids: batteries of the card devices only', () => {
  const idx = healthIndex(entities, states).batteries;
  assert.deepEqual(healthWatchIds(['climate.wz', 'sensor.wz1', 'sensor.template'], entities, idx), ['binary_sensor.wth_battery']);
});

test('problem sensors and updates of the card devices (hidden ones ignored)', async () => {
  const { healthIndex, deviceHealth, healthWatchIds } = await import('../src/core/health.js');
  const st = (state, attributes = {}) => ({ entity_id: '', state, attributes, last_changed: '', last_updated: '' });
  const states = {
    'climate.fridge': st('cool'),
    'binary_sensor.fridge_problem': st('on', { device_class: 'problem' }),
    'binary_sensor.fridge_door': st('on', { device_class: 'door' }),
    'update.fridge_firmware': st('on', { latest_version: '2.1' }),
    'sensor.vac': st('docked'),
    'binary_sensor.vac_maintenance': st('on', { device_class: 'problem' }),
    'sensor.kitchen': st('21'),
    'binary_sensor.kitchen_water': st('on', { device_class: 'moisture' }),
    'binary_sensor.kitchen_smoke': st('unavailable', { device_class: 'smoke' }),
  };
  const entities: any = {
    'climate.fridge': { entity_id: 'climate.fridge', device_id: 'f' },
    'binary_sensor.fridge_problem': { entity_id: 'binary_sensor.fridge_problem', device_id: 'f' },
    'binary_sensor.fridge_door': { entity_id: 'binary_sensor.fridge_door', device_id: 'f' },
    'update.fridge_firmware': { entity_id: 'update.fridge_firmware', device_id: 'f', entity_category: 'config' },
    'sensor.vac': { entity_id: 'sensor.vac', device_id: 'v' },
    'binary_sensor.vac_maintenance': { entity_id: 'binary_sensor.vac_maintenance', device_id: 'v', hidden: true },
    'sensor.kitchen': { entity_id: 'sensor.kitchen', device_id: 'k' },
    'binary_sensor.kitchen_water': { entity_id: 'binary_sensor.kitchen_water', device_id: 'k' },
    'binary_sensor.kitchen_smoke': { entity_id: 'binary_sensor.kitchen_smoke', device_id: 'k' },
  };
  const devices = { f: { id: 'f', name: 'Kühlschrank' }, v: { id: 'v', name: 'Sauger' }, k: { id: 'k', name: 'Küche' } };
  const idx = healthIndex(entities, states);
  const h = deviceHealth(['climate.fridge', 'sensor.vac', 'sensor.kitchen'], states, entities, devices, idx);
  const by = Object.fromEntries(h.map((d) => [d.device.id, d]));
  assert.equal(by.f.level, 'warn');
  assert.deepEqual(by.f.reasons.map((r) => r.code).sort(), ['device.problem', 'device.update']);
  assert.equal(by.f.reasons.find((r) => r.code === 'device.update').values.version, '2.1');
  assert.equal(by.v.level, 'ok', 'hidden problem sensor is ignored');
  assert.equal(by.k.level, 'crit', 'water leak is critical, unavailable smoke sensor is not');
  const watch = healthWatchIds(['climate.fridge'], entities, idx);
  assert.ok(watch.includes('binary_sensor.fridge_problem') && watch.includes('update.fridge_firmware'));
});

test('stale: device silent longer than the limit → warn; offline / paused / no device → no stale', async () => {
  const { deviceHealth } = await import('../src/core/health.js');
  const now = Date.parse('2026-12-03T12:00:00Z');
  const st = (state, at) => ({ entity_id: '', state, attributes: { device_class: 'temperature' }, last_changed: at, last_updated: at, last_reported: at });
  const states = {
    'sensor.old': st('1', '2026-12-01T12:00:00Z'),
    'sensor.fresh': st('1', '2026-12-03T11:55:00Z'),
    'sensor.gone': st('unavailable', '2026-11-01T00:00:00Z'),
    'sensor.free': st('1', '2026-11-01T00:00:00Z'),
  };
  const entities = {
    'sensor.old': { entity_id: 'sensor.old', device_id: 'o' },
    'sensor.fresh': { entity_id: 'sensor.fresh', device_id: 'f' },
    'sensor.gone': { entity_id: 'sensor.gone', device_id: 'g' },
  };
  const devices = { o: { id: 'o' }, f: { id: 'f' }, g: { id: 'g' } };
  const h = deviceHealth(['sensor.old', 'sensor.fresh', 'sensor.gone', 'sensor.free'], states, entities, devices, new Map(), { now });
  const by = Object.fromEntries(h.map((d) => [d.device?.id ?? d.entities[0], d]));
  assert.equal(by.o.level, 'warn');
  assert.equal(by.o.reasons[0].code, 'device.stale');
  assert.equal(by.f.level, 'ok');
  assert.ok(!by.g.reasons.some((r) => r.code === 'device.stale'));
  assert.equal(by['sensor.free'].level, 'ok', 'no device (template/helper): never stale');
  const off = deviceHealth(['sensor.old'], states, entities, devices, new Map(), { now, staleHours: 0 });
  assert.equal(off[0].level, 'ok');
  const long = deviceHealth(['sensor.old'], states, entities, devices, new Map(), { now, staleHours: 72 });
  assert.equal(long[0].level, 'ok');
});

test('stale: newest report of any device entity counts; learned limit / pending respected', async () => {
  const { deviceHealth, healthIndex } = await import('../src/core/health.js');
  const now = Date.parse('2026-12-03T12:00:00Z');
  const st = (state, at, dc?) => ({ entity_id: '', state, attributes: dc ? { device_class: dc } : {}, last_changed: at, last_updated: at, last_reported: at });
  const states = {
    'binary_sensor.door': st('off', '2026-11-30T12:00:00Z'),
    'sensor.door_battery': st('90', '2026-11-30T12:00:00Z', 'battery'),
    'sensor.door_rssi': st('-60', '2026-12-03T11:00:00Z', 'signal_strength'),
  };
  const entities = {
    'binary_sensor.door': { entity_id: 'binary_sensor.door', device_id: 'd' },
    'sensor.door_battery': { entity_id: 'sensor.door_battery', device_id: 'd', entity_category: 'diagnostic' },
    'sensor.door_rssi': { entity_id: 'sensor.door_rssi', device_id: 'd', entity_category: 'diagnostic' },
  };
  const devices = { d: { id: 'd' } };
  const idx = healthIndex(<any>entities, states);
  assert.equal(deviceHealth(['binary_sensor.door'], states, <any>entities, devices, idx, { now })[0].level, 'ok', 'signal sensor reported recently');
  const only = { 'binary_sensor.door': states['binary_sensor.door'], 'sensor.door_battery': states['sensor.door_battery'] };
  const ent2: any = { 'binary_sensor.door': entities['binary_sensor.door'], 'sensor.door_battery': entities['sensor.door_battery'] };
  const idx2 = healthIndex(ent2, only);
  assert.equal(deviceHealth(['binary_sensor.door'], only, ent2, devices, idx2, { now })[0].level, 'warn');
  assert.equal(deviceHealth(['binary_sensor.door'], only, ent2, devices, idx2, { now, limitFor: () => 'pending' })[0].level, 'ok');
  assert.equal(deviceHealth(['binary_sensor.door'], only, ent2, devices, idx2, { now, limitFor: () => 5 * 24 * 3600_000 })[0].level, 'ok');
});

test('stale: actuators without a periodic sensor are never "silent" – only their connection counts', async () => {
  const { deviceHealth, healthIndex } = await import('../src/core/health.js');
  const now = Date.parse('2026-12-05T12:00:00Z');
  const old = '2026-11-28T12:00:00Z';
  const st = (state, attributes = {}) => ({ entity_id: '', state, attributes, last_changed: old, last_updated: old, last_reported: old });
  const states = {
    'cover.curtain': st('closed'),
    'switch.pump': st('off'),
    'sensor.pump_power': st('0', { device_class: 'power', state_class: 'measurement' }),
    'sensor.thermo': st('20', { device_class: 'temperature' }),
  };
  const entities = {
    'cover.curtain': { entity_id: 'cover.curtain', device_id: 'c' },
    'switch.pump': { entity_id: 'switch.pump', device_id: 'p' },
    'sensor.pump_power': { entity_id: 'sensor.pump_power', device_id: 'p' },
    'sensor.thermo': { entity_id: 'sensor.thermo', device_id: 't' },
  };
  const devices = { c: { id: 'c' }, p: { id: 'p' }, t: { id: 't' } };
  const h = deviceHealth(['cover.curtain', 'switch.pump', 'sensor.thermo'], states, entities, devices, healthIndex(entities, states), { now });
  const by = Object.fromEntries(h.map((d) => [d.device.id, d.level]));
  assert.deepEqual(by, { c: 'ok', p: 'ok', t: 'warn' });
  const off = { ...states, 'cover.curtain': st('unavailable') };
  assert.equal(deviceHealth(['cover.curtain'], off, entities, devices, healthIndex(entities, off), { now })[0].level, 'crit', 'offline still counts');
});

test('connectivity sensors: OFF is a problem (warn), ON is fine', async () => {
  const { deviceHealth, healthIndex } = await import('../src/core/health.js');
  const st = (state, dc) => ({ entity_id: '', state, attributes: { device_class: dc }, last_changed: '', last_updated: '', last_reported: '' });
  const entities = {
    'sensor.sb_soc': { entity_id: 'sensor.sb_soc', device_id: 'sb' },
    'binary_sensor.sb_wifi': { entity_id: 'binary_sensor.sb_wifi', device_id: 'sb' },
  };
  const devices = { sb: { id: 'sb' } };
  const run = (wifi) => {
    const states = { 'sensor.sb_soc': st('68', 'battery'), 'binary_sensor.sb_wifi': st(wifi, 'connectivity') };
    return deviceHealth(['sensor.sb_soc'], states, entities, devices, healthIndex(entities, states), { staleHours: 0 })[0];
  };
  assert.equal(run('on').level, 'ok');
  const off = run('off');
  assert.equal(off.level, 'warn');
  assert.equal(off.reasons[0].code, 'device.problem');
  assert.equal(off.reasons[0].values.device_class, 'connectivity');
  assert.equal(run('unavailable').level, 'ok');
});

test('Battery Notes (#163): one battery per device, its threshold decides amber, red below 10 % stays, notes as info', async () => {
  const { healthIndex, deviceHealth, healthWatchIds } = await import('../src/core/health.js');
  const st = (state, attributes = {}) => ({ entity_id: '', state, attributes, last_changed: '', last_updated: '' });
  const bn = { battery_type_and_quantity: 'CR2032', battery_last_replaced: '2025-11-02T10:00:00+00:00' };
  const mk = (pct: string, low: string) => ({
    states: {
      'sensor.t': st('21', { device_class: 'temperature' }),
      'sensor.t_battery': st(pct, { device_class: 'battery', unit_of_measurement: '%' }),
      'sensor.t_battery_plus': st(pct, { device_class: 'battery', unit_of_measurement: '%', ...bn }),
      'binary_sensor.t_battery_plus_low': st(low, { device_class: 'battery', ...bn }),
    },
    entities: {
      'sensor.t': { entity_id: 'sensor.t', device_id: 'd' },
      'sensor.t_battery': { entity_id: 'sensor.t_battery', device_id: 'd', entity_category: 'diagnostic' },
      'sensor.t_battery_plus': { entity_id: 'sensor.t_battery_plus', device_id: 'd', entity_category: 'diagnostic', platform: 'battery_notes' },
      'binary_sensor.t_battery_plus_low': { entity_id: 'binary_sensor.t_battery_plus_low', device_id: 'd', entity_category: 'diagnostic', platform: 'battery_notes' },
    } as any,
  });
  const devices = { d: { id: 'd', name: 'Sensor' } };
  const run = (pct: string, low: string) => {
    const { states, entities } = mk(pct, low);
    return deviceHealth(['sensor.t'], states, entities, devices, healthIndex(entities, states))[0];
  };
  // 18 %: Battery Notes says low → amber, one reason only (not three)
  const a = run('18', 'on');
  assert.equal(a.level, 'warn');
  assert.deepEqual(a.reasons.map((r) => r.code), ['device.battery_low']);
  assert.equal(a.battery?.type, 'CR2032');
  assert.equal(a.battery?.replaced, '2025-11-02T10:00:00+00:00');
  // 22 %: our 25 % would be amber, Battery Notes (threshold 20 %) says fine → quiet
  assert.equal(run('22', 'off').level, 'ok');
  // 8 %: red stays ours, even if Battery Notes has a lower threshold
  assert.equal(run('8', 'off').level, 'crit');
  // the low sensor is watched, so the card updates when it switches
  const { states, entities } = mk('18', 'on');
  assert.ok(healthWatchIds(['sensor.t'], entities, healthIndex(entities, states)).includes('binary_sensor.t_battery_plus_low'));
});

test('Battery Notes without own battery entity: its verdict alone', async () => {
  const { healthIndex, deviceHealth } = await import('../src/core/health.js');
  const st = (state, attributes = {}) => ({ entity_id: '', state, attributes, last_changed: '', last_updated: '' });
  const states = {
    'switch.x': st('on'),
    'binary_sensor.x_battery_plus_low': st('on', { device_class: 'battery', battery_type: 'AA' }),
  };
  const entities: any = {
    'switch.x': { entity_id: 'switch.x', device_id: 'd' },
    'binary_sensor.x_battery_plus_low': { entity_id: 'binary_sensor.x_battery_plus_low', device_id: 'd', platform: 'battery_notes' },
  };
  const h = deviceHealth(['switch.x'], states, entities, { d: { id: 'd', name: 'X' } }, healthIndex(entities, states))[0];
  assert.equal(h.level, 'warn');
  assert.equal(h.battery?.type, 'AA');
});

test('one device, one cause (#177): offline swallows its own "disconnected" sensor; one reason per offline code', async () => {
  const { deviceHealth, healthIndex } = await import('../src/core/health.js');
  const st = (state, dc?) => ({ entity_id: '', state, attributes: dc ? { device_class: dc } : {}, last_changed: '', last_updated: '', last_reported: '' });
  const entities: any = {
    'light.esp': { entity_id: 'light.esp', device_id: 'esp' },
    'sensor.esp_temp': { entity_id: 'sensor.esp_temp', device_id: 'esp' },
    'binary_sensor.esp_status': { entity_id: 'binary_sensor.esp_status', device_id: 'esp', entity_category: 'diagnostic' },
  };
  const devices: any = { esp: { id: 'esp', name: 'ESP' } };
  const run = (light: string, temp: string, status: string, paused: string[] = []) => {
    const states = { 'light.esp': st(light), 'sensor.esp_temp': st(temp, 'temperature'), 'binary_sensor.esp_status': st(status, 'connectivity') };
    return deviceHealth(['light.esp', 'sensor.esp_temp'], states, entities, devices, healthIndex(entities, states), { staleHours: 0, paused: new Set(paused) })[0];
  };
  // ESPHome: offline + status "disconnected" = one fact
  const off = run('unavailable', 'unavailable', 'off');
  assert.equal(off.level, 'crit');
  assert.deepEqual(off.reasons, [{ code: 'device.unavailable', severity: 'crit', entity: 'light.esp', device: 'esp', values: { entities: 'light.esp,sensor.esp_temp', link: 'binary_sensor.esp_status' } }]);
  // paused (expected offline): the "disconnected" sensor no longer turns it amber
  const paused = run('unavailable', 'unavailable', 'off', ['light.esp', 'sensor.esp_temp']);
  assert.equal(paused.level, 'ok');
  assert.deepEqual(paused.reasons.map((r) => r.code), ['device.paused']);
  // online, but its connection sensor says disconnected (cloud link …): a message of its own, it stays
  const online = run('on', '21', 'off');
  assert.equal(online.level, 'warn');
  assert.deepEqual(online.reasons.map((r) => r.code), ['device.problem']);
  // one entity offline: no entity list
  assert.equal(run('unavailable', '21', 'on').reasons[0].values, undefined);
});

test('gateway as the cause (#177): a device behind an offline bridge says so', async () => {
  const { deviceHealth, healthIndex, gatewayOffline } = await import('../src/core/health.js');
  const { reasonText } = await import('../src/core/reason.js');
  const { localize } = await import('../src/i18n/index.js');
  const st = (state, dc?) => ({ entity_id: '', state, attributes: dc ? { device_class: dc } : {}, last_changed: '', last_updated: '', last_reported: '' });
  const entities: any = {
    'binary_sensor.bridge_connection': { entity_id: 'binary_sensor.bridge_connection', device_id: 'bridge', entity_category: 'diagnostic' },
    'select.bridge_log_level': { entity_id: 'select.bridge_log_level', device_id: 'bridge' },
    'update.bridge_firmware': { entity_id: 'update.bridge_firmware', device_id: 'bridge' },
    'sensor.hue_bridge_x': { entity_id: 'sensor.hue_bridge_x', device_id: 'hue' },
    'light.lamp': { entity_id: 'light.lamp', device_id: 'lamp' },
    'sensor.missing_one': { entity_id: 'sensor.missing_one', device_id: 'lamp2' },
  };
  const devices: any = {
    bridge: { id: 'bridge', name: 'Zigbee2MQTT Bridge' },
    lamp: { id: 'lamp', name: 'Lampe', via_device_id: 'bridge' },
    lamp2: { id: 'lamp2', name: 'Lampe 2', via_device_id: 'bridge' },
  };
  const run = (conn: string, log: string, lamp = 'unavailable') => {
    const states: any = { 'binary_sensor.bridge_connection': st(conn, 'connectivity'), 'select.bridge_log_level': st(log), 'update.bridge_firmware': st('off'), 'light.lamp': st(lamp) };
    const idx = healthIndex(entities, states);
    return { idx, states, h: deviceHealth(['light.lamp', 'sensor.missing_one'], states, entities, devices, idx, { staleHours: 0 }) };
  };
  const byDev = (h) => Object.fromEntries(h.map((d) => [d.device?.id ?? d.entities[0], d]));
  // bridge says "disconnected"
  let { h, idx, states } = run('off', 'info');
  let lamp = byDev(h).lamp.reasons[0];
  assert.deepEqual(lamp.values, { gateway: 'Zigbee2MQTT Bridge', gateway_id: 'bridge' });
  assert.equal(reasonText(lamp, { t: (k, p) => localize('de', k, p), num: String, name: String, ago: String }), 'nicht erreichbar – Gateway Zigbee2MQTT Bridge offline');
  assert.equal(byDev(h).lamp.level, 'crit', 'still unreachable – the colour stays');
  // a missing entity is a configuration matter, never the gateway's fault
  assert.deepEqual([byDev(h).lamp2.reasons[0].code, byDev(h).lamp2.reasons[0].values], ['device.missing', undefined]);
  // nothing of the bridge reports (its update entity lives in HA and does not count)
  ({ h } = run('unavailable', 'unavailable'));
  assert.equal(byDev(h).lamp.reasons[0].values?.gateway, 'Zigbee2MQTT Bridge');
  // bridge fine: the lamp itself is the problem
  ({ h, idx, states } = run('on', 'info'));
  assert.equal(byDev(h).lamp.reasons[0].values, undefined);
  assert.equal(gatewayOffline('bridge', states, idx), false);
  assert.equal(gatewayOffline('nobody', states, idx), false, 'unknown gateway is never blamed');
});

test('watch list: the gateway connection sensor of the card devices (#177)', async () => {
  const { healthWatchIds, healthIndex } = await import('../src/core/health.js');
  const entities: any = {
    'binary_sensor.bridge_connection': { entity_id: 'binary_sensor.bridge_connection', device_id: 'bridge' },
    'light.lamp': { entity_id: 'light.lamp', device_id: 'lamp' },
  };
  const states = { 'binary_sensor.bridge_connection': { entity_id: '', state: 'on', attributes: { device_class: 'connectivity' }, last_changed: '', last_updated: '' } };
  const devices = { lamp: { id: 'lamp', via_device_id: 'bridge' }, bridge: { id: 'bridge' } };
  assert.deepEqual(healthWatchIds(['light.lamp'], entities, healthIndex(entities, states as any), devices as any), ['binary_sensor.bridge_connection']);
  assert.deepEqual(healthWatchIds(['light.lamp'], entities, healthIndex(entities, states as any)), [], 'without devices: as before');
});

test('router tracker away = disconnected (#207): crit, also while the cloud entities stay available', () => {
  const ent: any = {
    'sensor.cloud_power': { entity_id: 'sensor.cloud_power', device_id: 'meter' },
    'device_tracker.meter': { entity_id: 'device_tracker.meter', device_id: 'meter' },
    'device_tracker.phone': { entity_id: 'device_tracker.phone', device_id: 'phone' },
    'sensor.phone_battery': { entity_id: 'sensor.phone_battery', device_id: 'phone' },
  };
  const at = '2026-12-16T21:05:00Z';
  const mk = (tracker: string, extra: any = {}) => ({
    'sensor.cloud_power': { ...st('120', { device_class: 'power' }), ...extra.power },
    'device_tracker.meter': { ...st(tracker, { source_type: 'router' }), last_changed: at },
    'device_tracker.phone': st('not_home', { source_type: 'gps' }),
    'sensor.phone_battery': st('80'),
  });
  const linkOf = (dev: string) => (dev === 'meter' ? 'device_tracker.meter' : dev === 'phone' ? 'device_tracker.phone' : undefined);
  const run = (tracker: string, opts: any = {}, extra: any = {}) => {
    const s: any = mk(tracker, extra);
    return deviceHealth(['sensor.cloud_power', 'sensor.phone_battery'], s, ent, { meter: { id: 'meter' }, phone: { id: 'phone' } } as any, healthIndex(ent, s), { staleHours: 0, linkOf, ...opts });
  };
  const by = (h: any[]) => Object.fromEntries(h.map((d) => [d.device?.id, d]));
  let h = by(run('not_home'));
  assert.equal(h.meter.level, 'crit');
  assert.deepEqual(h.meter.reasons, [{ code: 'device.disconnected', severity: 'crit', entity: 'device_tracker.meter', since: Date.parse(at), device: 'meter' }]);
  // only the router knows – a GPS / app tracker away is no network fault
  assert.equal(h.phone.level, 'ok');
  // connected: fine
  assert.equal(by(run('home')).meter.level, 'ok');
  // paused (label "expected offline" on the device or the tracker): grey, no error
  h = by(run('not_home', { paused: new Set(['sensor.cloud_power']) }));
  assert.deepEqual(h.meter.reasons.map((r: any) => `${r.code}:${r.severity}`), ['device.paused:paused']);
  assert.equal(h.meter.level, 'ok');
  // its network switched off on purpose: nothing
  assert.equal(by(run('not_home', { dormant: new Set(['device_tracker.meter']) })).meter.reasons.length, 0);
  // unavailable already says it: no second offline reason
  h = by(run('not_home', {}, { power: { state: 'unavailable' } }));
  assert.deepEqual(h.meter.reasons.map((r: any) => r.code), ['device.unavailable']);
  // no "unstable" while disconnected
  h = by(run('not_home', { flaky: () => ({ entity: 'device_tracker.meter', outages: 5, downMs: 600_000, level: 'warn' }) }));
  assert.deepEqual(h.meter.reasons.map((r: any) => r.code), ['device.disconnected']);
  // without the link lookup: as before
  assert.equal(by(run('not_home', { linkOf: undefined })).meter.level, 'ok');
});

test('services never colour (#209): down → info "since", no "unstable", rest at most info; missing stays', () => {
  const ent: any = {
    'sensor.warnstufe': { entity_id: 'sensor.warnstufe', device_id: 'dwd' },
    'binary_sensor.dwd_problem': { entity_id: 'binary_sensor.dwd_problem', device_id: 'dwd' },
    'sensor.lamp': { entity_id: 'sensor.lamp', device_id: 'lamp' },
  };
  const at = '2026-12-16T22:10:00Z';
  const s: any = {
    'sensor.warnstufe': { ...st('unavailable'), last_changed: at },
    'binary_sensor.dwd_problem': st('on', { device_class: 'problem' }),
    'sensor.lamp': st('unavailable'),
  };
  const devs: any = { dwd: { id: 'dwd', name: 'Warnregion', manufacturer: 'DWD', entry_type: 'service' }, lamp: { id: 'lamp', name: 'Lampe' } };
  const flaky = () => ({ entity: 'sensor.warnstufe', outages: 5, downMs: 600_000, level: 'warn' as const });
  const run = (states: any) => Object.fromEntries(deviceHealth(['sensor.warnstufe', 'sensor.lamp', 'sensor.gone'], states, ent, devs, healthIndex(ent, states), { staleHours: 0, flaky }).map((d) => [d.device?.id ?? d.entities[0], d]));
  let h = run(s);
  assert.equal(h.dwd.level, 'ok', 'a service never colours');
  assert.equal(h.dwd.service, true);
  assert.equal(h.dwd.quiet, true, 'grey dot');
  assert.deepEqual(h.dwd.reasons.map((r: any) => `${r.code}:${r.severity}`), ['device.service_down:info', 'device.problem:info']);
  assert.equal(h.dwd.reasons[0].since, Date.parse(at));
  // a real device next to it: as before
  assert.equal(h.lamp.level, 'crit');
  assert.equal(h['sensor.gone'].reasons[0].code, 'device.missing');
  // back online with outages: no "unstable" for a service
  h = run({ ...s, 'sensor.warnstufe': st('2'), 'binary_sensor.dwd_problem': st('off', { device_class: 'problem' }) });
  assert.deepEqual(h.dwd.reasons, []);
  assert.equal(h.dwd.quiet, undefined);
});
