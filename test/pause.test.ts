import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPaused, pausedEntities, pauseTarget, setPaused } from '../src/core/pause.js';
import { deviceHealth } from '../src/core/health.js';

const entities = {
  'sensor.pump_power': { entity_id: 'sensor.pump_power', device_id: 'pump' },
  'switch.pump': { entity_id: 'switch.pump', device_id: 'pump' },
  'sensor.template': { entity_id: 'sensor.template', labels: ['erwartet_offline'] },
  'sensor.other': { entity_id: 'sensor.other', device_id: 'other' },
};
const devices = { pump: { id: 'pump', name: 'Pumpe', labels: ['garten', 'erwartet_offline'] }, other: { id: 'other', labels: ['garten'] } };

test('paused via device label or entity label', () => {
  assert.equal(isPaused('sensor.pump_power', entities, devices), true);
  assert.equal(isPaused('sensor.template', entities, devices), true);
  assert.equal(isPaused('sensor.other', entities, devices), false);
  assert.deepEqual([...pausedEntities(Object.keys(entities), entities, devices)].sort(), ['sensor.pump_power', 'sensor.template', 'switch.pump']);
  assert.deepEqual(pauseTarget('switch.pump', entities), { deviceId: 'pump' });
  assert.deepEqual(pauseTarget('sensor.template', entities), { entityId: 'sensor.template' });
});

test('setPaused keeps other labels, creates our label once', async () => {
  const calls = [];
  const hass: any = {
    devices: { other: { id: 'other', labels: ['garten'] } },
    entities: {},
    callWS: async (msg) => {
      calls.push(msg);
      if (msg.type === 'config/label_registry/list') return [{ label_id: 'garten', name: 'Garten' }];
      if (msg.type === 'config/label_registry/create') return { label_id: 'erwartet_offline', name: msg.name };
      return {};
    },
  };
  await setPaused(hass, { deviceId: 'other' }, true, 'Erwartet offline');
  const upd = calls.find((c) => c.type === 'config/device_registry/update');
  assert.deepEqual(upd.labels, ['garten', 'erwartet_offline']);
  hass.devices.other.labels = ['garten', 'erwartet_offline'];
  calls.length = 0;
  await setPaused(hass, { deviceId: 'other' }, false, 'Erwartet offline');
  assert.deepEqual(calls.map((c) => c.type), ['config/device_registry/update']);
  assert.deepEqual(calls[0].labels, ['garten']);
});

test('health: paused + offline is not a problem', () => {
  const st = (state) => ({ entity_id: '', state, attributes: {}, last_changed: '', last_updated: '' });
  const states = { 'switch.pump': st('unavailable') };
  const h = deviceHealth(['switch.pump'], states, entities, devices, new Map(), pausedEntities(['switch.pump'], entities, devices));
  assert.equal(h[0].level, 'ok');
  assert.equal(h[0].reasons[0].code, 'device.paused');
});
