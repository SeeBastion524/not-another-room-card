// C1a (#181): every yellow and red has a sentence – and the detail window says it: one line on top (the most important
// yellow/red reason, "+n"), a "Messages" tab only when there is something (the window's reasons, then per device).
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { AnotherRoomCard } from '../src/cards/room-card.js';
import { ArcDetailSheet } from '../src/sheet/detail-sheet.js';
import { hassOf, type Fixture } from './harness.js';

type Any = Record<string, any>;
const NOW = Date.parse('2026-12-14T12:00:00.000Z');

const f: Fixture = {
  meta: { name: 'messages', source: 'constructed', now: new Date(NOW).toISOString() },
  areas: {},
  devices: { wz: { id: 'wz', name: 'Thermostat Wohnzimmer' }, kuehl: { id: 'kuehl', name: 'Kühlschrank' } },
  entities: {
    'climate.wz': { device_id: 'wz', platform: 'zha' },
    'sensor.wz_battery': { device_id: 'wz', platform: 'zha', entity_category: 'diagnostic' },
    'climate.kuehl': { device_id: 'kuehl', platform: 'x' },
  },
  states: {
    'climate.wz': { state: 'heat', attributes: { friendly_name: 'Thermostat Wohnzimmer', current_temperature: 19.5, temperature: 21, hvac_action: 'idle', hvac_modes: ['off', 'heat'] } },
    'sensor.wz_battery': { state: '8', attributes: { device_class: 'battery', unit_of_measurement: '%', friendly_name: 'Thermostat Wohnzimmer Batterie' } },
    'sensor.akku': { state: '60', attributes: { unit_of_measurement: '%', friendly_name: 'Akku' } },
    'sensor.modus': { state: 'fault', attributes: { friendly_name: 'Modus' } },
    'sensor.haus_leistung': { state: '3450', attributes: { unit_of_measurement: 'W', friendly_name: 'Hausverbrauch' } },
    'sensor.pv': { state: '1200', attributes: { unit_of_measurement: 'W', friendly_name: 'PV' } },
    'sensor.hmip_duty_cycle': { state: '85', attributes: { unit_of_measurement: '%', friendly_name: 'Duty Cycle' } },
    'climate.kuehl': { state: 'cool', attributes: { friendly_name: 'Kühlschrank', current_temperature: 6.6, temperature: 4, max_temp: 10, hvac_modes: ['cool', 'off'] } },
    'binary_sensor.kuehl_tuer': { state: 'on', attributes: { device_class: 'door', friendly_name: 'Kühlschranktür' } },
  },
  cards: [
    {
      type: 'custom:not-another-room-card',
      name: 'Wohnzimmer',
      season: 'heating',
      outdoor: false,
      header: [{ channels: [{ climate: 'climate.wz' }] }, { entity: 'sensor.akku', color: { entity: 'sensor.modus', state: { fault: 'crit' } } }],
      elements: [
        { entity: 'sensor.haus_leistung', color: { steps: [{ from: 0, color: 'ok' }, { from: 3000, color: 'warn' }] } },
        'sensor.hmip_duty_cycle',
        { channels: [{ climate: 'climate.kuehl' }], deviation_semantics: 'limit', signals: ['binary_sensor.kuehl_tuer'], name: 'Kühlschrank' },
        { entity: 'sensor.pv', color: { steps: [{ from: 1, color: 'sun' }] } },
      ],
    },
  ],
};

function room(): Any {
  const c: Any = new AnotherRoomCard();
  c.setConfig(f.cards[0]);
  c.hass = hassOf(f);
  c._syncRegistry?.();
  c._resolveOutdoor?.();
  return c;
}
const el = (c: Any, entity: string): Any => c._model.elements.find((e: Any) => e.entity === entity || e.channels?.[0]?.climate === entity);
const said = (c: Any, rs: Any[] = []): string[] => rs.map((r) => c._reasonText(r));

/** a template as plain markup with every value filled in, and its visible text */
function flat(v: unknown): string {
  if (v === null || v === undefined || typeof v === 'symbol' || typeof v === 'boolean' || typeof v === 'function') return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (Array.isArray(v)) return v.map(flat).join('');
  const t = v as Any;
  if (Array.isArray(t.strings) && Array.isArray(t.values)) return t.strings.map((s: string, i: number) => s + (i < t.values.length ? flat(t.values[i]) : '')).join('');
  return '';
}
const text = (v: unknown): string => flat(v).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

function sheetFor(c: Any, req: Any, tab = 'control'): Any {
  const s: Any = Object.create(ArcDetailSheet.prototype);
  Object.defineProperty(s, 'hass', { value: c.hass, writable: true });
  Object.defineProperty(s, 'req', { value: req, writable: true });
  Object.defineProperty(s, '_tab', { value: tab, writable: true });
  s._pending = new Map();
  return s;
}

function clock(name: string, fn: () => void): void {
  test(name, () => {
    mock.timers.enable({ apis: ['Date'], now: NOW });
    try {
      fn();
    } finally {
      mock.timers.reset();
    }
  });
}

clock('circles: own rule and duty cycle explain their yellow – information colours stay silent', () => {
  const c = room();
  assert.deepEqual(said(c, c._elementRequest(el(c, 'sensor.haus_leistung')).reasons), ['Hausverbrauch 3.450 W – ab 3.000 W gelb (Farbregel)']);
  assert.deepEqual(said(c, c._elementRequest(el(c, 'sensor.hmip_duty_cycle')).reasons), ['Funkbudget (Duty Cycle) 85 % – ab 100 % sendet das Gerät vorübergehend nicht mehr']);
  assert.equal(c._elementRequest(el(c, 'sensor.pv')).reasons, undefined, 'sun yellow is information');
});

clock('climate circle: too far above the setpoint and an active signal', () => {
  const c = room();
  assert.deepEqual(said(c, c._channelReasons(el(c, 'climate.kuehl'))), ['Kühlschrank: 2,6 K über dem Sollwert', 'Kühlschranktür offen']);
});

clock('header: traffic light and an own rule on another entity', () => {
  const c = room();
  const rs = c._headerSheet('control').reasons;
  const t = said(c, rs.filter((r: Any) => r.severity !== 'ok'));
  assert.ok(t.includes('Zu kalt, die Heizung heizt nicht (Heizsaison) · −1,5 K Regelabweichung'));
  assert.ok(t.includes('Modus: fault (Farbregel)'));
});

clock('detail window: one line on top, a messages tab with a dot, the device reasons below its name', () => {
  const c = room();
  const req = c._headerSheet('control');
  const s = sheetFor(c, req);
  const m = s._messages();
  assert.equal(m.top.severity, 'crit');
  assert.equal(m.top.text, 'Zu kalt, die Heizung heizt nicht (Heizsaison) · −1,5 K Regelabweichung', 'red, and the window’s own before the devices’');
  assert.ok(s._facets().includes('messages'));
  const view = flat(s.render());
  assert.match(view, /class="why crit"/);
  assert.match(view, /class="tdot crit"/);
  assert.ok(text(s.render()).includes('+'), 'more messages');
  // the red traffic-light sentence is on top – not a second time under "Bedienen"
  assert.equal(text(s.render()).split('Zu kalt, die Heizung heizt nicht').length - 1, 1);
  s._tab = 'messages';
  // on the messages tab the line on top would only repeat the first message: gone, in every detail window (test round 0.9.6)
  assert.ok(!/class="why /.test(flat(s.render())), 'no line on top');
  const list = text(s._renderMessages(s._messages()));
  assert.ok(list.includes('Modus: fault (Farbregel)'));
  assert.ok(list.includes('Thermostat Wohnzimmer') && list.includes('Batterie 8 %'), 'device reasons under the device');
});

clock('detail window: all fine – no line, no messages tab; the green traffic light stays under "Bedienen"', () => {
  const ok: Fixture = JSON.parse(JSON.stringify(f));
  ok.states['climate.wz'].attributes.current_temperature = 21.2;
  ok.states['sensor.wz_battery'].state = '80';
  const c: Any = new AnotherRoomCard();
  c.setConfig({ ...f.cards[0], header: [{ channels: [{ climate: 'climate.wz' }] }], elements: [] });
  c.hass = hassOf(ok);
  c._syncRegistry?.();
  const s = sheetFor(c, c._headerSheet('control'));
  assert.equal(s._messages().top, undefined);
  assert.ok(!s._facets().includes('messages'));
  const view = text(s.render());
  assert.ok(view.includes('Regelung hält den Sollwert'), 'green line stays');
  assert.ok(!view.includes('Meldungen'));
});

clock('C1b device footer: battery when known (coloured when low), the gateway when it is the cause', () => {
  const g: Fixture = JSON.parse(JSON.stringify(f));
  g.devices!.bridge = { id: 'bridge', name: 'Zigbee Bridge' };
  g.devices!.lampe = { id: 'lampe', name: 'Stehlampe', via_device_id: 'bridge' };
  g.entities!['binary_sensor.bridge_connection'] = { device_id: 'bridge', platform: 'mqtt', entity_category: 'diagnostic' };
  g.entities!['light.stehlampe'] = { device_id: 'lampe', platform: 'mqtt' };
  g.states['binary_sensor.bridge_connection'] = { state: 'off', attributes: { device_class: 'connectivity', friendly_name: 'Bridge Verbindung' } };
  g.states['light.stehlampe'] = { state: 'unavailable', attributes: { friendly_name: 'Stehlampe' } };
  const c: Any = new AnotherRoomCard();
  c.setConfig({ ...f.cards[0], elements: ['light.stehlampe'] });
  c.hass = hassOf(g);
  c._syncRegistry?.();
  const req = c._headerSheet('control');
  const s = sheetFor(c, { ...req, entities: ['climate.wz', 'light.stehlampe'] });
  const foot = flat(s._renderDeviceFooter(s.req, s._involved()));
  assert.match(foot, /class="dvb low"/);
  assert.ok(text(foot).includes('8 %'));
  assert.ok(text(foot).includes('über Zigbee Bridge – offline'));
  // the gateway cause also in the messages
  assert.ok(text(s._renderMessages(s._messages())).includes('nicht erreichbar – Gateway Zigbee Bridge offline'));
});

// ---------- test round 0.9.6 ----------

clock('window circle without an own look: open = highlighted, longer than the airing limit in the heating season = yellow with its sentence', () => {
  const w: Fixture = JSON.parse(JSON.stringify(f));
  const opened = (min: number): void => {
    w.states['binary_sensor.fenster'] = {
      state: 'on',
      last_changed: new Date(NOW - min * 60_000).toISOString(),
      attributes: { device_class: 'window', friendly_name: 'Fenster Bad' },
    } as Any;
  };
  const card = (extra: Any = {}): Any => {
    const c: Any = new AnotherRoomCard();
    c.setConfig({ ...f.cards[0], elements: [{ entity: 'binary_sensor.fenster', name: 'Fenster', ...extra }] });
    c.hass = hassOf(w);
    c._syncRegistry?.();
    return c;
  };
  // no outdoor value: twice the shock ventilation = 30 min
  opened(20);
  let c = card();
  const e = (cc: Any): Any => el(cc, 'binary_sensor.fenster');
  assert.equal(c._elColor(e(c), c.hass.states['binary_sensor.fenster']), undefined, 'open, but fine: the plain active look');
  assert.equal(c._elementRequest(e(c)).reasons, undefined);
  opened(31);
  c = card();
  assert.equal(c._elColor(e(c), c.hass.states['binary_sensor.fenster']), 'warn');
  assert.deepEqual(said(c, c._elementRequest(e(c)).reasons), ['Fenster seit 31 min offen – der Raum kühlt aus']);
  // with an outdoor value the sentence says how long shock ventilation takes – the room's traffic light has that test
  // an own colour rule wins – the user decides
  c = card({ color: { state: { on: 'active' } } });
  assert.equal(c._elColor(e(c), c.hass.states['binary_sensor.fenster']), 'active');
  // summer: open windows are normal
  c = card();
  c._model.season = 'summer';
  assert.equal(c._elColor(e(c), c.hass.states['binary_sensor.fenster']), undefined);
});

clock('a cold room without thermostat (#193): frost and comfort range stay in "Meldungen" beside the humidity box, red first', () => {
  const k: Fixture = JSON.parse(JSON.stringify(f));
  k.states['sensor.keller_t'] = { state: '4.1', attributes: { unit_of_measurement: '°C', device_class: 'temperature', friendly_name: 'Keller Temperatur' } };
  k.states['sensor.keller_rh'] = { state: '69', attributes: { unit_of_measurement: '%', device_class: 'humidity', friendly_name: 'Keller Luftfeuchte' } };
  const c: Any = new AnotherRoomCard();
  c.setConfig({ type: 'custom:not-another-room-card', name: 'Keller', room_type: 'heated', season: 'heating', outdoor: false, header: ['sensor.keller_t', 'sensor.keller_rh'], elements: [] });
  c.hass = hassOf(k);
  const s = sheetFor(c, c._headerSheet('messages'), 'messages');
  const m = s._messages();
  assert.ok(s._climateInMessages(m), 'precondition: the humidity box is in the messages');
  assert.equal(s._insightTone(s.req.climate), 'warn', 'precondition: a yellow box');
  const list = text(s._renderMessages(m));
  if (process.env.RECORD) console.log(list);
  assert.match(list, /Frostgefahr: 4,1 °C/);
  assert.match(list, /Zu kühl: 4,1 °C – Komfort ab 20/);
  assert.ok(list.indexOf('Frostgefahr') < list.indexOf('Taupunkt'), 'red above the yellow box');
  assert.equal(list.split('zu feucht').length - 1, 1, 'humidity and mould only in the box');
});

clock('humidity box with a warning: in "Meldungen" in place of its one-line message, not above the history', () => {
  const k: Fixture = JSON.parse(JSON.stringify(f));
  k.states['sensor.keller_t'] = { state: '12', attributes: { unit_of_measurement: '°C', device_class: 'temperature', friendly_name: 'Keller Temperatur' } };
  k.states['sensor.keller_rh'] = { state: '88', attributes: { unit_of_measurement: '%', device_class: 'humidity', friendly_name: 'Keller Luftfeuchte' } };
  const c: Any = new AnotherRoomCard();
  c.setConfig({ ...f.cards[0], header: [], elements: [] });
  c.hass = hassOf(k);
  const climate = { temp: { entity: 'sensor.keller_t' }, rh: { entity: 'sensor.keller_rh' }, outdoor: false, unheated: true };
  const probe = sheetFor(c, { title: 'Keller', series: [], controls: [], entities: [], climate }, 'history');
  assert.notEqual(probe._insightTone(climate), 'ok', 'precondition: a humid cellar warns');
  const reason = { code: 'climate.humidity_high', severity: 'warn', entity: 'sensor.keller_rh', values: { rh: 88 } };
  const s = sheetFor(c, { title: 'Keller', series: [], controls: [], entities: [], climate, reasons: [reason] }, 'history');
  const m = s._messages();
  assert.ok(s._climateInMessages(m));
  assert.ok(!text(s.render()).includes('Taupunkt'), 'not above the history');
  const list = text(s._renderMessages(m));
  assert.ok(list.includes('Taupunkt'), 'the full box in the messages');
  assert.equal(list.split('zu feucht').length - 1, 1, 'its one-line message is not repeated');
  // all fine: the box stays where it was
  k.states['sensor.keller_rh'].state = '50';
  c.hass = hassOf(k);
  const fine = sheetFor(c, { title: 'Keller', series: [], controls: [], entities: [], climate }, 'history');
  fine.hass = c.hass;
  assert.ok(!fine._climateInMessages(fine._messages()));
});
