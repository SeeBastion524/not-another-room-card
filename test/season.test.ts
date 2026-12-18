import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyMeans, runningMean, seasonOf, HEATING_LIMIT } from '../src/core/season.js';
import { regulation, canCool } from '../src/core/channel.js';

test('daily means: time-weighted per local day, yesterday first, short days skipped', () => {
  const now = new Date(2026, 3, 10, 9, 0).getTime(); // 10 April, 09:00
  const day = (d, h) => new Date(2026, 3, d, h, 0).getTime();
  const pts = [
    { t: day(8, 0), v: 10 }, { t: day(8, 12), v: 20 }, // 8 April: 12 h at 10, 12 h at 20 → 15
    { t: day(9, 0), v: 8 }, // 9 April: 8 all day
    { t: day(10, 0), v: 30 }, // today – not a complete day
  ];
  const m = dailyMeans(pts, now);
  assert.deepEqual(m.map((x) => Math.round(x * 10) / 10), [8, 15]);
});

test('running mean weighs recent days most; season with ±1 K band', () => {
  assert.equal(runningMean([]), undefined);
  assert.equal(runningMean([10, 10, 10]), 10);
  const rm = runningMean([16, 10]); // yesterday 16, day before 10 → (16 + 0.8·10) / 1.8
  assert.ok(Math.abs(rm - 24 / 1.8) < 1e-9);
  assert.equal(seasonOf(9, HEATING_LIMIT.insulated), 'heating');
  assert.equal(seasonOf(12.5, HEATING_LIMIT.insulated), 'transition');
  assert.equal(seasonOf(14, HEATING_LIMIT.insulated), 'summer');
  assert.equal(seasonOf(undefined, 15), undefined);
});

test('regulation: heating-only judges only what the heating can do; heat+cool both ways', () => {
  const r = (cur, tgt) => ({ current: cur, target: tgt, unavailable: false });
  const heatOnly = (season) => ({ canCool: false, season });
  // too warm, valves closed: no fault, but a note (amber, never red)
  // #186: warmer while resting is nothing the heating could do – green
  assert.equal(regulation(r(23, 21), 'idle', heatOnly('heating')).tone, 'ok');
  assert.equal(regulation(r(21.3, 21), 'idle', heatOnly('heating')).tone, 'ok');
  assert.equal(regulation(r(23, 21), 'idle', heatOnly('heating')).reason, 'warm_idle');
  // too warm although heating: fault
  assert.equal(regulation(r(23, 21), 'heating', heatOnly('heating')).tone, 'crit');
  // too cold, not heating: fault in season, amber in transition, quiet in summer
  assert.equal(regulation(r(19, 21), 'idle', heatOnly('heating')).tone, 'crit');
  assert.equal(regulation(r(19, 21), 'idle', heatOnly('transition')).tone, 'warn');
  assert.equal(regulation(r(19, 21), 'idle', heatOnly('summer')).tone, 'ok');
  // too cold, heating: catching up
  assert.equal(regulation(r(19, 21), 'heating', heatOnly('heating')).reason, 'correcting');
  // heat + cool: both directions
  assert.equal(regulation(r(23, 21), 'idle', { canCool: true }).tone, 'crit');
  assert.ok(canCool(['heat', 'cool', 'off']) && !canCool(['heat', 'auto', 'off']) && !canCool(undefined));
});

test('config: season and heating_limit', async () => {
  const { normalizeRoomCardConfig } = await import('../src/core/config/normalize.js');
  const n = (x) => normalizeRoomCardConfig({ type: 'x', name: 'Y', ...x });
  assert.equal(n({}).season, 'auto');
  assert.equal(n({}).heatingLimit, 15);
  assert.equal(n({ building: 'insulated' }).heatingLimit, 12);
  assert.equal(n({ building: 'old' }).heatingLimit, 16);
  // an own heating_limit is kept as written – in HA's unit, checked and converted once that is known (#202)
  assert.equal(n({ building: 'insulated', heating_limit: 13 }).heatingLimitOwn, 13);
  assert.equal(n({ building: 'insulated', heating_limit: 13 }).issues.length, 0);
  assert.ok(Number.isNaN(n({ heating_limit: 'warm' }).heatingLimitOwn));
  assert.equal(n({ season: 'summer' }).season, 'summer');
});

test('config in HA\'s unit (#202): heating_limit and comfort_temp as written, checked against the unit', async () => {
  const { normalizeRoomCardConfig } = await import('../src/core/config/normalize.js');
  const { temperatureSettings } = await import('../src/core/temp-config.js');
  const n = (x) => normalizeRoomCardConfig({ type: 'x', name: 'Y', ...x });
  const t = (x, unit = '°C') => temperatureSettings(n(x), unit);
  // defaults are °C whatever the unit
  assert.deepEqual(t({}, '°F'), { heatingLimit: 15, comfortTemp: [20, 24], comfortOwn: false, issues: [] });
  assert.equal(t({ comfort_temp: [68, 77] }, '°F').comfortOwn, true);
  // °C as before
  assert.equal(t({ heating_limit: 13 }).heatingLimit, 13);
  assert.deepEqual(t({ comfort_temp: [5, 18] }).comfortTemp, [5, 18]);
  // °F: written in °F, used in °C
  assert.equal(t({ heating_limit: 59 }, '°F').heatingLimit, 15);
  assert.deepEqual(t({ comfort_temp: [68, 77] }, '°F').comfortTemp, [20, 25]);
  // the allowed range in the user's unit, whole degrees: 5–22 °C = 41–72 °F
  assert.equal(t({ heating_limit: 72 }, '°F').issues.length, 0);
  assert.deepEqual(t({ heating_limit: 13 }, '°F').issues, [{ path: 'heating_limit', key: 'config.invalid_heating_limit', params: { lo: '41', hi: '72 °F' } }]);
  assert.equal(t({ heating_limit: 13 }, '°F').heatingLimit, 15, 'falls back to the default by building');
  assert.deepEqual(t({ heating_limit: 59 }).issues, [{ path: 'heating_limit', key: 'config.invalid_heating_limit', params: { lo: '5', hi: '22 °C' } }]);
  assert.equal(t({ heating_limit: 'warm' }).issues.length, 1);
  // the unit switched without the YAML: [20, 24] read as °F is below 0 °C, [68, 75] read as °C above 35 °C – said, not silently used
  assert.deepEqual(t({ comfort_temp: [20, 24] }, '°F').issues, [{ path: 'comfort_temp', key: 'config.comfort_range', params: { lo: '32', hi: '95 °F' } }]);
  assert.deepEqual(t({ comfort_temp: [20, 24] }, '°F').comfortTemp, [20, 24]);
  assert.equal(t({ comfort_temp: [20, 24] }, '°F').comfortOwn, false, 'rejected: no own range (an unheated room stays quiet)');
  assert.deepEqual(t({ comfort_temp: [68, 75] }).issues, [{ path: 'comfort_temp', key: 'config.comfort_range', params: { lo: '0', hi: '35 °C' } }]);
  // an invalid comfort_temp is no own range (the default applies, the issue comes from setConfig)
  assert.equal(n({ comfort_temp: [24, 20] }).comfortTempOwn, false);
  assert.equal(n({ comfort_temp: [24, 20] }).issues[0].key, 'config.invalid_comfort');
});

test('regulation over a window: brief excursions calm, catching up amber, not reaching red', async () => {
  const { trendOf, parseWindow, HEATING_SYSTEMS } = await import('../src/core/trend.js');
  const H = 3_600_000;
  const now = 10 * H;
  const r = (cur, tgt) => ({ current: cur, target: tgt, unavailable: false });
  const ctx: any = (trend) => ({ canCool: false, season: 'heating', trend, minSlope: HEATING_SYSTEMS.radiator.minSlope });
  // in band for 50 min, out only the last 10 min → brief
  const brief = trendOf([{ t: now - 2 * H, v: 21 }, { t: now - 10 * 60_000, v: 22.6 }], 21, 0.5, now, H);
  assert.ok(brief.outShare < 0.25);
  assert.equal(regulation(r(22.6, 21), 'idle', ctx(brief)).reason, 'brief');
  // cold the whole hour, heating, rising 0.6 K/h → catching up (amber)
  const rising = trendOf([{ t: now - H, v: 18.6 }, { t: now - 30 * 60_000, v: 18.9 }, { t: now - 1000, v: 19.2 }], 21, 0.5, now, H);
  assert.ok(rising.slope > 0.4);
  assert.equal(regulation(r(19.2, 21), 'heating', ctx(rising)).tone, 'warn');
  // cold the whole hour, heating, flat → not reaching (red)
  const flat = trendOf([{ t: now - 2 * H, v: 19 }], 21, 0.5, now, H);
  assert.equal(regulation(r(19, 21), 'heating', ctx(flat)).reason, 'not_reaching');
  assert.equal(regulation(r(19, 21), 'heating', ctx(flat)).tone, 'crit');
  // setpoint just raised (within the window): no time to follow yet → amber, not red
  assert.equal(regulation(r(19, 21), 'heating', { ...ctx(flat), settling: true }).reason, 'correcting');
  assert.equal(regulation(r(19, 21), 'heating', { ...ctx(flat), settling: true }).tone, 'warn');
  // without history: snapshot decides as before
  assert.equal(regulation(r(19, 21), 'heating', { canCool: false, season: 'heating' }).reason, 'correcting');
  assert.equal(parseWindow('90min'), 90 * 60_000);
  assert.equal(parseWindow('2h'), 2 * H);
  assert.equal(parseWindow('1,5h'), 1.5 * H);
  assert.equal(parseWindow('5min'), undefined);
});
