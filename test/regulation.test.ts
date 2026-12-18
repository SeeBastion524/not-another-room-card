import { test } from 'node:test';
import assert from 'node:assert/strict';
import { regulationReasons, heatTips, type RegulationInput } from '../src/core/regulation.js';

const NOW = 1_000_000_000_000;
const HOUR = 3_600_000;
const reading = (current: number, target: number) => ({ current, target, unavailable: false });
const input = (over: Partial<RegulationInput>): RegulationInput => ({
  reading: reading(21, 21),
  act: 'idle',
  canCool: false,
  season: 'heating',
  stuckHours: 24,
  now: NOW,
  ...over,
});
const codes = (i: RegulationInput) => regulationReasons(i).map((r) => `${r.code}:${r.severity}`);
const never = () => {
  throw new Error('stuck history must only be asked while catching up');
};

test('regulation: base tones and heating-only rules by season', () => {
  assert.deepEqual(regulationReasons(input({ reading: { current: undefined, target: 21, unavailable: false } })), []);
  assert.deepEqual(codes(input({ reading: reading(21.3, 21), stuck: never })), ['regulation.ok:ok']);
  assert.deepEqual(codes(input({ reading: reading(21.8, 21), canCool: true, stuck: never })), ['regulation.warm:warn']);
  assert.deepEqual(codes(input({ reading: reading(19.5, 21), canCool: true, stuck: never })), ['regulation.cold:crit']);
  // #186: warmer while the heating rests is nothing it could do – green; just lowered → setback
  assert.deepEqual(codes(input({ reading: reading(22.5, 21), stuck: never })), ['regulation.warm_idle:ok']);
  assert.deepEqual(codes(input({ reading: reading(22.5, 21), settling: true, stuck: never })), ['regulation.setback:ok']);
  assert.deepEqual(codes(input({ reading: reading(23.5, 21), season: 'summer', stuck: never })), ['regulation.warm_idle:ok']);
  assert.deepEqual(codes(input({ reading: reading(22.5, 21), act: 'heating', stuckHours: 0 })), ['regulation.warm_heating:crit']);
  // setpoint just lowered, the valves still closing: no fault (test round 0.9.6)
  assert.deepEqual(codes(input({ reading: reading(20.5, 12), act: 'heating', settling: true, stuckHours: 0 })), ['regulation.setback:ok']);
  assert.deepEqual(codes(input({ reading: reading(19.5, 21), stuck: never })), ['regulation.cold_idle:crit']);
  assert.deepEqual(codes(input({ reading: reading(19.5, 21), season: 'transition', stuck: never })), ['regulation.cold_transition:warn']);
  assert.deepEqual(codes(input({ reading: reading(19.5, 21), season: 'summer', stuck: never })), ['regulation.cold_summer:ok']);
  const r = regulationReasons(input({ reading: reading(19.5, 21), stuck: never }))[0];
  assert.equal(r.values?.delta, -1.5);
});

test('regulation: window open / just closed', () => {
  const win = { entity: 'binary_sensor.f', openMin: 12 };
  assert.deepEqual(codes(input({ reading: reading(19.5, 21), act: 'heating', window: win })), ['regulation.window_heating:warn']);
  assert.deepEqual(codes(input({ reading: reading(19.5, 21), window: win })), ['regulation.window_open:ok']);
  assert.deepEqual(codes(input({ reading: reading(19.5, 17), window: win })), ['regulation.window_setback:ok']);
  // test round 0.9.6: window opened, the thermostat dropped to its window temperature (12 °C), the floor heating still
  // reports heating for a while – no red "too warm although heating"
  assert.deepEqual(codes(input({ reading: reading(20.5, 12), act: 'heating', window: { entity: 'binary_sensor.f', openMin: 0 } })), ['regulation.window_setback:ok']);
  assert.deepEqual(codes(input({ reading: reading(20.5, 12), act: 'heating', window: { entity: 'binary_sensor.f', openMin: 31 } })), ['regulation.window_long:warn']);
  assert.equal(regulationReasons(input({ reading: reading(19.5, 21), window: win }))[0].entity, 'binary_sensor.f');
  assert.deepEqual(codes(input({ reading: reading(19.5, 21), windowClosedRecently: true })), ['regulation.window_closed:ok']);
  // warmer than set: a closed window does not explain it
  assert.deepEqual(codes(input({ reading: reading(22.5, 21), windowClosedRecently: true })), ['regulation.warm_idle:ok']);
  // #186/#199: open longer than 1.5 × the upper shock-ventilation time, in the heating season – 8 / 23 / 45 min
  const open = (openMin: number, outdoor?: number) => codes(input({ reading: reading(19.5, 21), window: { entity: 'binary_sensor.f', openMin }, outdoor }));
  assert.deepEqual(open(8, 0), ['regulation.window_open:ok']);
  assert.deepEqual(open(9, 0), ['regulation.window_long:warn']);
  // test round #411: bedroom, 8 °C outside, window open for 24 min
  assert.deepEqual(open(23, 8), ['regulation.window_open:ok']);
  assert.deepEqual(open(24, 8), ['regulation.window_long:warn']);
  assert.deepEqual(open(45, 20), ['regulation.window_open:ok']);
  assert.deepEqual(open(46, 20), ['regulation.window_long:warn']);
  // without an outdoor value: the middle band
  assert.deepEqual(open(24), ['regulation.window_long:warn']);
  assert.deepEqual(codes(input({ reading: reading(24, 21), season: 'summer', window: { entity: 'binary_sensor.f', openMin: 120 } })), ['regulation.window_setback:ok']);
});

test('regulation: catching up – stuck, transition, last-reached note; history only asked then', () => {
  const heating = { reading: reading(19.5, 21), act: 'heating' as const };
  assert.deepEqual(codes(input({ ...heating, stuck: () => ({ stuck: true }) })), ['regulation.stuck:crit']);
  assert.equal(regulationReasons(input({ ...heating, stuck: () => ({ stuck: true }) }))[0].values?.reached, 'never');
  assert.deepEqual(codes(input({ ...heating, season: 'transition', stuck: () => ({ stuck: true }) })), ['regulation.stuck_transition:warn']);
  assert.deepEqual(codes(input({ ...heating, season: undefined, stuck: () => ({ stuck: true }) })), ['regulation.stuck:crit']);
  let asked: string | undefined;
  regulationReasons(input({ ...heating, stuck: (dir) => ((asked = dir), undefined) }));
  assert.equal(asked, 'heat');
  const late = regulationReasons(input({ ...heating, stuck: () => ({ stuck: false, lastAt: NOW - 5 * HOUR }) }))[0];
  assert.deepEqual([late.code, late.values?.reached], ['regulation.correcting', NOW - 5 * HOUR]);
  const recent = regulationReasons(input({ ...heating, stuck: () => ({ stuck: false, lastAt: NOW - 2 * HOUR }) }))[0];
  assert.equal(recent.values?.reached, undefined);
  // stuck_after off: no history needed
  assert.deepEqual(codes(input({ ...heating, stuckHours: 0, stuck: never })), ['regulation.correcting:warn']);
});

test('regulation: trend – brief excursion, not reaching unless the setpoint just changed', () => {
  assert.deepEqual(codes(input({ reading: reading(20.2, 21), trend: { outShare: 0.1, slope: 0 }, stuck: never })), ['regulation.brief:ok']);
  const flat = { reading: reading(19.5, 21), act: 'heating' as const, trend: { outShare: 1, slope: 0 }, stuckHours: 0 };
  assert.deepEqual(codes(input(flat)), ['regulation.not_reaching:crit']);
  assert.deepEqual(codes(input({ ...flat, settling: true })), ['regulation.correcting:warn']);
});

test('regulation: summer heat puts a note in front, never over a red tone', () => {
  assert.deepEqual(codes(input({ reading: reading(27, 26), canCool: true, season: 'summer', stuck: never })), ['regulation.heat:warn', 'regulation.warm:warn']);
  assert.deepEqual(codes(input({ reading: reading(27, 24), canCool: true, season: 'summer', stuck: never })), ['regulation.warm:crit']);
  assert.deepEqual(heatTips(27, { shade: true, outdoor: 22, canCool: true, act: 'idle' }), { tips: ['shade', 'air_now', 'cool'] });
  assert.deepEqual(heatTips(26.4, { outdoor: 30, canCool: true, act: 'cooling' }), { tips: ['air_night', 'cooling'] });
  assert.deepEqual(heatTips(26.2, { canCool: false, act: 'idle' }), { tips: ['air_night'] });
  // #186: the same rule as the hint line – 5 K, not 1 K
  assert.deepEqual(heatTips(27, { outdoor: 24, canCool: false, act: 'idle' }), { tips: ['air_night'] });
  // with the forecast: its airing window decides
  const at = NOW + 9 * HOUR;
  assert.deepEqual(heatTips(27, { outdoor: 24, canCool: false, act: 'idle', airing: () => ({ now: false, from: at, tomorrow: false }) }), { tips: ['air_from'], from: at });
  assert.deepEqual(heatTips(27, { outdoor: 20, canCool: false, act: 'idle', airing: () => ({ now: true, from: NOW, tomorrow: false }) }), { tips: ['air_now'] });
  assert.deepEqual(heatTips(27, { outdoor: 26, shade: true, canCool: false, act: 'idle', airing: () => null }), { tips: ['shade'] }, 'no cool hour in 24 h: no airing advice');
  assert.deepEqual(heatTips(27, { canCool: false, act: 'idle', airing: () => null }), { tips: [] });
});

test('heat: amber from 26 °C, red from 30 °C (#193)', () => {
  const heat = (cur: number) => regulationReasons(input({ reading: reading(cur, 21), season: 'summer' })).find((r) => r.code === 'regulation.heat')?.severity;
  assert.equal(heat(25.9), undefined);
  assert.equal(heat(27), 'warn');
  assert.equal(heat(30), 'crit');
});

test('°F (#202): judged in K and °C – the same verdicts as in °C, deltas in K', () => {
  const F = (c: number): number => c * 1.8 + 32;
  const f = (current: number, target: number) => ({ current: F(current), target: F(target), unit: '°F', unavailable: false });
  // 0.7 K / 1.5 K off: amber / red like in °C (in °F the raw differences are 1.26 / 2.7)
  assert.deepEqual(codes(input({ reading: f(21.7, 21), canCool: true, stuck: never })), ['regulation.warm:warn']);
  assert.deepEqual(codes(input({ reading: f(19.5, 21), canCool: true, stuck: never })), ['regulation.cold:crit']);
  assert.deepEqual(codes(input({ reading: f(21.3, 21), stuck: never })), ['regulation.ok:ok']);
  const r = regulationReasons(input({ reading: f(19.5, 21), act: 'heating', stuckHours: 0 }))[0];
  assert.ok(Math.abs(Number(r.values!.delta) + 1.5) < 1e-9, `delta in K, got ${r.values!.delta}`);
  // trend slope is K/h: 0.15 K/h is "not reaching" whatever the unit (the card converts the history to °C)
  assert.deepEqual(codes(input({ reading: f(19.5, 21), act: 'heating', trend: { outShare: 1, slope: 0.15 }, stuckHours: 0 })), ['regulation.not_reaching:crit']);
  // heat from 26 °C – 77 °F (25 °C) is no heat, 80.6 °F (27 °C) is; shown as HA shows it
  const heat = (c: number) => regulationReasons(input({ reading: f(c, 21), season: 'summer' })).find((x) => x.code === 'regulation.heat');
  assert.equal(heat(25), undefined);
  assert.equal(heat(27)?.severity, 'warn');
  assert.equal(heat(27)?.values?.temp, F(27));
  assert.equal(heat(30.5)?.severity, 'crit');
  // the heat tips compare the room (°C) with the outdoor temperature (°C)
  const tips = regulationReasons(input({ reading: f(27, 26), season: 'summer', canCool: false, outdoor: 20 })).find((x) => x.code === 'regulation.heat');
  assert.equal(tips?.values?.tips, 'air_now');
});
