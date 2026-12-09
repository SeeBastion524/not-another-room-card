// What each tap opens: the detail-window requests of the Lit card, built without a browser (lit's Node build
// brings a small DOM shim). Runs in CI only – the dev environment has no lit. Guards the error class of v0.4.50
// (an option that works on one path of the card and is ignored on another).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AnotherRoomCard } from '../src/cards/room-card.js';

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

test('an element: its chart, details and valves; room_climate elements open the room climate', () => {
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
  const climate = c._elementRequest(els[1]);
  assert.ok(climate.series.some((s: Any) => s.entity === 'sensor.temp'), 'opens the header sheet');
});
