import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveColor, colorToCss, isValidColor } from '../src/core/color.js';
import { normalizeRoomCardConfig } from '../src/core/config/normalize.js';

test('state rule wins over steps', () => {
  const rule = { state: { open: 'active' }, steps: [{ from: 0, color: 'neutral' }] };
  assert.equal(resolveColor(rule, 'open', undefined), 'active');
  assert.equal(resolveColor(rule, 'closed', 0), 'neutral');
});

test('steps: last step with from <= value', () => {
  // valve opening: grey at 0, warm from 1 %, crit from 90 %
  const rule = { steps: [{ from: 0, color: 'neutral' }, { from: 1, color: 'warm' }, { from: 90, color: 'crit' }] };
  assert.equal(resolveColor(rule, '0', 0), 'neutral');
  assert.equal(resolveColor(rule, '24', 24), 'warm');
  assert.equal(resolveColor(rule, '95', 95), 'crit');
  assert.equal(resolveColor(rule, '-1', -1), undefined);
  assert.equal(resolveColor(undefined, 'on', 1), undefined);
});

test('tokens map to theme variables, CSS colours pass through', () => {
  assert.equal(colorToCss('warm'), 'var(--arc-color-warm)');
  assert.equal(colorToCss('#ff0000'), '#ff0000');
  assert.ok(isValidColor('rgb(1, 2, 3)'));
  assert.ok(isValidColor('var(--my-color)'));
  assert.ok(!isValidColor('red; background: url(x)'));
  assert.ok(!isValidColor('blau'));
});

test('normalizer validates colour rules', () => {
  const m = normalizeRoomCardConfig({
    type: 'x',
    name: 'T',
    elements: [
      { entity: 'sensor.wz1', color: { steps: [{ from: 1, color: 'warm' }, { from: 0, color: 'neutral' }] } },
      { entity: 'cover.v', color: { state: { open: 'active', closed: 'nonsense' } } },
    ],
  });
  assert.deepEqual((<any>m.elements[0]).color.steps.map((s) => s.from), [0, 1]);
  assert.deepEqual((<any>m.elements[1]).color.state, { open: 'active' });
  assert.equal(m.issues.length, 1);
  assert.equal(m.issues[0].key, 'config.invalid_color');
});

test('default: every other state gets the fallback colour', () => {
  const rule = { state: { connected: 'ok', disconnected: 'crit' }, default: 'warn' };
  assert.equal(resolveColor(rule, 'connected', undefined), 'ok');
  assert.equal(resolveColor(rule, 'disconnected', undefined), 'crit');
  assert.equal(resolveColor(rule, 'heartbeat_missed', undefined), 'warn');
  assert.equal(resolveColor({ steps: [{ from: 10, color: 'ok' }], default: 'neutral' }, '3', 3), 'neutral');
  assert.equal(resolveColor({ state: { on: 'ok' } }, 'off', undefined), undefined);
});

test('duty cycle: recognised by id, default colours amber 80 / red 100', async () => {
  const { isDutyCycle, DUTY_COLOR, resolveColor } = await import('../src/core/color.js');
  assert.equal(isDutyCycle('sensor.access_point_keller_duty_cycle'), true);
  assert.equal(isDutyCycle('sensor.ap_temperature'), false);
  assert.equal(resolveColor(DUTY_COLOR, '5', 5), 'ok');
  assert.equal(resolveColor(DUTY_COLOR, '85', 85), 'warn');
  assert.equal(resolveColor(DUTY_COLOR, '100', 100), 'crit');
});

test('explainColor / colorReason: which part of the rule – only yellow and red become a reason', async () => {
  const { explainColor, colorReason, DUTY_COLOR } = await import('../src/core/color.js');
  const rule = { state: { charge: 'ok', fault: 'crit' }, steps: [{ from: 0, color: 'ok' }, { from: 3000, color: 'warn' }], default: 'sun' };
  assert.deepEqual(explainColor(rule, 'fault', undefined), { color: 'crit', how: 'state' });
  assert.deepEqual(explainColor(rule, '3450', 3450), { color: 'warn', how: 'step', from: 3000 });
  assert.deepEqual(explainColor(rule, '1200', 1200), { color: 'ok', how: 'step', from: 0, to: 3000, lowest: true });
  assert.deepEqual(explainColor({ steps: [{ from: 0, color: 'crit' }, { from: 20, color: 'warn' }, { from: 40, color: 'ok' }] }, '25', 25), { color: 'warn', how: 'step', from: 20, to: 40 });
  assert.deepEqual(explainColor(rule, 'idle', undefined), { color: 'sun', how: 'default' });
  assert.equal(explainColor({ steps: [{ from: 10, color: 'warn' }] }, '5', 5), undefined);
  // information colours: no reason
  assert.equal(colorReason(explainColor(rule, 'charge', undefined), { entity: 'sensor.a', state: 'charge' }), undefined);
  assert.equal(colorReason(explainColor(rule, 'idle', undefined), { entity: 'sensor.a', state: 'idle' }), undefined);
  assert.deepEqual(colorReason(explainColor(rule, '3450', 3450), { entity: 'sensor.a', state: '3450', value: 3450, unit: 'W' }), {
    code: 'rule.color', severity: 'warn', entity: 'sensor.a', values: { how: 'step', from: 3000, value: 3450, unit: 'W', state: '3450' },
  });
  assert.deepEqual(colorReason(explainColor(DUTY_COLOR, '85', 85), { entity: 'sensor.d', value: 85, duty: true }), { code: 'duty.warn', severity: 'warn', entity: 'sensor.d', values: { percent: 85 } });
  assert.equal(colorReason(explainColor(DUTY_COLOR, '40', 40), { entity: 'sensor.d', value: 40, duty: true }), undefined);
});

test('deviationReason: only yellow/red channels (limit), with the signed difference', async () => {
  const { deviationReason } = await import('../src/core/channel.js');
  const r = { current: 6.6, target: 4, unavailable: false };
  assert.deepEqual(deviationReason(r, 'warn', 'climate.k'), { code: 'deviation.warn', severity: 'warn', entity: 'climate.k', values: { delta: 6.6 - 4 } });
  assert.equal(deviationReason(r, 'warm', 'climate.k'), undefined, 'comfort colours (warm/cold) are information');
  assert.equal(deviationReason({ current: undefined, target: 4, unavailable: true }, 'crit', 'climate.k'), undefined);
});
