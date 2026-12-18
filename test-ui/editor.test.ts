// #225: the editor is the way to a first good card – a thermostat becomes a channel, the card's own checks show in
// the editor, the way on to YAML is named.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AnotherRoomCard } from '../src/cards/room-card.js';
import { NotAnotherDeviceCard } from '../src/cards/device-card.js';
import { NotAnotherRoomCardEditor } from '../src/editor/editor.js';
import { type Any, flat, hassOf } from './helpers.js';

if (!customElements.get('not-another-room-card')) customElements.define('not-another-room-card', AnotherRoomCard);
if (!customElements.get('not-another-device-card')) customElements.define('not-another-device-card', NotAnotherDeviceCard);

function editor(config: Any, o: { kind?: 'room' | 'device'; lang?: 'de' | 'en' } = {}): Any {
  const hass = hassOf(
    {
      'climate.wz': { state: 'heat', attributes: { friendly_name: 'Wohnzimmer', current_temperature: 21, temperature: 21 } },
      'sensor.rh': { state: '48', attributes: { device_class: 'humidity', unit_of_measurement: '%', friendly_name: 'Feuchte' } },
      'switch.licht': { state: 'on', attributes: { friendly_name: 'Licht' } },
    },
    { language: o.lang },
  );
  hass.entities = { 'switch.licht': { entity_id: 'switch.licht', device_id: 'licht', platform: 'shelly' } };
  hass.devices = { licht: { id: 'licht', name: 'Licht' } };
  const ed: Any = new NotAnotherRoomCardEditor();
  if (o.kind) ed.kind = o.kind;
  ed.hass = hass;
  ed.setConfig(config);
  // HA listens for config-changed; here the editor keeps the result itself
  ed.dispatchEvent = () => true;
  return ed;
}
const add = (ed: Any, key: string, id: string): void => ed._add(key, { stopPropagation() {}, detail: { value: id }, target: {} });

test('#225 F1: a thermostat added as header value becomes a channel – other entities stay plain', () => {
  const ed = editor({ type: 'custom:not-another-room-card', name: 'Wohnzimmer' });
  add(ed, 'header', 'climate.wz');
  add(ed, 'header', 'sensor.rh');
  add(ed, 'elements', 'climate.wz');
  assert.deepEqual(ed._config.header, [{ channels: [{ climate: 'climate.wz' }] }, 'sensor.rh']);
  assert.deepEqual(ed._config.elements, [{ entity: 'climate.wz' }], 'a circle stays a circle');
  // and the card takes it as one: setpoint, regulation light, climate window
  const card: Any = new AnotherRoomCard();
  card.setConfig(ed._config);
  assert.equal(card._model.header[0].kind, 'channel');
  assert.deepEqual(card._model.issues, []);
});

test('#225 F6: the card\'s own checks show in the editor – unknown values, a wrong link, a missing entity', () => {
  const ed = editor({
    type: 'custom:not-another-room-card',
    name: 'Flur',
    shape: 'triangle',
    elements: [{ entity: 'sensor.rh', link: 'switch.licht' }, 'sensor.gibts_nicht'],
  });
  const said = ed._issues();
  assert.ok(said.some((s: string) => /^shape: /.test(s)), said.join(' | '));
  assert.ok(said.some((s: string) => /link/.test(s)), said.join(' | '));
  assert.ok(said.includes('Entität fehlt: sensor.gibts_nicht'), said.join(' | '));
  assert.match(flat(ed.render()), /Konfiguration prüfen/);
  // a clean configuration: no box
  const clean = editor({ type: 'custom:not-another-room-card', name: 'Flur', elements: ['switch.licht'] });
  assert.deepEqual(clean._issues(), []);
  assert.ok(!/Konfiguration prüfen/.test(flat(clean.render())));
});

test('#225 F6 asks the card once per configuration, not on every state change', () => {
  const ed = editor({ type: 'custom:not-another-room-card', name: 'Flur', elements: ['sensor.gibts_nicht'] });
  const first = ed._issues();
  assert.equal(ed._issues(), first, 'same configuration: the same list');
  ed.setConfig({ ...ed._config });
  assert.notEqual(ed._issues(), first, 'a new configuration is checked again');
});

test('#225 F6 device card: checked as a device card – a missing link is named, a switch as link is fine (WLAN)', () => {
  const said = editor({ type: 'custom:not-another-device-card', entity: 'switch.licht', link: 'device_tracker.gibts_nicht' }, { kind: 'device' })._issues();
  assert.ok(said.some((s: string) => /^link: /.test(s)), said.join(' | '));
  // the house's WLAN cards: the card's link is the WLAN's "enabled" switch – no hint
  assert.deepEqual(editor({ type: 'custom:not-another-device-card', entity: 'switch.licht', link: 'switch.licht' }, { kind: 'device' })._issues(), []);
});

test('#225 F7: the way on to YAML is named, linked to the reference in the user\'s language', () => {
  assert.match(flat(editor({ type: 'x', name: 'A' }).render()), /per YAML[^<]*<a href="?https:\/\/seebastion524\.github\.io\/not-another-room-card\/referenz\//);
  assert.match(flat(editor({ type: 'x', name: 'A' }, { lang: 'en' }).render()), /via YAML[^<]*<a href="?https:\/\/seebastion524\.github\.io\/not-another-room-card\/en\/reference\//);
});

test('#225 F4: size M (valid YAML) shows in the dropdown – the YAML stays as written', () => {
  const ed = editor({ type: 'x', name: 'A', size: 'M' });
  const find = (v: unknown): Any | undefined => {
    const t = v as Any;
    if (!t || typeof t !== 'object') return undefined;
    if ('size' in t && 'shape' in t) return t;
    for (const x of Array.isArray(t) ? t : t.values ?? []) {
      const r = find(x);
      if (r) return r;
    }
    return undefined;
  };
  assert.equal(find(ed.render())?.size, 'm');
  assert.equal(ed._config.size, 'M');
});
