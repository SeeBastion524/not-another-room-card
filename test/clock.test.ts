import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atMoment, clock, inPast, lastIndexAt, pastEntries } from '../src/core/clock.js';
import { recentTemps } from '../src/core/temp-history.js';
import { dayHistory } from '../src/core/stuck.js';
import { outdoorMean } from '../src/core/outdoor-history.js';
import { hourlyForecast } from '../src/core/forecast.js';
import { findOutdoor } from '../src/core/comfort.js';
import { isConnection } from '../src/core/devices.js';

const H = 3600_000;
const MIN = 60_000;
const T = Date.parse('2026-12-20T12:00:00.000Z');
const e = (t: number, s: string, a?: any) => ({ s, lu: t / 1000, ...(a ? { a } : {}) });
/** a hass that must not be asked anything */
const silent: any = { states: {}, callWS: () => assert.fail('a replay must not request anything') };
const none = () => undefined;

test('clock: real time, the moment inside atMoment, real time again – also after an error and nested', () => {
  assert.ok(Math.abs(clock() - Date.now()) < 50);
  assert.equal(inPast(), false);
  assert.equal(atMoment(T, none, () => clock()), T);
  atMoment(T, none, () => {
    assert.equal(atMoment(T - H, none, () => clock()), T - H);
    assert.equal(clock(), T);
    assert.equal(inPast(), true);
  });
  assert.throws(() => atMoment(T, none, () => { throw new Error('x'); }), /x/);
  assert.equal(inPast(), false);
});

test('clock: last entry at a moment', () => {
  const list = [e(T - 3 * H, 'a'), e(T - 2 * H, 'b'), e(T - H, 'c')];
  assert.equal(lastIndexAt(list, T - 4 * H), -1);
  assert.equal(lastIndexAt(list, T - 3 * H), 0);
  assert.equal(lastIndexAt(list, T - 2 * H + 1), 1);
  assert.equal(lastIndexAt(list, T), 2);
  assert.equal(lastIndexAt([], T), -1);
});

test('clock: past entries are what the recorder answered then – start state with its attributes, nothing later', () => {
  const list = [e(T - 5 * H, 'heat', { temperature: 20 }), e(T - 4 * H, 'heat'), e(T - H, 'heat', { temperature: 21 }), e(T + H, 'off')];
  atMoment(T, (id) => (id === 'climate.a' ? list : undefined), () => {
    const got = pastEntries('climate.a', 2 * H)!;
    assert.deepEqual(got.map((x) => x.lu! * 1000), [T - 4 * H, T - H]);
    assert.deepEqual(got[0].a, { temperature: 20 });
    assert.equal(list[1].a, undefined, 'the loaded history stays untouched');
    assert.equal(pastEntries('climate.b', 2 * H), undefined);
  });
  atMoment(T - 6 * H, () => list, () => assert.deepEqual(pastEntries('climate.a', 2 * H), []));
  assert.equal(pastEntries('climate.a', 2 * H), undefined, 'nothing outside a replay');
});

test('clock: same slice as a plain filter, for random histories', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 300; k++) {
    let t = T - 40 * H;
    const list = Array.from({ length: Math.floor(rnd() * 30) }, (_, i) => e((t += Math.floor(rnd() * 4 * H)), String(i)));
    const at = T - Math.floor(rnd() * 45 * H);
    const win = Math.floor(rnd() * 20 * H);
    const until = list.filter((x) => x.lu * 1000 <= at);
    const before = until.filter((x) => x.lu * 1000 <= at - win).slice(-1);
    const want = [...before, ...until.filter((x) => x.lu * 1000 > at - win)].map((x) => x.s);
    assert.deepEqual(atMoment(at, () => list, () => pastEntries('x', win)!.map((x) => x.s)), want);
  }
});

test('clock: the history readers answer from the loaded data and never ask Home Assistant', () => {
  const temps = [e(T - 3 * H, '19'), e(T - 40 * MIN, '20'), e(T - 5 * MIN, '21'), e(T + MIN, '99')];
  const ready = () => assert.fail('nothing arrives later');
  atMoment(T, (id) => (id === 'sensor.t' ? temps : undefined), () => {
    assert.deepEqual(recentTemps(silent, 'sensor.t', undefined, H, ready)!.map((p) => p.v), [19, 20, 21]);
    assert.deepEqual(dayHistory(silent, 'sensor.t', false, H, ready)!.map((x) => x.s), ['19', '20', '21']);
    assert.equal(recentTemps(silent, 'sensor.other', undefined, H, ready), undefined);
    assert.equal(dayHistory(silent, 'sensor.other', false, H, ready), undefined);
    assert.equal(hourlyForecast(silent, 'weather.home', ready), undefined);
  });
});

test('clock: outdoor mean of the replayed day; too few days before it say nothing', () => {
  const day = 24 * H;
  // cold until two days ago, then summer
  const long = Array.from({ length: 12 }, (_, i) => e(T - (12 - i) * day, 'sunny', { temperature: i < 10 ? 2 : 28 }));
  const mean = (t: number, list: any[]) => atMoment(t, () => list, () => outdoorMean(silent, 'weather.home', () => {}));
  assert.equal(mean(T - 3 * day, long), 2);
  assert.ok(mean(T, long)! > 5, 'today it has become warmer');
  assert.equal(mean(T, long.slice(-2)), undefined);
  assert.equal(mean(T, []), undefined);
});

test('outdoor source: remembered per states object, a new object is looked at again', () => {
  const w = (humidity?: number) => ({ state: 'sunny', attributes: { temperature: 5, humidity } }) as any;
  const a: any = { 'weather.z': w(80), 'sensor.x': w() };
  assert.equal(findOutdoor(a)!.entity, 'weather.z');
  assert.equal(findOutdoor(a)!.entity, 'weather.z');
  assert.equal(findOutdoor({ ...a, 'weather.b': w(70) })!.entity, 'weather.b');
  assert.equal(findOutdoor({ ...a, 'weather.forecast_home': w(60) })!.entity, 'weather.forecast_home');
  assert.equal(findOutdoor({ 'weather.z': w() }), undefined);
  assert.equal(findOutdoor(a, 'weather.z')!.rh, 80);
});

test('connection: by kind, and a changed entity is judged anew', () => {
  const s = (state: string, attributes: any = {}) => ({ state, attributes }) as any;
  assert.equal(isConnection('device_tracker.a', s('home', { source_type: 'router' })), true);
  assert.equal(isConnection('device_tracker.a', s('home', { source_type: 'gps' })), false);
  assert.equal(isConnection('binary_sensor.a', s('on', { device_class: 'connectivity' })), true);
  assert.equal(isConnection('binary_sensor.a', s('on', { device_class: 'window' })), false);
  assert.equal(isConnection('sensor.a', s('x', { options: ['connected', 'x'] })), true);
  assert.equal(isConnection('sensor.a', s('connected')), true);
  assert.equal(isConnection('sensor.a', s('21')), false);
});
