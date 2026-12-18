import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { AIR_CODES, CLIMATE_CODES, COLD_CODES, DEVICE_CODES, REGULATION_CODES, RULE_CODES, SAFETY_CODES, WEATHER_CODES, reasonLine, reasonText, worstSeverity, type Reason, type ReasonTextContext } from '../src/core/reason.js';
import { localize } from '../src/i18n/index.js';

const REASON_CODES = [...DEVICE_CODES, ...REGULATION_CODES, ...AIR_CODES, ...CLIMATE_CODES, ...COLD_CODES, ...SAFETY_CODES, ...RULE_CODES, ...WEATHER_CODES];

const ctx = (lang: string): ReasonTextContext => ({
  t: (k, p) => localize(lang, k, p),
  num: (n, d = 0) => n.toFixed(d).replace('.', lang === 'de' ? ',' : '.'),
  name: (id) => `Name(${id})`,
  ago: () => 'vor 3 Stunden',
});

/** one example per code, with the values the sentence needs */
const SAMPLE: Record<string, Reason> = {
  'device.missing': { code: 'device.missing', severity: 'crit', entity: 'sensor.x' },
  'device.unavailable': { code: 'device.unavailable', severity: 'crit', entity: 'sensor.x' },
  'device.disconnected': { code: 'device.disconnected', severity: 'crit', entity: 'device_tracker.x' },
  'device.service_down': { code: 'device.service_down', severity: 'info', entity: 'sensor.x' },
  'device.updating': { code: 'device.updating', severity: 'info', entity: 'update.x', values: { percent: 45 } },
  'device.dormant': { code: 'device.dormant', severity: 'paused', entity: 'sensor.x' },
  'device.paused': { code: 'device.paused', severity: 'paused', entity: 'sensor.x' },
  'device.problem': { code: 'device.problem', severity: 'warn', entity: 'binary_sensor.leak', values: { device_class: 'moisture' } },
  'device.update': { code: 'device.update', severity: 'info', entity: 'update.fw', values: { version: '2.1' } },
  'device.stale': { code: 'device.stale', severity: 'warn', entity: 'sensor.x', since: 0 },
  'device.flaky': { code: 'device.flaky', severity: 'warn', entity: 'sensor.x', values: { outages: 4, down_min: 7 } },
  'device.battery_low': { code: 'device.battery_low', severity: 'warn', entity: 'sensor.b', values: { percent: 18 } },
  'device.battery_critical': { code: 'device.battery_critical', severity: 'crit', entity: 'sensor.b', values: { percent: 6 } },
  'regulation.ok': { code: 'regulation.ok', severity: 'ok', values: { delta: 0.3 } },
  'regulation.brief': { code: 'regulation.brief', severity: 'ok', values: { delta: -0.8 } },
  'regulation.correcting': { code: 'regulation.correcting', severity: 'warn', values: { delta: -1.5, reached: 0 } },
  'regulation.not_reaching': { code: 'regulation.not_reaching', severity: 'crit', values: { delta: -1.5 } },
  'regulation.warm': { code: 'regulation.warm', severity: 'warn', values: { delta: 0.8 } },
  'regulation.cold': { code: 'regulation.cold', severity: 'crit', values: { delta: -1.5 } },
  'regulation.warm_idle': { code: 'regulation.warm_idle', severity: 'ok', values: { delta: 1.5 } },
  'regulation.setback': { code: 'regulation.setback', severity: 'ok', values: { delta: 1.5 } },
  'regulation.window_long': { code: 'regulation.window_long', severity: 'warn', entity: 'binary_sensor.f', values: { open_min: 25, airing: '3–5' } },
  'regulation.warm_heating': { code: 'regulation.warm_heating', severity: 'crit', values: { delta: 1.5 } },
  'regulation.cold_idle': { code: 'regulation.cold_idle', severity: 'crit', values: { delta: -1.5 } },
  'regulation.cold_transition': { code: 'regulation.cold_transition', severity: 'warn', values: { delta: -1.5 } },
  'regulation.cold_summer': { code: 'regulation.cold_summer', severity: 'ok', values: { delta: -1.5 } },
  'regulation.window_heating': { code: 'regulation.window_heating', severity: 'warn', entity: 'binary_sensor.f', values: { delta: -1.5 } },
  'regulation.window_open': { code: 'regulation.window_open', severity: 'ok', entity: 'binary_sensor.f', values: { open_min: 12 } },
  'regulation.window_setback': { code: 'regulation.window_setback', severity: 'ok', entity: 'binary_sensor.f', values: { open_min: 125 } },
  'regulation.window_closed': { code: 'regulation.window_closed', severity: 'ok', values: { delta: -1.5 } },
  'regulation.stuck': { code: 'regulation.stuck', severity: 'crit', values: { delta: -1.5, hours: 24, reached: 'never' } },
  'regulation.stuck_transition': { code: 'regulation.stuck_transition', severity: 'warn', values: { delta: -1.5, hours: 24, reached: 0 } },
  'regulation.heat': { code: 'regulation.heat', severity: 'warn', values: { temp: 27, tips: 'shade,air_now,cool' } },
  'air.good': { code: 'air.good', severity: 'ok', entity: 'sensor.co2', values: { ppm: 800 } },
  'air.stale': { code: 'air.stale', severity: 'info', entity: 'sensor.co2', values: { ppm: 1200 } },
  'air.bad_short': { code: 'air.bad_short', severity: 'info', entity: 'sensor.co2', values: { ppm: 2300 } },
  'air.bad': { code: 'air.bad', severity: 'warn', entity: 'sensor.co2', values: { ppm: 2400 } },
  'climate.humidity_ok': { code: 'climate.humidity_ok', severity: 'ok', values: { value: 50, lo: 40, hi: 60 } },
  'climate.humidity_dry': { code: 'climate.humidity_dry', severity: 'warn', values: { value: 33, lo: 40, hi: 60, dry: 35 } },
  'climate.humidity_low': { code: 'climate.humidity_low', severity: 'info', values: { value: 37, lo: 40, hi: 60, dry: 35 } },
  'climate.humidity_high': { code: 'climate.humidity_high', severity: 'info', values: { value: 62, lo: 40, hi: 60, dry: 35 } },
  'climate.humidity_humid': { code: 'climate.humidity_humid', severity: 'warn', values: { value: 66, lo: 40, hi: 60 } },
  'climate.mould_low': { code: 'climate.mould_low', severity: 'ok' },
  'climate.mould_raised': { code: 'climate.mould_raised', severity: 'warn' },
  'climate.mould_high': { code: 'climate.mould_high', severity: 'crit', values: { surface_rh: 93 } },
  'climate.frost_heating': { code: 'climate.frost_heating', severity: 'crit', entity: 'climate.bad', values: { temp: 4.5, unit: '°C' } },
  'climate.frost_pipes': { code: 'climate.frost_pipes', severity: 'warn', entity: 'sensor.keller', values: { temp: 2.4, unit: '°C' } },
  'climate.temp_low': { code: 'climate.temp_low', severity: 'warn', entity: 'sensor.wz', values: { temp: 16.5, lo: 20, hi: 24, unit: '°C' } },
  'climate.temp_high': { code: 'climate.temp_high', severity: 'warn', entity: 'sensor.keller', values: { temp: 19.2, lo: 5, hi: 18, unit: '°C' } },
  'climate.window_frost': { code: 'climate.window_frost', severity: 'warn', entity: 'binary_sensor.kf', values: { open_min: 40 } },
  'weather.warning': { code: 'weather.warning', severity: 'warn', entity: 'sensor.dwd', values: { text: 'Amtliche WARNUNG vor STURMBÖEN', until: Date.parse('2026-12-14T17:00:00Z') } },
  'weather.gusts': { code: 'weather.gusts', severity: 'warn', values: { value: 72.4, unit: 'km/h', at: Date.parse('2026-12-14T14:00:00Z') } },
  'weather.heavy_rain': { code: 'weather.heavy_rain', severity: 'crit', values: { value: 27.5, unit: 'mm' } },
  'weather.ice': { code: 'weather.ice', severity: 'warn', values: {} },
  'weather.frost_severe': { code: 'weather.frost_severe', severity: 'warn', values: { value: -12.5, unit: '°C' } },
  'weather.frost_tonight': { code: 'weather.frost_tonight', severity: 'info', values: { value: -2, unit: '°C', at: Date.parse('2026-12-14T21:00:00Z') } },
  'weather.uv': { code: 'weather.uv', severity: 'warn', values: { value: 6.4 } },
  'weather.rain_soon': { code: 'weather.rain_soon', severity: 'info', values: { at: Date.parse('2026-12-14T14:00:00Z') } },
  'cold.ok': { code: 'cold.ok', severity: 'ok', entity: 'climate.kuehl', values: { kind: 'fridge', temp: 5 } },
  'cold.too_warm': { code: 'cold.too_warm', severity: 'warn', entity: 'climate.kuehl', values: { kind: 'fridge', temp: 8, label: 'Kühlschrank' } },
  'cold.not_holding': { code: 'cold.not_holding', severity: 'warn', entity: 'climate.kuehl', values: { kind: 'fridge', temp: 9.4, target: 8, label: 'Kühlschrank' } },
  'cold.setpoint_high': { code: 'cold.setpoint_high', severity: 'info', entity: 'climate.kuehl', values: { kind: 'fridge', temp: 8.2, target: 8, label: 'Kühlschrank' } },
  'cold.colder_than_needed': { code: 'cold.colder_than_needed', severity: 'info', entity: 'climate.gefrier', values: { kind: 'freezer', temp: -22 } },
  'safety.smoke': { code: 'safety.smoke', severity: 'crit', entity: 'binary_sensor.rauch' },
  'safety.carbon_monoxide': { code: 'safety.carbon_monoxide', severity: 'crit', entity: 'binary_sensor.co' },
  'safety.gas': { code: 'safety.gas', severity: 'crit', entity: 'binary_sensor.gas' },
  'safety.moisture': { code: 'safety.moisture', severity: 'crit', entity: 'binary_sensor.wasser' },
  'safety.safety': { code: 'safety.safety', severity: 'crit', entity: 'binary_sensor.x' },
  'rule.color': { code: 'rule.color', severity: 'warn', entity: 'sensor.haus', values: { how: 'step', from: 3000, value: 3450, unit: 'W', state: '3450' } },
  'duty.warn': { code: 'duty.warn', severity: 'warn', entity: 'sensor.hmip_duty_cycle', values: { percent: 85 } },
  'duty.crit': { code: 'duty.crit', severity: 'crit', entity: 'sensor.hmip_duty_cycle', values: { percent: 100 } },
  'deviation.warn': { code: 'deviation.warn', severity: 'warn', entity: 'climate.kuehl', values: { delta: 2.6 } },
  'deviation.crit': { code: 'deviation.crit', severity: 'crit', entity: 'climate.kuehl', values: { delta: 4.2, label: 'Kühlschrank' } },
  'signal.on': { code: 'signal.on', severity: 'warn', entity: 'binary_sensor.tuer', values: { state: 'on' } },
};

test('device reasons: the sentences the back side has always shown (word for word)', () => {
  const de = ctx('de');
  const said = (r: Reason): string => reasonText(r, de);
  assert.equal(said(SAMPLE['device.missing']), 'Entität fehlt');
  assert.equal(said(SAMPLE['device.unavailable']), 'nicht erreichbar');
  assert.equal(said(SAMPLE['device.dormant']), 'aus – keine Werte, solange das Netz abgeschaltet ist');
  assert.equal(said(SAMPLE['device.paused']), 'manuell pausiert');
  assert.equal(said(SAMPLE['device.problem']), 'Name(binary_sensor.leak)');
  assert.equal(said({ code: 'device.problem', severity: 'warn' }), 'meldet ein Problem');
  assert.equal(said(SAMPLE['device.update']), 'Update 2.1 verfügbar');
  assert.equal(said({ code: 'device.update', severity: 'info', entity: 'update.fw' }), 'Update verfügbar');
  assert.equal(said(SAMPLE['device.stale']), 'letzte Meldung vor 3 Stunden');
  assert.equal(said(SAMPLE['device.flaky']), 'instabil: 4 kurze Ausfälle in 24 h (7 min)');
  assert.equal(said(SAMPLE['device.battery_low']), 'Batterie 18 %');
  assert.equal(said({ code: 'device.battery_low', severity: 'warn', entity: 'binary_sensor.low' }), 'Batterie schwach');
  assert.equal(said(SAMPLE['device.battery_critical']), 'Batterie 6 %');
  assert.equal(reasonText(SAMPLE['device.flaky'], ctx('en')), 'unstable: 4 short outages in 24 h (7 min)');
});

test('regulation sentences: delta in K with sign, window duration, last-reached note, heat tips', () => {
  const de = ctx('de');
  // #186: the statement first, the number after it – the one line on top keeps what matters
  assert.equal(reasonText(SAMPLE['regulation.ok'], de), 'Regelung hält den Sollwert · +0,3 K Regelabweichung');
  assert.equal(reasonText(SAMPLE['regulation.correcting'], de), 'Heizung regelt nach · −1,5 K Regelabweichung · Sollwert zuletzt erreicht vor 3 Stunden');
  assert.equal(reasonText(SAMPLE['regulation.window_open'], de), 'Fenster seit 12 min offen (Name(binary_sensor.f)) – Heizung ruht');
  assert.equal(reasonText(SAMPLE['regulation.window_setback'], de), 'Fenster seit 2 h offen (Name(binary_sensor.f)) – Sollwert abgesenkt, Heizung ruht');
  assert.equal(reasonText(SAMPLE['regulation.stuck'], de), 'Erreicht den Sollwert seit 24 h nicht – Heizkurve, Vorlauf oder Ventil prüfen · −1,5 K Regelabweichung · Sollwert im Zeitraum nie erreicht');
  assert.equal(reasonText(SAMPLE['regulation.heat'], de), 'Warm (27,0°) – tagsüber verschatten, jetzt lüften – draußen ist es kühler, Kühlen möglich');
  assert.equal(reasonText({ code: 'regulation.heat', severity: 'warn', values: { temp: 27, tips: 'shade,air_from', air_from: 0 } }, { ...de, time: () => '22:00' }), 'Warm (27,0°) – tagsüber verschatten, ab 22:00 lüften');
  assert.equal(reasonText({ code: 'regulation.heat', severity: 'warn', values: { temp: 27, tips: '' } }, de), 'Warm (27,0°)');
  assert.equal(reasonText(SAMPLE['regulation.window_long'], de), 'Fenster seit 25 min offen (Name(binary_sensor.f)) – der Raum kühlt aus, Stoßlüften 3–5 min reicht');
});

test('air, humidity, mould, cold, safety sentences', () => {
  const de = ctx('de');
  assert.equal(reasonText(SAMPLE['air.bad'], de), 'CO₂ 2400 ppm seit über 15 min – Luft schlecht, jetzt lüften');
  assert.equal(reasonText(SAMPLE['climate.humidity_dry'], de), 'Luftfeuchte 33 % – zu trocken (unter 35 %)');
  assert.equal(reasonText(SAMPLE['climate.humidity_high'], de), 'Luftfeuchte 62 % – etwas feucht (über 60 %), Schimmelrisiko gering');
  assert.equal(reasonText(SAMPLE['cold.not_holding'], de), 'Kühlschrank: 9,4 °C – hält den Sollwert 8 °C nicht (Tür offen oder Kühlung prüfen)');
  assert.equal(reasonText(SAMPLE['cold.setpoint_high'], de), 'Kühlschrank: Sollwert 8 °C – empfohlen höchstens 7 °C');
  assert.equal(reasonText(SAMPLE['climate.mould_high'], de), 'Schimmelrisiko hoch');
  assert.equal(reasonText(SAMPLE['cold.too_warm'], de), 'Kühlschrank: wärmer als empfohlen (max. 7 °C)');
  assert.equal(reasonText(SAMPLE['cold.colder_than_needed'], de), 'Name(climate.gefrier): kälter als nötig – −18 °C reichen');
  assert.equal(reasonText(SAMPLE['safety.carbon_monoxide'], de), 'Kohlenmonoxid');
  assert.equal(reasonText(SAMPLE['safety.moisture'], ctx('en')), 'Water');
});

test('colours with a rule behind them: own rule (threshold / state / other entity), duty cycle, deviation, signal', () => {
  const de = { ...ctx('de'), num: (n: number, d = 0) => n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }), state: (_e: string, s: string) => (s === 'charge' ? 'Laden' : s === 'on' ? 'Offen' : s) };
  // #186: the fact first, the rule in brackets
  assert.equal(reasonText(SAMPLE['rule.color'], de), 'Name(sensor.haus) 3.450 W – ab 3.000 W gelb (Farbregel)');
  assert.equal(reasonText({ code: 'rule.color', severity: 'crit', entity: 'sensor.x', values: { how: 'step', from: 0.5, value: 0.75 } }, de), 'Name(sensor.x) 0,75 – ab 0,5 rot (Farbregel)');
  assert.equal(reasonText({ code: 'rule.color', severity: 'crit', entity: 'sensor.akku', values: { how: 'step', from: 0, to: 20, lowest: 1, value: 8, unit: '%' } }, de), 'Name(sensor.akku) 8 % – unter 20 % rot (Farbregel)');
  assert.equal(reasonText({ code: 'rule.color', severity: 'warn', entity: 'sensor.haus', values: { how: 'step', from: 3000, to: 5000, value: 3450, unit: 'W' } }, de), 'Name(sensor.haus) 3.450 W – 3.000–5.000 W gelb (Farbregel)');
  assert.equal(reasonText({ code: 'rule.color', severity: 'warn', entity: 'switch.x', values: { how: 'state', state: 'on' } }, de), 'Name(switch.x): Offen (Farbregel)');
  assert.equal(reasonText({ code: 'rule.color', severity: 'crit', entity: 'sensor.akku', values: { how: 'state', state: 'charge', source: 'sensor.modus' } }, de), 'Name(sensor.modus): Laden (Farbregel)');
  assert.equal(reasonText(SAMPLE['duty.warn'], de), 'Funkbudget (Duty Cycle) 85 % – ab 100 % sendet das Gerät vorübergehend nicht mehr');
  assert.equal(reasonText(SAMPLE['deviation.warn'], de), 'Name(climate.kuehl): 2,6 K über dem Sollwert');
  assert.equal(reasonText(SAMPLE['deviation.crit'], de), 'Kühlschrank: 4,2 K über dem Sollwert');
  assert.equal(reasonText(SAMPLE['signal.on'], de), 'Name(binary_sensor.tuer): Offen');
  assert.equal(reasonText(SAMPLE['rule.color'], ctx('en')), 'Name(sensor.haus) 3450 W – yellow from 3000 W (colour rule)');
});

test('°F (#202): differences shown in °F, fixed limits converted, own units kept', () => {
  const f = { ...ctx('de'), tempUnit: '°F' };
  const en = { ...ctx('en'), tempUnit: '°F' };
  // K inside, °F outside: −1.5 K = −2.7 °F
  assert.equal(reasonText({ code: 'regulation.correcting', severity: 'warn', values: { delta: -1.5 } }, f), 'Heizung regelt nach · −2,7 °F Regelabweichung');
  assert.equal(reasonText({ code: 'regulation.ok', severity: 'ok', values: { delta: 0.3 } }, en), 'Controller holds the setpoint · +0.5 °F deviation');
  assert.equal(reasonText({ code: 'deviation.warn', severity: 'warn', entity: 'climate.kuehl', values: { delta: 2 } }, f), 'Name(climate.kuehl): 3,6 °F über dem Sollwert');
  assert.equal(reasonText({ code: 'deviation.warn', severity: 'warn', entity: 'sensor.x', values: { delta: 10, unit: '%' } }, f), 'Name(sensor.x): 10,0 % über dem Sollwert');
  // BfR 7 °C / 5 °C / −18 °C → 45 / 41 / 0 °F, 6 % per K ≈ 3 % per °F
  assert.equal(reasonText(SAMPLE['cold.too_warm'], f), 'Kühlschrank: wärmer als empfohlen (max. 45 °F)');
  assert.equal(reasonText(SAMPLE['cold.colder_than_needed'], f), 'Name(climate.gefrier): kälter als nötig – 0 °F reichen');
  assert.equal(reasonText({ code: 'cold.colder_than_needed', severity: 'info', entity: 'climate.k', values: { kind: 'fridge' } }, f), 'Name(climate.k): kälter als nötig – jedes Grad weniger kostet rund 3 % mehr Strom');
  assert.equal(reasonText({ code: 'cold.not_holding', severity: 'warn', entity: 'climate.k', values: { kind: 'fridge', temp: 42.5, target: 39 } }, f), 'Name(climate.k): 42,5 °F – hält den Sollwert 39 °F nicht (Tür offen oder Kühlung prüfen)');
  // °C as before
  assert.equal(reasonText({ code: 'cold.colder_than_needed', severity: 'info', entity: 'climate.k', values: { kind: 'fridge' } }, ctx('de')), 'Name(climate.k): kälter als nötig – jedes Grad weniger kostet rund 6 % mehr Strom');
});

test('#209: one short outage in the singular; a service down with its time and the own limits', () => {
  const de = { ...ctx('de'), clock: () => '23:10' };
  assert.equal(reasonText({ code: 'device.flaky', severity: 'warn', values: { outages: 1, down_min: 15 } }, de), 'instabil: 1 kurzer Ausfall in 24 h (15 min)');
  assert.equal(reasonText({ code: 'device.flaky', severity: 'warn', values: { outages: 4, down_min: 9 } }, de), 'instabil: 4 kurze Ausfälle in 24 h (9 min)');
  assert.equal(reasonText({ code: 'device.service_down', severity: 'info', since: 1 }, de), 'Dienst nicht erreichbar seit 23:10');
  assert.equal(reasonText({ code: 'device.service_down', severity: 'info' }, de), 'Dienst nicht erreichbar');
  assert.equal(reasonText({ code: 'device.service_down', severity: 'info', since: 1, values: { own_limits: 1 } }, de), 'Dienst nicht erreichbar seit 23:10 – eigene Grenzen aktiv');
  assert.equal(reasonText({ code: 'device.service_down', severity: 'info', since: 1, values: { own_limits: 1 } }, { ...ctx('en'), clock: () => '11:10 PM' }), 'Service unreachable since 11:10 PM – own limits in use');
});

test('every code has an example here and a text in de and en (never the raw key)', () => {
  for (const code of REASON_CODES) {
    const r = SAMPLE[code];
    assert.ok(r, `no example for ${code}`);
    for (const lang of ['de', 'en']) {
      const s = reasonText(r, ctx(lang));
      assert.ok(s && !s.startsWith('reason.'), `${code} (${lang}): ${s}`);
    }
  }
});

test('every code is listed in docs/reasons.md (internal docs – skipped in the public mirror)', () => {
  if (!existsSync('docs/reasons.md')) return;
  const doc = readFileSync('docs/reasons.md', 'utf8');
  for (const code of REASON_CODES) assert.ok(doc.includes(`\`${code}\``), `${code} missing in docs/reasons.md`);
});

test('severity order: crit > warn > info > paused > ok', () => {
  assert.equal(worstSeverity([]), 'ok');
  assert.equal(worstSeverity(['info', 'paused']), 'info');
  assert.equal(worstSeverity(['paused', 'ok']), 'paused');
  assert.equal(worstSeverity(['warn', 'crit', 'info']), 'crit');
});

test('line under the header values (#193): short forms where the sentence is long, else up to the numbers', () => {
  const de = ctx('de');
  assert.equal(reasonLine({ code: 'regulation.cold_idle', severity: 'crit', values: { delta: -1.5 } }, de), 'Zu kalt – Heizung heizt nicht');
  assert.equal(reasonLine({ code: 'regulation.correcting', severity: 'warn', values: { delta: -0.8 } }, de), 'Heizung regelt nach');
  assert.equal(reasonLine({ code: 'regulation.window_long', severity: 'warn', entity: 'binary_sensor.f', values: { open_min: 35, airing: 5 } }, de), 'Fenster seit 35 min offen – kühlt aus');
  assert.equal(reasonLine(SAMPLE['climate.frost_pipes'], de), 'Frostgefahr – Leitungen schützen');
  assert.equal(reasonText(SAMPLE['climate.frost_pipes'], de), 'Frostgefahr: 2,4 °C – Wasserleitungen können einfrieren');
  assert.equal(reasonLine(SAMPLE['climate.temp_low'], de), 'Zu kühl: 16,5 °C – Komfort ab 20,0 °C');
  assert.equal(reasonLine({ code: 'climate.humidity_dry', severity: 'crit', values: { value: 24, lo: 40, hi: 60, dry: 35 } }, de), 'Zu trocken (24 %)');
  assert.equal(reasonLine({ code: 'regulation.heat', severity: 'crit', values: { temp: 31.2, tips: 'shade' } }, de), 'Hitze (31,2°) – tagsüber verschatten');
  assert.equal(reasonLine(SAMPLE['climate.frost_pipes'], ctx('en')), 'Frost risk – protect the pipes');
});

test('outdoor sentences (#194): value with unit, "ab" the hour it starts, the warning until it ends', () => {
  const de = { ...ctx('de'), time: (ms: number) => `${new Date(ms).getUTCHours()} Uhr` };
  assert.equal(reasonText(SAMPLE['weather.warning'], de), 'Amtliche WARNUNG vor STURMBÖEN – bis 17 Uhr');
  assert.equal(reasonLine(SAMPLE['weather.warning'], de), 'Amtliche WARNUNG vor STURMBÖEN');
  assert.equal(reasonText(SAMPLE['weather.gusts'], de), 'Böen bis 72 km/h ab 14 Uhr – lose Dinge sichern');
  assert.equal(reasonLine(SAMPLE['weather.gusts'], de), 'Böen bis 72 km/h ab 14 Uhr');
  assert.equal(reasonText(SAMPLE['weather.heavy_rain'], de), 'Starkregen bis 27,5 mm/h');
  assert.equal(reasonLine(SAMPLE['weather.ice'], de), 'Glätte möglich');
  assert.equal(reasonText(SAMPLE['weather.frost_tonight'], de), 'Frost ab 21 Uhr bis -2,0 °C – Pflanzen schützen');
  assert.equal(reasonText(SAMPLE['weather.uv'], de), 'UV-Index 6 – Sonnenschutz');
  assert.equal(reasonText(SAMPLE['weather.rain_soon'], de), 'Regen ab 14 Uhr – Polster rein');
  assert.equal(reasonText({ code: 'weather.rain_soon', severity: 'info', values: {} }, de), 'Regen in Kürze – Polster rein');
});
