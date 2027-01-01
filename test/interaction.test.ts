import { test } from 'node:test';
import assert from 'node:assert/strict';
import { primaryAction, serviceFor, stepTarget } from '../src/core/actions.js';
import { parseSeries, domain, linePath, stepPath, despike, valueAt, segments } from '../src/core/history.js';
import { groupByDevice, deviceLine, deviceName } from '../src/core/devices.js';

test('primary action per domain (concept §9.2)', () => {
  assert.equal(primaryAction('switch.lichtschalter_tv_wand'), 'toggle');
  assert.equal(primaryAction('cover.vorhang'), 'control');
  assert.equal(primaryAction('climate.wohnzimmer'), 'control');
  assert.equal(primaryAction('sensor.wz1'), 'history');
  assert.equal(primaryAction('binary_sensor.tur'), 'history');
  assert.equal(primaryAction('scene.abend'), 'run');
  assert.equal(primaryAction('vacuum.x40'), 'more-info');
  assert.equal(primaryAction('switch.x', 'more-info'), 'more-info');
});

test('services', () => {
  assert.deepEqual(serviceFor('switch.a', 'toggle'), { domain: 'switch', service: 'toggle' });
  assert.deepEqual(serviceFor('input_boolean.a', 'toggle'), { domain: 'homeassistant', service: 'toggle' });
  assert.deepEqual(serviceFor('script.a', 'run'), { domain: 'script', service: 'turn_on' });
  assert.deepEqual(serviceFor('button.a', 'run'), { domain: 'button', service: 'press' });
});

test('setpoint stepping respects min/max/step (Miele: 2–9 °C, step 1)', () => {
  assert.equal(stepTarget(19, 1, 5, 30, 0.5), 19.5);
  assert.equal(stepTarget(8, 1, 2, 9, 1), 9);
  assert.equal(stepTarget(9, 1, 2, 9, 1), 9);
  assert.equal(stepTarget(-18, -1, -26, -15, 1), -19);
});

test('history parsing: attributes carried forward, binary states', () => {
  const raw = [
    { s: 'heat', a: { current_temperature: 18.0, temperature: 19 }, lu: 100 },
    { s: 'heat', a: { current_temperature: 18.2 }, lu: 200 },
    { s: 'unavailable', lu: 300 },
  ];
  const cur = parseSeries(raw, 'current_temperature');
  assert.deepEqual(cur.slice(0, 2), [{ t: 100000, v: 18 }, { t: 200000, v: 18.2 }]);
  assert.ok(Number.isNaN(cur[2].v), 'unavailable becomes a gap');
  assert.deepEqual(parseSeries(raw, 'temperature').slice(0, 2).map((p) => p.v), [19, 19]);
  assert.deepEqual(parseSeries([{ s: 'on', lu: 1 }, { s: 'off', lu: 2 }, { s: 'unknown', lu: 3 }]).map((p) => p.v).filter((v) => !Number.isNaN(v)), [1, 0]);
  assert.deepEqual(parseSeries([{ s: '24', lu: 1 }]), [{ t: 1000, v: 24 }]);
});

test('chart paths', () => {
  const s = { t0: 0, t1: 100, x0: 0, x1: 100, vMin: 0, vMax: 10, y0: 0, y1: 100 };
  assert.equal(linePath(s, [{ t: 0, v: 0 }, { t: 50, v: 10 }]), 'M0 100 L50 0 L100 0');
  assert.equal(stepPath(s, [{ t: 0, v: 5 }, { t: 50, v: 10 }]), 'M0 50 H50 V0 H100');
  assert.equal(linePath(s, [{ t: 0, v: 0 }, { t: 20, v: NaN }, { t: 50, v: 10 }]), 'M0 100 M50 0 L100 0');
  assert.equal(stepPath(s, [{ t: 0, v: 5 }, { t: 20, v: NaN }, { t: 50, v: 10 }]), 'M0 50 H20 M50 0 H100');
  assert.deepEqual(segments([{ t: 0, v: 20 }, { t: 10, v: NaN }, { t: 20, v: 0 }], 30), [{ from: 0, to: 10, v: 20 }, { from: 20, to: 30, v: 0 }]);
  assert.deepEqual(domain([[{ t: 0, v: 18.2 }, { t: 1, v: 18.4 }]]), { vMin: 17, vMax: 20 });
});

test('entities grouped by device', () => {
  const entities = {
    'sensor.t': { entity_id: 'sensor.t', device_id: 'd1' },
    'sensor.h': { entity_id: 'sensor.h', device_id: 'd1' },
    'sensor.wz1': { entity_id: 'sensor.wz1', device_id: 'd2' },
    'sensor.template': { entity_id: 'sensor.template' },
  };
  const devices = {
    d1: { id: 'd1', name: 'Wandthermostat', manufacturer: 'eQ-3', model: 'HmIP-WTH-2', sw_version: '1.2.3' },
    d2: { id: 'd2', name: 'FBH', name_by_user: 'FBH-Aktor ', manufacturer: 'eQ-3', model: 'HmIP-FALMOT-C12' },
  };
  const g = groupByDevice(['sensor.t', 'sensor.wz1', 'sensor.h', 'sensor.template'], entities, devices);
  assert.equal(g.length, 3);
  assert.deepEqual(g[0].entities, ['sensor.t', 'sensor.h']);
  assert.equal(deviceName(g[1].device), 'FBH-Aktor');
  assert.equal(g[2].device, undefined);
  assert.equal(deviceLine(devices.d1), 'eQ-3 HmIP-WTH-2 · FW 1.2.3');
  assert.equal(deviceLine(devices.d2), 'eQ-3 HmIP-FALMOT-C12');
});

import { cleanName } from '../src/core/names.js';
import { readChannel, isPlausibleTemp } from '../src/core/channel.js';

test('name cleaning removes the device prefix (real names)', () => {
  assert.equal(cleanName('KFN 4795 AD bst Kühlschrank', 'KFN 4795 AD bst'), 'Kühlschrank');
  assert.equal(cleanName('Fußbodenheizungscontroller - 12-fach, motorisch WZ1', 'Fußbodenheizungscontroller - 12-fach, motorisch'), 'WZ1');
  assert.equal(cleanName('Wohnzimmer', 'Wohnzimmer'), 'Wohnzimmer');
  assert.equal(cleanName('Vorhang', undefined), 'Vorhang');
  assert.equal(cleanName('Kühlschranktür', 'Kühlschrank'), 'Kühlschranktür');
  assert.equal(cleanName('Kühlschrank: Tür', 'Kühlschrank'), 'Tür');
  assert.equal(cleanName('Steckdose 2', 'Steckdose'), '2');
});

test('implausible temperature sentinels are dropped (Miele −327.68)', () => {
  assert.ok(!isPlausibleTemp(-327.68));
  assert.ok(isPlausibleTemp(-18));
  const st = (a) => ({ 'climate.f': { entity_id: 'climate.f', state: 'cool', attributes: a, last_changed: '', last_updated: '' } });
  assert.equal(readChannel(st({ current_temperature: -327.68, temperature: -18 }), { climate: 'climate.f' }).unavailable, true);
  assert.deepEqual(
    parseSeries([{ s: 'cool', a: { current_temperature: -18 }, lu: 1 }, { s: 'cool', a: { current_temperature: -327.68 }, lu: 2 }], 'current_temperature', isPlausibleTemp).map((p) => p.v),
    [-18],
  );
});

import { valueTicks } from '../src/core/history.js';

test('value ticks', () => {
  assert.deepEqual(valueTicks(17, 20), [17, 18, 19, 20]);
  assert.deepEqual(valueTicks(20, 21.5), [20, 20.5, 21, 21.5]);
  assert.deepEqual(valueTicks(-20, -15), [-20, -19, -18, -17, -16, -15]);
  assert.deepEqual(valueTicks(0, 100), [0, 20, 40, 60, 80, 100]);
  // power in watts: a handful of lines, not hundreds (overlapping labels)
  assert.deepEqual(valueTicks(0, 870), [0, 200, 400, 600, 800]);
  assert.ok(valueTicks(0, 3000).length <= 7);
});

test('despike removes isolated glitches (Miele 0° drops) but keeps real changes', () => {
  const p = (vs) => vs.map((v, i) => ({ t: i, v }));
  assert.deepEqual(despike(p([8, 8, 0, 8, 8]), 4).map((q) => q.v), [8, 8, 8, 8]);
  assert.deepEqual(despike(p([-18, 0, -18]), 4).map((q) => q.v), [-18, -18]);
  assert.deepEqual(despike(p([8, 8, 2, 2, 2]), 4).map((q) => q.v), [8, 8, 2, 2, 2]);
  assert.deepEqual(despike(p([20, 20.5, 21, 20.8]), 4).map((q) => q.v), [20, 20.5, 21, 20.8]);
});

test('valueAt', () => {
  const pts = [{ t: 10, v: 1 }, { t: 20, v: 2 }];
  assert.equal(valueAt(pts, 5), undefined);
  assert.equal(valueAt(pts, 15), 1);
  assert.equal(valueAt(pts, 25), 2);
});

test('uptime bins: held = up, short outage = dip, mostly gone = down, before data = none', async () => {
  const { uptimeBins } = await import('../src/core/history.js');
  const H = 3600_000;
  // 4 bins of 1 h: data starts at 1 h; bin 2 has a 10-min outage, bin 3 is down 50 min (unavailable)
  const pts = [
    { t: 1 * H, v: 1 },
    { t: 2 * H, v: 0 },
    { t: 2 * H + 10 * 60_000, v: 1 },
    { t: 3 * H, v: NaN },
    { t: 3 * H + 50 * 60_000, v: 1 },
  ];
  const { bins, ratio, outages, downMs } = uptimeBins(pts, 0, 4 * H, 4);
  assert.equal(outages, 2);
  assert.equal(downMs, 60 * 60_000);
  assert.deepEqual(bins.map((b) => b.level), ['none', 'up', 'dip', 'down']);
  assert.ok(Math.abs(ratio - (3 * H - 60 * 60_000) / (3 * H)) < 1e-9);
  assert.equal(uptimeBins([], 0, H, 3).ratio, undefined);
});
