import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anonymize, referencedEntities } from '../src/core/anonymize.js';

const raw: any = {
  meta: { ha: '2026.12.2', now: '2026-12-13T09:00:00Z' },
  areas: { kinderzimmer_mathilda: { area_id: 'kinderzimmer_mathilda', name: 'Spielzimmer Mathilda', icon: 'mdi:flower' } },
  devices: {
    gw: { id: 'gw', name: 'Gateway', manufacturer: 'Ubiquiti', model: 'UCG Ultra', sw_version: '4.1', configuration_url: 'http://192.0.2.1', connections: [['mac', 'aa:bb:cc:dd:ee:ff']], serial_number: 'X1' },
    th: { id: 'th', name: 'Thermostat Mathilda', name_by_user: 'Thermostat Mathilda', manufacturer: 'eQ-3', model: 'HmIP-WTH-2', via_device_id: 'gw', area_id: 'kinderzimmer_mathilda' },
  },
  entities: {
    'climate.spielzimmer_mathilda': { entity_id: 'climate.spielzimmer_mathilda', device_id: 'th', platform: 'homematicip_cloud', name: 'Mathilda' },
    'sensor.thermostat_mathilda_humidity': { entity_id: 'sensor.thermostat_mathilda_humidity', device_id: 'th', platform: 'homematicip_cloud' },
    'binary_sensor.thermostat_mathilda_battery': { entity_id: 'binary_sensor.thermostat_mathilda_battery', device_id: 'th', entity_category: 'diagnostic', platform: 'homematicip_cloud' },
    'sensor.unrelated': { entity_id: 'sensor.unrelated', platform: 'x' },
  },
  states: {
    'climate.spielzimmer_mathilda': { state: 'heat', attributes: { current_temperature: 20.1, temperature: 21, friendly_name: 'Thermostat Mathilda', id: '3014F711A0000AA0C9B2121D' } },
    'sensor.thermostat_mathilda_humidity': { state: '44', attributes: { device_class: 'humidity', unit_of_measurement: '%', friendly_name: 'Thermostat Mathilda Luftfeuchtigkeit' } },
    'binary_sensor.thermostat_mathilda_battery': { state: 'off', attributes: { device_class: 'battery', friendly_name: 'Thermostat Mathilda Batteriestand' } },
    'sensor.unrelated': { state: '1', attributes: {} },
    'device_tracker.handy_mathilda': { state: 'home', attributes: { essid: 'Pfefferminz', ip: '192.0.2.23', mac: 'aa:bb:cc:00:11:22', host_name: 'handy-mathilda', friendly_name: 'Handy Mathilda' } },
    'device_tracker.ucg': { state: 'home', attributes: { ip: '192.0.2.1', friendly_name: 'UCG' } },
  },
  cards: [
    { type: 'custom:not-another-room-card', name: 'Spielzimmer Mathilda', area: 'kinderzimmer_mathilda', header: [{ channels: [{ climate: 'climate.spielzimmer_mathilda' }] }, 'sensor.thermostat_mathilda_humidity'] },
    { type: 'custom:not-another-device-card', name: 'WLAN', clients: { entity: 'sensor.x', attribute: 'essid', value: 'Pfefferminz' }, info: [{ entity: 'device_tracker.ucg', attribute: 'ip' }] },
  ],
};

test('anonymize: names, ids, networks and addresses gone; structure and technical facts kept', () => {
  const out = anonymize(raw, { terms: ['Mathilda', 'Pfefferminz'], name: 'haus' });
  const text = JSON.stringify(out);
  for (const word of ['Mathilda', 'mathilda', 'Pfefferminz', '192.0.2', 'aa:bb', 'X1', '3014F711', 'Spielzimmer']) assert.ok(!text.includes(word), `still contains ${word}`);
  // the device of a used entity comes along with all its entities; unrelated ones stay out
  assert.equal(Object.keys(out.states).filter((id) => id.startsWith('sensor.')).length, 1);
  assert.ok(!Object.keys(out.states).some((id) => states(out, id).state === '1'));
  // via device kept as a record, chain intact
  const th = Object.values(out.devices).find((d: any) => d.model === 'HmIP-WTH-2') as any;
  const gw = Object.values(out.devices).find((d: any) => d.model === 'UCG Ultra') as any;
  assert.equal(th.via_device_id, gw.id);
  assert.equal(gw.configuration_url, undefined);
  // technical words the card evaluates survive in the id (humid → humidity regex)
  assert.ok(Object.keys(out.states).some((id) => /^sensor\.e\d+_humidity$/.test(id)));
  // entity-ids in cards mapped consistently, card names neutral, the WLAN filter value scrubbed like the attribute
  const card = out.cards[0] as any;
  assert.equal(card.name, 'Karte 1');
  assert.ok(out.states[card.header[0].channels[0].climate]);
  const wlan = out.cards[1] as any;
  const tracker = Object.values(out.states).find((s: any) => s.attributes.essid !== undefined) as any;
  assert.equal(wlan.clients.value, tracker.attributes.essid);
  // blocked attributes are gone even when a card asks for them
  assert.ok(Object.values(out.states).every((s: any) => s.attributes.ip === undefined && s.attributes.mac === undefined));
  // values the logic needs stay
  const clim = out.states[card.header[0].channels[0].climate];
  assert.equal(clim.attributes.current_temperature, 20.1);
  assert.equal(out.meta.source, 'export');
});

test('referenced entities: every known entity id anywhere in the cards', () => {
  assert.deepEqual([...referencedEntities(raw.cards, raw.states)].sort(), ['climate.spielzimmer_mathilda', 'device_tracker.ucg', 'sensor.thermostat_mathilda_humidity']);
});

function states(out: any, id: string) {
  return out.states[id];
}

test('official warnings (#194): levels and times kept – region and free text never', () => {
  const r: any = {
    meta: { ha: '2026.12.2', now: '2026-12-13T09:00:00Z' },
    areas: {},
    devices: {},
    entities: { 'sensor.dwd_warnstufe': { entity_id: 'sensor.dwd_warnstufe', platform: 'dwd_weather_warnings' } },
    states: {
      'sensor.dwd_warnstufe': {
        state: '2',
        attributes: { region_name: 'Stadt Musterstadt', region_id: 112052000, warning_count: 1, warning_1_level: 2, warning_1_end: '2026-12-13T17:00:00+00:00', warning_1_headline: 'Amtliche WARNUNG vor STURMBÖEN', warning_1_description: 'Es treten in Musterstadt Sturmböen auf.' },
      },
    },
    cards: [{ type: 'custom:not-another-room-card', name: 'Terrasse', room_type: 'outdoor', warnings: ['sensor.dwd_warnstufe'] }],
  };
  const out = anonymize(r, { terms: [], name: 'x' });
  const attrs = Object.values(out.states as Record<string, any>)[0].attributes;
  assert.deepEqual(Object.keys(attrs).sort(), ['friendly_name', 'warning_1_end', 'warning_1_level', 'warning_count']);
  assert.ok(!JSON.stringify(out).includes('Musterstadt'));
});
