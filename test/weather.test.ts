// #194: outdoor card – official warnings first, own limits only without them; tips for frost tonight and rain soon.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { officialWarnings, weatherReasons } from '../src/core/weather.js';
import type { HourTemp } from '../src/core/forecast.js';

type Any = Record<string, any>;
const T0 = Date.parse('2026-12-14T12:00:00Z');
const H = 3_600_000;
const st = (state: string, attributes: Any): any => ({ entity_id: 'x', state, attributes, last_changed: '', last_updated: '' });
const hours = (n: number, f: (i: number) => Partial<HourTemp>): HourTemp[] => Array.from({ length: n }, (_, i) => ({ t: T0 + i * H, temp: 5, ...f(i) }));
const codes = (rs: Array<{ code: string; severity: string }>): string[] => rs.map((r) => `${r.code.slice(8)}:${r.severity}`);

test('official warnings: DWD levels 1–2 amber, 3–4 red, every warning of the sensor; Meteoalarm by awareness level', () => {
  const states: Any = {
    'sensor.dwd': st('3', {
      warning_count: 2,
      warning_1_level: 2,
      warning_1_headline: 'Amtliche WARNUNG vor STURMBÖEN',
      warning_1_end: '2026-12-14T17:00:00+00:00',
      warning_2_level: 3,
      warning_2_headline: 'Amtliche UNWETTERWARNUNG vor ORKANBÖEN',
    }),
    'binary_sensor.meteoalarm': st('on', { awareness_level: '3; orange; Severe', headline: 'Orange wind warning', expires: '2026-12-14T20:00:00+00:00' }),
    'binary_sensor.quiet': st('off', {}),
    'sensor.none': st('0', { warning_count: 0 }),
  };
  const w = officialWarnings(states, ['sensor.dwd', 'binary_sensor.meteoalarm', 'binary_sensor.quiet', 'sensor.none', 'sensor.missing']);
  assert.deepEqual(w.map((r) => [r.severity, r.values?.text]), [
    ['crit', 'Amtliche UNWETTERWARNUNG vor ORKANBÖEN'],
    ['warn', 'Amtliche WARNUNG vor STURMBÖEN'],
    ['warn', 'Orange wind warning'],
  ]);
  assert.equal(w[1].values?.until, Date.parse('2026-12-14T17:00:00Z'));
  assert.equal(officialWarnings({ 'binary_sensor.m': st('on', { awareness_level: '4; red; Extreme', event: 'Sturm' }) }, ['binary_sensor.m'])[0].severity, 'crit');
});

test('gusts: 65 / 90 km/h, other units converted, from the hour they start', () => {
  assert.deepEqual(codes(weatherReasons({ gust: 60, windUnit: 'km/h' }, undefined, T0, false)), []);
  assert.deepEqual(codes(weatherReasons({ gust: 70, windUnit: 'km/h' }, undefined, T0, false)), ['gusts:warn']);
  assert.deepEqual(codes(weatherReasons({ gust: 26, windUnit: 'm/s' }, undefined, T0, false)), ['gusts:crit'], '26 m/s ≈ 94 km/h');
  const later = weatherReasons({ gust: 20 }, hours(8, (i) => ({ gust: i === 3 ? 75 : 20 })), T0, false);
  assert.deepEqual(later[0].values, { value: 75, unit: 'km/h', at: T0 + 3 * H });
  // beyond 6 h: not yet
  assert.deepEqual(codes(weatherReasons({}, hours(9, (i) => ({ gust: i === 7 ? 95 : 20 })), T0, false)), []);
});

test('heavy rain, ice, severe frost; frost tonight as a tip only while it is above zero', () => {
  assert.deepEqual(codes(weatherReasons({}, hours(6, (i) => ({ rain: i === 2 ? 18 : 0 })), T0, false)), ['heavy_rain:warn']);
  assert.deepEqual(codes(weatherReasons({}, hours(6, (i) => ({ rain: i === 2 ? 1.1 : 0 })), T0, false, )), []);
  assert.deepEqual(codes(weatherReasons({ rainUnit: 'in' }, hours(6, () => ({ rain: 1.1 })), T0, false)), ['heavy_rain:crit'], '1.1 in ≈ 28 mm');
  assert.deepEqual(codes(weatherReasons({ temp: -1, condition: 'snowy' }, undefined, T0, false)), ['ice:warn']);
  assert.deepEqual(codes(weatherReasons({ temp: 3 }, hours(6, (i) => (i === 4 ? { temp: -1, rain: 0.4 } : { temp: 3 })), T0, false)), ['ice:warn', 'frost_tonight:info']);
  assert.deepEqual(codes(weatherReasons({ temp: 4 }, hours(12, (i) => ({ temp: i === 9 ? -2 : 4 })), T0, false)), ['frost_tonight:info']);
  // already freezing all day: winter, not a tip
  assert.deepEqual(codes(weatherReasons({ temp: -3 }, hours(12, () => ({ temp: -4 })), T0, false)), []);
  assert.deepEqual(codes(weatherReasons({ temp: -6 }, hours(12, (i) => ({ temp: i === 8 ? -11 : -6 })), T0, false)), ['frost_severe:warn']);
  // °F: the limits in °C
  assert.deepEqual(codes(weatherReasons({ temp: 40, tempUnit: '°F' }, hours(12, (i) => ({ temp: i === 8 ? 30 : 40 })), T0, false)), ['frost_tonight:info']);
});

test('UV 6 / 8 always; rain soon within 3 h unless it rains already; an official warning silences the own limits', () => {
  assert.deepEqual(codes(weatherReasons({ uv: 5 }, undefined, T0, false)), []);
  assert.deepEqual(codes(weatherReasons({ uv: 6 }, undefined, T0, false)), ['uv:warn']);
  assert.deepEqual(codes(weatherReasons({ uv: 2 }, hours(6, (i) => ({ uv: i === 2 ? 8.4 : 2 })), T0, false)), ['uv:crit']);
  assert.deepEqual(codes(weatherReasons({ condition: 'cloudy' }, hours(4, (i) => ({ prob: i === 2 ? 80 : 10 })), T0, false)), ['rain_soon:info']);
  assert.deepEqual(codes(weatherReasons({ condition: 'rainy' }, hours(4, () => ({ prob: 90 })), T0, false)), []);
  const storm = { gust: 95, uv: 7, temp: 2 };
  const fc = hours(6, (i) => ({ rain: 30, prob: 95, temp: i === 3 ? -1 : 2 }));
  assert.deepEqual(codes(weatherReasons(storm, fc, T0, false)), ['gusts:crit', 'heavy_rain:crit', 'ice:warn', 'frost_tonight:info', 'uv:warn']);
  assert.deepEqual(codes(weatherReasons(storm, fc, T0, true)), ['uv:warn', 'rain_soon:info'], 'DWD speaks about wind, rain, ice and frost – the tip stays');
});
