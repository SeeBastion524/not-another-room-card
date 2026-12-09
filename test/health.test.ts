import { test } from 'node:test';
import assert from 'node:assert/strict';
import { batteryIndex, deviceHealth, healthWatchIds, worst } from '../src/core/health.js';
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
  const idx = batteryIndex(entities, states);
  assert.deepEqual(idx.get('wth'), ['binary_sensor.wth_battery']);
  assert.deepEqual(idx.get('zb'), ['sensor.zb_battery']);
  assert.equal(idx.get('sb'), undefined);
});

test('device health: unavailable → crit, low battery → warn/crit, problems first, no-device entities kept', () => {
  const idx = batteryIndex(entities, states);
  const h = deviceHealth(['sensor.template', 'climate.wz', 'sensor.wz1', 'sensor.wz2', 'sensor.zb_temp', 'sensor.gone'], states, entities, devices, idx);
  const by = Object.fromEntries(h.map((d) => [d.device?.id ?? d.entities[0], d]));
  assert.equal(by.fal.level, 'crit');
  assert.deepEqual(by.fal.reasons, [{ kind: 'unavailable', entity: 'sensor.wz2' }]);
  assert.equal(by.wth.level, 'warn');
  assert.equal(by.zb.level, 'crit');
  assert.equal(by.zb.battery.value, 8);
  assert.equal(by['sensor.template'].level, 'ok');
  assert.equal(by['sensor.gone'].reasons[0].kind, 'missing');
  // crit first in card order, then warn, then ok
  assert.deepEqual(h.map((d) => d.device?.id ?? d.entities[0]), ['fal', 'zb', 'sensor.gone', 'wth', 'sensor.template']);
  assert.equal(worst(h.map((d) => d.level)), 'crit');
  assert.equal(worst([]), 'ok');
});

test('health watch ids: batteries of the card devices only', () => {
  const idx = batteryIndex(entities, states);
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
  assert.deepEqual(by.f.reasons.map((r) => r.kind).sort(), ['problem', 'update']);
  assert.equal(by.f.reasons.find((r) => r.kind === 'update').version, '2.1');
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
  assert.equal(by.o.reasons[0].kind, 'stale');
  assert.equal(by.f.level, 'ok');
  assert.ok(!by.g.reasons.some((r) => r.kind === 'stale'));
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
  assert.equal(off.reasons[0].kind, 'problem');
  assert.equal(run('unavailable').level, 'ok');
});
