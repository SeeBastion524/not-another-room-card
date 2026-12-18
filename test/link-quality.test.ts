import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flakyLevel, linkStat } from '../src/core/link-quality.js';
import { deviceHealth } from '../src/core/health.js';

const H = 3600;
const M = 60;
const now = 100 * H * 1000;
const t0 = now / 1000 - 24 * H;

test('flaky: only short outages count, never while disconnected now', () => {
  assert.equal(flakyLevel(undefined), 'ok');
  assert.equal(flakyLevel({ up: false, outages: 20, downMs: 0 }), 'ok');
  assert.equal(flakyLevel({ up: true, outages: 1, downMs: 60_000 }), 'ok');
  assert.equal(flakyLevel({ up: true, outages: 4, downMs: 4 * 60_000 }), 'warn');
  assert.equal(flakyLevel({ up: true, outages: 2, downMs: 20 * 60_000 }), 'warn');
  assert.equal(flakyLevel({ up: true, outages: 11, downMs: 11 * 60_000 }), 'crit');
});

test('flaky (#209): one outage is no loose contact – the share counts from two', () => {
  // the DWD case: one 15-minute outage (> 1 % of the day) used to be "unstable"
  assert.equal(flakyLevel({ up: true, outages: 1, downMs: 15 * 60_000 }), 'ok');
  assert.equal(flakyLevel({ up: true, outages: 1, downMs: 29 * 60_000 }), 'ok');
  assert.equal(flakyLevel({ up: true, outages: 2, downMs: 15 * 60_000 }), 'warn');
  assert.equal(flakyLevel({ up: true, outages: 2, downMs: 75 * 60_000 }), 'crit', '2 outages, > 5 % of the day');
  assert.equal(flakyLevel({ up: true, outages: 4, downMs: 4 * 60_000 }), 'warn', 'count rule unchanged');
});

test('flaky: link entity – short drops counted, a long off period (NAS powered down) is not', () => {
  const short = linkStat(
    [
      { s: 'home', lu: t0 },
      { s: 'not_home', lu: t0 + H },
      { s: 'home', lu: t0 + H + 2 * M },
      { s: 'not_home', lu: t0 + 2 * H },
      { s: 'home', lu: t0 + 2 * H + 3 * M },
    ],
    false,
    now,
  );
  assert.deepEqual(short, { up: true, outages: 2, downMs: 5 * M * 1000 });
  const off = linkStat([{ s: 'home', lu: t0 }, { s: 'not_home', lu: t0 + H }], false, now);
  assert.equal(off.up, false);
  assert.equal(flakyLevel(off), 'ok');
  const longOff = linkStat([{ s: 'not_home', lu: t0 - H }, { s: 'home', lu: t0 + 20 * H }], false, now);
  assert.deepEqual(longOff, { up: true, outages: 0, downMs: 0 });
  const reach = linkStat([{ s: '21.5', lu: t0 }, { s: 'unavailable', lu: t0 + H }, { s: '21.6', lu: t0 + H + 60 }], true, now);
  assert.deepEqual(reach, { up: true, outages: 1, downMs: 60_000 });
});

test('health: flaky reason only for devices that are online and not paused', () => {
  const states: any = {
    'sensor.a': { entity_id: 'sensor.a', state: '1', attributes: {}, last_updated: new Date(now).toISOString() },
    'sensor.b': { entity_id: 'sensor.b', state: 'unavailable', attributes: {}, last_updated: new Date(now).toISOString() },
  };
  const entities = { 'sensor.a': { entity_id: 'sensor.a', device_id: 'A' }, 'sensor.b': { entity_id: 'sensor.b', device_id: 'B' } };
  const devices = { A: { id: 'A', name: 'A' }, B: { id: 'B', name: 'B' } };
  const flaky = () => ({ entity: 'x', outages: 5, downMs: 300_000, level: 'warn' });
  const h = deviceHealth(['sensor.a', 'sensor.b'], states, entities, devices, new Map(), <any>{ flaky, now, staleHours: 0 });
  assert.equal(h.find((d) => d.device?.id === 'A').level, 'warn');
  assert.ok(!h.find((d) => d.device?.id === 'B').reasons.some((r) => r.code === 'device.flaky'));
});

test('health: entities of a switched-off link are dormant, not offline', () => {
  const states: any = {
    'switch.gast_aktiviert': { entity_id: 'switch.gast_aktiviert', state: 'off', attributes: {}, last_updated: new Date(now).toISOString() },
    'sensor.gast_clients': { entity_id: 'sensor.gast_clients', state: 'unavailable', attributes: {}, last_updated: new Date(now).toISOString() },
  };
  const entities = {
    'switch.gast_aktiviert': { entity_id: 'switch.gast_aktiviert', device_id: 'G' },
    'sensor.gast_clients': { entity_id: 'sensor.gast_clients', device_id: 'G' },
  };
  const devices = { G: { id: 'G', name: 'Gast' } };
  const ids = ['switch.gast_aktiviert', 'sensor.gast_clients'];
  const off = deviceHealth(ids, states, entities, devices, new Map(), { now, staleHours: 0, dormant: new Set(['sensor.gast_clients']) });
  assert.equal(off[0].level, 'ok');
  assert.ok(off[0].reasons.some((r) => r.code === 'device.dormant' && r.severity === 'paused'));
  const on = deviceHealth(ids, states, entities, devices, new Map(), { now, staleHours: 0 });
  assert.equal(on[0].level, 'crit');
});
