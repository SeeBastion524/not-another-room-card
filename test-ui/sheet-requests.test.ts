// What each tap opens: the detail-window requests of the Lit card, built without a browser (lit's Node build
// brings a small DOM shim). Runs in CI only – the dev environment has no lit. Guards the error class of v0.4.50
// (an option that works on one path of the card and is ignored on another).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AnotherRoomCard } from '../src/cards/room-card.js';
import { ArcDetailSheet } from '../src/sheet/detail-sheet.js';

type Any = Record<string, any>;
const st = (state: string, attributes: Any = {}) => ({ entity_id: '', state, attributes, last_changed: '', last_updated: '' });

function card(config: Any, states: Any, entities: Any = {}, devices: Any = {}): Any {
  const c = new AnotherRoomCard() as unknown as Any;
  c.hass = {
    states,
    entities: Object.fromEntries(Object.entries(entities).map(([id, dev]) => [id, { entity_id: id, device_id: dev }])),
    devices,
    areas: {},
    language: 'de',
    locale: { language: 'de' },
    formatEntityState: (s: Any, v?: string) => v ?? s.state,
    formatEntityAttributeValue: (_s: Any, _a: string, v: unknown) => String(v),
    callService: async () => undefined,
    callWS: async () => ({}),
  };
  c.setConfig({ type: 'custom:not-another-room-card', ...config });
  return c;
}

const roles = (req: Any, role: string): string[] => req.series.filter((s: Any) => s.role === role).map((s: Any) => s.entity);

test('several header values: lanes, details, tiles and controls all reach the one sheet', () => {
  const c = card(
    {
      name: 'Speicher',
      header: [
        {
          entity: 'sensor.soc',
          lanes_title: 'Bilanz',
          lanes: ['sensor.soc', { entity: 'sensor.pv1', color: 'sun' }],
          details: ['sensor.mode'],
          tiles: ['sensor.yield'],
          controls: ['select.mode', { entity: 'number.preset', when: { entity: 'select.mode', state: 'manual' } }],
        },
        { entity: 'sensor.charge', chart: false },
        { entity: 'sensor.discharge', chart: false },
      ],
    },
    {
      'sensor.soc': st('50', { unit_of_measurement: '%' }),
      'sensor.pv1': st('120', { unit_of_measurement: 'W' }),
      'sensor.charge': st('0', { unit_of_measurement: 'W' }),
      'sensor.discharge': st('0', { unit_of_measurement: 'W' }),
      'sensor.mode': st('standby', { options: ['standby', 'charge'] }),
      'sensor.yield': st('1405', { unit_of_measurement: 'kWh' }),
      'select.mode': st('smartmeter', { options: ['manual', 'smartmeter'] }),
      'number.preset': st('200', { min: 0, max: 1000, step: 10 }),
    },
    { 'sensor.soc': 'sb', 'sensor.pv1': 'sb', 'sensor.charge': 'sb', 'sensor.discharge': 'sb', 'sensor.mode': 'sb', 'sensor.yield': 'sys' },
    { sb: { id: 'sb', name: 'Solarbank' }, sys: { id: 'sys', name: 'System' } },
  );
  const req = c._headerSheet('history');
  assert.deepEqual(roles(req, 'lane'), ['sensor.soc', 'sensor.pv1']);
  const lanes = req.series.filter((s: Any) => s.role === 'lane');
  assert.ok(lanes.every((s: Any) => s.part && s.title === 'Bilanz'));
  assert.equal(lanes[1].color, 'var(--arc-color-sun)');
  // battery is a band, charge / discharge have chart: false – no line charts for them
  const lines = req.series.filter((s: Any) => ['line', 'current'].includes(s.role)).map((s: Any) => s.entity);
  assert.ok(!lines.includes('sensor.soc') && !lines.includes('sensor.charge') && !lines.includes('sensor.discharge'), lines.join());
  assert.deepEqual(roles(req, 'tile'), ['sensor.yield']);
  assert.deepEqual(roles(req, 'timeline'), ['sensor.mode']);
  assert.deepEqual(req.controls.map((x: Any) => [x.entity, x.kind, x.when?.states?.[0]]), [
    ['select.mode', 'select', undefined],
    ['number.preset', 'number', 'manual'],
  ]);
  // the storage's connection, not one for the system device of the totals
  const up = req.series.filter((s: Any) => s.role === 'uptime');
  assert.equal(up.length, 1);
  assert.ok(!up.some((s: Any) => s.entity === 'sensor.yield'));
});

test('a single header value: titled by its device, lanes under its own chart', () => {
  const c = card(
    { name: 'Photovoltaik', header: [{ entity: 'sensor.pv', lanes: ['sensor.pv1', 'sensor.pv2'] }] },
    {
      'sensor.pv': st('300', { unit_of_measurement: 'W', state_class: 'measurement' }),
      'sensor.pv1': st('150', { unit_of_measurement: 'W' }),
      'sensor.pv2': st('150', { unit_of_measurement: 'W' }),
    },
    { 'sensor.pv': 'sb', 'sensor.pv1': 'sb', 'sensor.pv2': 'sb' },
    { sb: { id: 'sb', name: 'Solarbank' } },
  );
  const req = c._headerSheet('history');
  assert.equal(req.title, 'Solarbank');
  assert.equal(req.subtitle, 'Photovoltaik');
  assert.deepEqual(roles(req, 'line'), ['sensor.pv']);
  assert.deepEqual(roles(req, 'lane'), ['sensor.pv1', 'sensor.pv2']);
});

test('room climate: one sheet with dial, valves as (non-part) bands', () => {
  const c = card(
    {
      name: 'Wohnzimmer',
      header: [{ channels: [{ climate: 'climate.wz', actuators: ['sensor.v1', 'sensor.v2'] }] }, { entity: 'climate.wz', attribute: 'current_humidity' }],
    },
    {
      'climate.wz': st('heat', { current_temperature: 20.5, temperature: 21, current_humidity: 45, hvac_action: 'heating' }),
      'sensor.v1': st('40', { unit_of_measurement: '%' }),
      'sensor.v2': st('0', { unit_of_measurement: '%' }),
    },
  );
  const req = c._headerSheet('control');
  assert.equal(req.dial, true);
  assert.ok(req.controls.some((x: Any) => x.kind === 'climate' && x.entity === 'climate.wz'));
  const lanes = req.series.filter((s: Any) => s.role === 'lane');
  assert.deepEqual(lanes.map((s: Any) => s.entity), ['sensor.v1', 'sensor.v2']);
  assert.ok(lanes.every((s: Any) => !s.part));
});

test('an element: its chart, details and valves; with room_climate just the same (#248)', () => {
  const c = card(
    {
      name: 'Technik',
      header: ['sensor.temp'],
      elements: [
        { entity: 'sensor.ctrl', details: ['binary_sensor.ctrl_cloud'], actuators: ['sensor.k1', 'sensor.k2'] },
        { entity: 'cover.vorhang', room_climate: true },
      ],
    },
    {
      'sensor.temp': st('20', { unit_of_measurement: '°C' }),
      'sensor.ctrl': st('3', { unit_of_measurement: 'W' }),
      'binary_sensor.ctrl_cloud': st('on', { device_class: 'connectivity' }),
      'sensor.k1': st('100', { unit_of_measurement: '%' }),
      'sensor.k2': st('0', { unit_of_measurement: '%' }),
      'cover.vorhang': st('open'),
    },
  );
  const els = c._model.elements;
  const req = c._elementRequest(els[0]);
  assert.ok(roles(req, 'line').includes('sensor.ctrl'));
  assert.deepEqual(roles(req, 'lane'), ['sensor.k1', 'sensor.k2']);
  assert.ok(req.series.some((s: Any) => s.entity === 'binary_sensor.ctrl_cloud'));
  const own = c._elementRequest(els[1]);
  assert.deepEqual([own.facet, own.controls.map((x: Any) => x.entity), roles(own, 'timeline')], ['control', ['cover.vorhang'], ['cover.vorhang']]);
  assert.ok(!own.series.some((s: Any) => s.entity === 'sensor.temp'), 'not the header sheet');
});

/** a bedroom with a curtain and a window that belong to the room climate (#248) */
function withCurtain(o: { header?: Any[]; curtain?: string; open?: number } = {}): Any {
  const ago = (min: number): string => new Date(Date.now() - min * 60_000).toISOString();
  const at = (s: Any, min: number): Any => ({ ...s, last_changed: ago(min), last_updated: ago(min) });
  const c = card(
    {
      name: 'Schlafzimmer',
      season: 'heating',
      header: o.header ?? [{ channels: [{ climate: 'climate.sz' }] }],
      elements: [
        { entity: 'cover.vorhang', name: 'Vorhang', room_climate: true },
        { entity: 'binary_sensor.fenster', name: 'Fenster', room_climate: true },
        { entity: 'sensor.staub', name: 'Staub', room_climate: true },
        'light.decke',
      ],
    },
    {
      'climate.sz': at(st('heat', { current_temperature: 20, temperature: 20, hvac_action: 'idle' }), 200),
      'sensor.temp': at(st('14', { unit_of_measurement: '°C', device_class: 'temperature' }), 5),
      'cover.vorhang': at(st(o.curtain ?? 'open', { device_class: 'curtain' }), 90),
      'binary_sensor.fenster': at(st(o.open ? 'on' : 'off', { device_class: 'window' }), o.open ?? 300),
      'sensor.staub': at(st('8', { unit_of_measurement: 'µg/m³' }), 5),
      'light.decke': at(st('off'), 60),
    },
    { 'climate.sz': 'd_heizung', 'sensor.temp': 'd_fuehler', 'cover.vorhang': 'd_vorhang', 'binary_sensor.fenster': 'd_fenster', 'sensor.staub': 'd_staub', 'light.decke': 'd_licht' },
    Object.fromEntries(['heizung', 'fuehler', 'vorhang', 'fenster', 'staub', 'licht'].map((n) => [`d_${n}`, { id: `d_${n}`, name: `Gerät ${n}` }])),
  );
  c._syncRegistry();
  return c;
}
const ids = (list: Any[]): string[] => list.map((x) => x.entity as string);
const codes = (req: Any): string[] => [...(req.reasons ?? []), ...req.health(req.entities).flatMap((d: Any) => d.reasons)].map((r: Any) => r.code as string);

test('#248 curtain and window have windows of their own, the room climate keeps their timelines and nothing else', () => {
  const c = withCurtain();
  const [curtain, window, dust] = c._model.elements.map((e: Any) => c._elementRequest(e));
  assert.deepEqual([curtain.title, curtain.subtitle, curtain.facet, ids(curtain.controls), curtain.entities], ['Vorhang', 'Schlafzimmer', 'control', ['cover.vorhang'], ['cover.vorhang']]);
  assert.deepEqual([roles(curtain, 'timeline'), roles(curtain, 'uptime')], [['cover.vorhang'], ['cover.vorhang']]);
  assert.deepEqual([window.title, window.facet, window.controls, roles(window, 'timeline'), roles(window, 'uptime')], ['Fenster', 'history', [], ['binary_sensor.fenster'], ['binary_sensor.fenster']]);
  assert.deepEqual([dust.title, roles(dust, 'line')], ['Staub', ['sensor.staub']]);

  const climate = c._headerSheet('control');
  assert.deepEqual([climate.title, climate.facet, ids(climate.controls), climate.entities], ['Raumklima', 'control', ['climate.sz'], ['climate.sz']]);
  const lines = climate.series.filter((s: Any) => s.role === 'timeline');
  assert.deepEqual(lines.map((s: Any) => [s.entity, s.label]), [['cover.vorhang', 'Vorhang'], ['binary_sensor.fenster', 'Fenster']]);
  // a number gets a chart of its own, not one shared with the temperature
  const own = climate.series.find((s: Any) => s.entity === 'sensor.staub');
  assert.equal(climate.series.filter((s: Any) => s.group === own.group).length, 1);
});

test('#248 a room without heating: nothing to control in its window, the curtain only on the time axis', () => {
  const c = withCurtain({ header: [{ entity: 'sensor.temp' }] });
  const req = c._headerSheet('control');
  assert.deepEqual([req.facet, req.controls, req.entities], ['history', [], ['sensor.temp']]);
  assert.deepEqual([roles(req, 'timeline'), roles(req, 'uptime')], [['cover.vorhang', 'binary_sensor.fenster'], ['sensor.temp']]);
});

test('#248 messages: the curtain speaks in its own window; a window open too long there and in the room climate', () => {
  const gone = withCurtain({ curtain: 'unavailable' });
  assert.ok(codes(gone._elementRequest(gone._model.elements[0])).includes('device.unavailable'));
  assert.deepEqual(codes(gone._headerSheet('messages')).filter((x) => x.startsWith('device.')), []);
  const why = gone._collectReasons().find((r: Any) => r.code === 'device.unavailable');
  assert.equal(why.device, 'd_vorhang');
  // the incident card opens the same window as the circle
  assert.deepEqual([ids(gone.incidentSheet(why).controls), gone.incidentSheet(why).entities], [['cover.vorhang'], ['cover.vorhang']]);

  const open = withCurtain({ open: 120 });
  const said = (req: Any): string[] => codes(req).filter((x) => /window/.test(x));
  assert.deepEqual(said(open._elementRequest(open._model.elements[1])), ['regulation.window_long']);
  assert.deepEqual(said(open._headerSheet('messages')), ['regulation.window_long']);
  assert.deepEqual(said(open._elementRequest(open._model.elements[0])), []);
  assert.equal(open.incidentSheet({ code: 'regulation.window_long', severity: 'warn', entity: 'binary_sensor.fenster' }).title, 'Raumklima');
});

test('room climate: window contacts as timelines, doors and duplicates left out (#147)', () => {
  const c = card(
    {
      name: 'Schlafzimmer',
      header: [{ channels: [{ climate: 'climate.sz' }] }],
      windows: ['binary_sensor.fenster', 'binary_sensor.tuer'],
      elements: ['binary_sensor.fenster2', { entity: 'binary_sensor.fenster3', room_climate: true }],
    },
    {
      'climate.sz': st('heat', { current_temperature: 20, temperature: 20 }),
      'binary_sensor.fenster': st('off', { device_class: 'window' }),
      'binary_sensor.tuer': st('on', { device_class: 'door' }),
      'binary_sensor.fenster2': st('on', { device_class: 'window' }),
      'binary_sensor.fenster3': st('off', { device_class: 'window' }),
    },
  );
  const req = c._headerSheet('history');
  const tl = roles(req, 'timeline');
  assert.deepEqual([...tl].sort(), ['binary_sensor.fenster', 'binary_sensor.fenster2', 'binary_sensor.fenster3']);
  assert.ok(!roles(req, 'uptime').some((e) => e.startsWith('binary_sensor.fenster')));
});

test('header show: active – exclusive values only while active, the first always (#144)', () => {
  const steps = { steps: [{ from: 0, color: 'neutral' }, { from: 1, color: 'cold' }] };
  const c = card(
    {
      name: 'Smart Meter',
      header: [
        'sensor.bedarf',
        { entity: 'sensor.bezug', show: 'active', color: steps },
        { entity: 'sensor.einspeisung', show: 'active', color: steps },
        { entity: 'sensor.laden', show: 'active' },
        { entity: 'sensor.weg', show: 'active' },
      ],
    },
    {
      'sensor.bedarf': st('0', { unit_of_measurement: 'W' }),
      'sensor.bezug': st('347', { unit_of_measurement: 'W' }),
      'sensor.einspeisung': st('0.6', { unit_of_measurement: 'W' }),
      'sensor.laden': st('0', { unit_of_measurement: 'W' }),
      'sensor.weg': st('unavailable'),
    },
  );
  assert.deepEqual(
    c._shownHeader().map((h: Any) => h.entity),
    ['sensor.bedarf', 'sensor.bezug', 'sensor.weg'],
  );
});

test('summer: airing advice instead of mould risk, from the hourly forecast; hints switch it off (#137)', async () => {
  const forecast = Array.from({ length: 30 }, (_, i) => ({ datetime: new Date(Date.now() + i * 3_600_000).toISOString(), temperature: 12 }));
  const states = {
    'climate.sz': st('heat', { current_temperature: 24, temperature: 20, current_humidity: 50 }),
    'weather.sommer': st('sunny', { temperature: 12, humidity: 60 }),
  };
  const cfg = {
    name: 'Schlafzimmer',
    season: 'summer',
    outdoor: 'weather.sommer',
    header: [{ channels: [{ climate: 'climate.sz' }] }, { entity: 'climate.sz', attribute: 'current_humidity' }],
  };
  const c = card(cfg, states);
  let calls = 0;
  c.hass.callWS = async (msg: Any) => {
    calls++;
    assert.equal(msg.service, 'get_forecasts');
    return { response: { 'weather.sommer': { forecast } } };
  };
  c._insightLine(); // starts loading the forecast
  await new Promise((r) => setTimeout(r, 10));
  const line = c._insightLine();
  const flat = (v: unknown): string =>
    v === null || v === undefined || typeof v !== 'object' ? (typeof v === 'string' || typeof v === 'number' ? String(v) : '') : Array.isArray(v) ? v.map(flat).join('') : ((v as Any).values ?? []).map(flat).join('');
  const text = flat(line);
  assert.match(text, /Jetzt lüften/);
  assert.ok(!text.includes('Schimmel'));
  c._insightLine();
  assert.equal(calls, 1, 'shared cache – no second request');
  // only the mould risk allowed: in summer the line stays empty
  const quiet = card({ ...cfg, hints: ['mould'] }, states);
  assert.equal(typeof quiet._insightLine(), 'symbol'); // lit's nothing
});

test('summer: pollen kinds with the highest level from amber on, short names; nothing in heating season (#137)', () => {
  const states = {
    'climate.wz': st('heat', { current_temperature: 21, temperature: 21, current_humidity: 50 }),
    'sensor.pollenflug_graeser_50': st('2', { friendly_name: 'Pollenflug Gräser 50', state_tomorrow: 2.5 }),
    'sensor.pollenflug_roggen_50': st('1', { friendly_name: 'Pollenflug Roggen 50', state_tomorrow: 2.5 }),
    'sensor.pollenflug_birke_50': st('1', { friendly_name: 'Pollenflug Birke 50', state_tomorrow: 1 }),
  };
  const cfg = {
    name: 'Wohnzimmer',
    season: 'summer',
    outdoor: false,
    header: [{ channels: [{ climate: 'climate.wz' }] }],
    pollen: ['sensor.pollenflug_graeser_50', 'sensor.pollenflug_roggen_50', 'sensor.pollenflug_birke_50'],
  };
  const c = card(cfg, states);
  const row = c._pollen();
  const chips = row.values[0] as Any[];
  assert.equal(chips.length, 2);
  assert.deepEqual(chips.map((t: Any) => t.values[3]), ['Gräser', 'Roggen']);
  assert.ok(chips.every((t: Any) => t.values[0] === 'warn'));
  // heating season: no pollen in the line
  const winter = card({ ...cfg, season: 'heating' }, states);
  assert.equal(typeof winter._insightLine(), 'symbol');
  // hints without pollen: nothing either
  assert.equal(typeof card({ ...cfg, hints: ['airing'] }, states)._insightLine(), 'symbol');
});

test('detail window: chart head says "unavailable" when the main entity is offline (#158)', () => {
  // the method only needs hass – call it on a plain object (no element set-up)
  const offline = (ArcDetailSheet.prototype as Any)._offline;
  const sheet: Any = { _offline: offline };
  sheet.hass = {
    states: {
      'climate.fridge': st('unavailable'),
      'climate.freezer': st('cool', { current_temperature: -18 }),
    },
    language: 'de',
    locale: { language: 'de' },
  };
  assert.equal(sheet._offline({ entity: 'climate.fridge', attribute: 'current_temperature' }), true);
  assert.equal(sheet._offline({ entity: 'climate.freezer', attribute: 'current_temperature' }), false);
  assert.equal(sheet._offline({ entity: 'climate.gone' }), true);
  // derived lines (computed abs. humidity) are judged by their sources, not here
  assert.equal(sheet._offline({ entity: 'climate.fridge', derive: { kind: 'abs_humidity' } }), false);
});
