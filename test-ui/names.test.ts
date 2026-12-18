// #221: messages speak in the card's words – the name given to a circle, header value, channel or lane – and a window
// message names its window only when the room has more than one. The alarm banner never says one word twice.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { AnotherRoomCard } from '../src/cards/room-card.js';
import { type Any, NOW, MIN, flat, text, hassOf } from './helpers.js';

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

/** the bedroom of 18.12.2026: a window contact HA calls "… Tür", the card calls "Fenster" */
function bedroom(o: { name?: string; second?: { name?: string; open?: boolean }; lang?: 'de' | 'en' } = {}): Any {
  const opened = new Date(NOW - 20 * MIN).toISOString();
  const states: Any = {
    'climate.sz': { state: 'heat', attributes: { friendly_name: 'Schlafzimmer', current_temperature: 17.1, temperature: 12, hvac_action: 'idle', hvac_modes: ['off', 'heat'] } },
    'binary_sensor.kontakt_tur': { state: 'on', last_changed: opened, attributes: { device_class: 'window', friendly_name: 'Fenster- und Türkontakt Tür' } },
    'weather.home': { state: 'cloudy', attributes: { temperature: 2.7, humidity: 88, friendly_name: 'Zuhause' } },
  };
  if (o.second) states['binary_sensor.fenster_sued'] = { state: o.second.open ? 'on' : 'off', last_changed: opened, attributes: { device_class: 'window', friendly_name: 'Fensterkontakt Süd' } };
  const hass = hassOf(states, { language: o.lang });
  hass.entities = {
    'binary_sensor.kontakt_tur': { entity_id: 'binary_sensor.kontakt_tur', device_id: 'kontakt', platform: 'homematicip_cloud' },
    'binary_sensor.fenster_sued': { entity_id: 'binary_sensor.fenster_sued', device_id: 'sued', platform: 'homematicip_cloud' },
  };
  hass.devices = { kontakt: { id: 'kontakt', name: 'Fenster- und Türkontakt' }, sued: { id: 'sued', name: 'Fensterkontakt' } };
  const elements: Any[] = [{ entity: 'binary_sensor.kontakt_tur', ...(o.name ? { name: o.name } : {}), show: 'active', room_climate: true }];
  if (o.second) elements.push({ entity: 'binary_sensor.fenster_sued', ...(o.second.name ? { name: o.second.name } : {}) });
  const card: Any = new AnotherRoomCard();
  card.setConfig({ type: 'custom:not-another-room-card', name: 'Schlafzimmer', header: [{ channels: [{ climate: 'climate.sz' }] }], elements, outdoor: 'weather.home', season: 'heating' });
  card.hass = hass;
  card._syncRegistry();
  return card;
}

/** every window sentence the card and its detail window say */
function windowSentences(card: Any): string[] {
  const req = card._headerSheet('messages');
  const all = [...(req.reasons ?? []), ...card._model.elements.flatMap((e: Any) => card._elementRequest(e).reasons ?? [])];
  return [...new Set(all.filter((r: Any) => /window/.test(r.code)).map((r: Any) => card._reasonText(r)))];
}

clock('#221 one window: the message names no window – neither HA\'s "Tür" nor the card\'s "Fenster"', () => {
  for (const name of ['Fenster', undefined]) {
    const said = windowSentences(bedroom({ name }));
    assert.ok(said.length > 0, 'a window message');
    for (const s of said) {
      assert.ok(!/\(/.test(s), `no brackets: ${s}`);
      assert.ok(!/Tür/.test(s), `no "Tür": ${s}`);
      assert.match(s, /^Fenster seit 20 min offen – /);
    }
  }
  // English the same
  for (const s of windowSentences(bedroom({ name: 'Window', lang: 'en' }))) assert.match(s, /^Window open for 20 min – /);
});

clock('#221 two windows: the open one by the name given in the card, else HA\'s short name', () => {
  const named = windowSentences(bedroom({ name: 'Fenster Nord', second: { name: 'Fenster Süd' } }));
  assert.ok(named.length > 0);
  for (const s of named) assert.match(s, /^Fenster seit 20 min offen \(Fenster Nord\) – /);
  const plain = windowSentences(bedroom({ second: {} }));
  assert.ok(plain.length > 0);
  for (const s of plain) assert.match(s, /^Fenster seit 20 min offen \(Tür\) – /, 'no name given: HA\'s short name, as before');
});

clock('#221 colour rule, signal and device problem: card name where the card speaks, HA\'s name where the sensor speaks', () => {
  const states: Any = {
    'sensor.netz': { state: 'fault', attributes: { friendly_name: 'Smart Meter Netz Status' } },
    'binary_sensor.leck': { state: 'on', attributes: { device_class: 'moisture', friendly_name: 'Sensor Wasserleck' } },
  };
  const hass = hassOf(states);
  hass.entities = {
    'sensor.netz': { entity_id: 'sensor.netz', device_id: 'meter', platform: 'x' },
    'binary_sensor.leck': { entity_id: 'binary_sensor.leck', device_id: 'sensor', platform: 'x' },
  };
  hass.devices = { meter: { id: 'meter', name: 'Smart Meter' }, sensor: { id: 'sensor', name: 'Sensor' } };
  const card: Any = new AnotherRoomCard();
  card.setConfig({
    type: 'custom:not-another-room-card',
    name: 'Flur',
    outdoor: false,
    elements: [
      { entity: 'sensor.netz', name: 'Netz', color: { state: { ok: 'ok' }, default: 'crit' } },
      { entity: 'binary_sensor.leck', name: 'Waschmaschine' },
    ],
  });
  card.hass = hass;
  card._syncRegistry();
  const rule = (card._elementRequest(card._model.elements[0]).reasons ?? []).map((r: Any) => card._reasonText(r));
  assert.ok(rule.some((s: string) => /^Netz: fault \(Farbregel\)$/.test(s)), rule.join(' | '));
  // the back side: the problem sensor's own words say what is wrong, not the circle's name
  const dev = card._health().find((d: Any) => d.device?.id === 'sensor');
  const back = dev.reasons.filter((r: Any) => r.code === 'device.problem').map((r: Any) => card._reasonText(r));
  assert.deepEqual(back, ['Wasserleck']);
});

clock('#221 alarm banner: alarm word and the card\'s name, never the same word twice', () => {
  const banner = (name?: string): string => {
    const hass = hassOf({ 'binary_sensor.rauchmelder_keller_rauch': { state: 'on', attributes: { device_class: 'smoke', friendly_name: 'Rauchwarnmelder Keller Rauch' } } });
    hass.entities = { 'binary_sensor.rauchmelder_keller_rauch': { entity_id: 'binary_sensor.rauchmelder_keller_rauch', device_id: 'rm', platform: 'homematicip_cloud' } };
    hass.devices = { rm: { id: 'rm', name: 'Rauchwarnmelder Keller' } };
    const c: Any = new AnotherRoomCard();
    c.setConfig({ type: 'custom:not-another-room-card', name: 'Keller', outdoor: false, elements: [{ entity: 'binary_sensor.rauchmelder_keller_rauch', ...(name ? { name } : {}) }] });
    c.hass = hass;
    c._syncRegistry();
    return text(/<button class="alarm-banner"[\s\S]*?<\/button>/.exec(flat(c.render()))?.[0] ?? '');
  };
  assert.equal(banner('Rauchmelder'), 'Rauch Rauchmelder');
  assert.equal(banner(), 'Rauch', 'HA\'s short name is the alarm word: said once');
});

clock('#221 the detail window says the same words as the card', () => {
  const card = bedroom({ name: 'Fenster' });
  const req = card._headerSheet('messages');
  assert.equal(req.windows, 1);
  assert.equal(req.names.get('binary_sensor.kontakt_tur'), 'Fenster');
});
