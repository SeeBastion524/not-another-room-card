// Device health as the user sees it: back side, flip trigger, detail window footer, messages – one verdict, one word.
// #207: a network device that left the network (router tracker "away") is disconnected everywhere.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { AnotherRoomCard } from '../src/cards/room-card.js';
import { NotAnotherDeviceCard } from '../src/cards/device-card.js';
import { type Any, NOW, HOUR, flat, text, hassOf, sheetFor, settle, classesOf } from './helpers.js';

/** a room card with a weather station (only known as a router client) and a cloud meter that also has a tracker */
function card(o: { station?: string; meter?: string; lang?: 'de' | 'en'; pausedStation?: boolean } = {}): Any {
  const st: Any = {
    'device_tracker.station': { state: o.station ?? 'not_home', last_changed: new Date(NOW - 2 * HOUR).toISOString(), attributes: { source_type: 'router', friendly_name: 'Wetterstation' } },
    'sensor.meter_power': { state: '320', attributes: { device_class: 'power', unit_of_measurement: 'W', friendly_name: 'Zähler Leistung' } },
    'device_tracker.meter': { state: o.meter ?? 'home', attributes: { source_type: 'router', friendly_name: 'Zähler WLAN' } },
  };
  const hass = hassOf(st, { language: o.lang });
  hass.entities = {
    'device_tracker.station': { entity_id: 'device_tracker.station', device_id: 'station', platform: 'unifi' },
    'sensor.meter_power': { entity_id: 'sensor.meter_power', device_id: 'meter', platform: 'cloud' },
    'device_tracker.meter': { entity_id: 'device_tracker.meter', device_id: 'meter', platform: 'unifi' },
  };
  hass.devices = {
    station: { id: 'station', name: 'Wetterstation', ...(o.pausedStation ? { labels: ['erwartet_offline'] } : {}) },
    meter: { id: 'meter', name: 'Zähler', manufacturer: 'Cloud GmbH', model: 'Meter' },
  };
  hass.labels = { erwartet_offline: { label_id: 'erwartet_offline', name: 'Erwartet offline' } };
  const c: Any = new AnotherRoomCard();
  c.setConfig({
    type: 'custom:not-another-room-card',
    name: 'Terrasse',
    outdoor: false,
    header: ['sensor.meter_power'],
    elements: [{ entity: 'device_tracker.station', color: { state: { not_home: 'crit' } } }],
  });
  c.hass = hass;
  c._syncRegistry();
  return c;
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

const byDev = (c: Any): Any => Object.fromEntries(c._health().map((d: Any) => [d.device?.id, d]));

clock('#207 weather station switched off: red and "disconnected" everywhere – circle, rule message, back, flip, footer', () => {
  const c = card();
  // the device: red, one reason
  const h = byDev(c);
  assert.equal(h.station.level, 'crit');
  assert.deepEqual(h.station.reasons.map((r: Any) => r.code), ['device.disconnected']);
  // back side row: red dot, the reason as text
  const row = flat(c._renderDevice(h.station));
  assert.match(row, /class="drow lvl-crit/);
  assert.match(text(row), /Wetterstation getrennt – nicht im Netzwerk/);
  // the flip trigger (dog-ear / halo button) in the alert colour
  assert.match(flat(c.render()), /class="(ear|flip) lvl-crit"/);
  // the circle and the colour-rule message use the same word – not HA's "away"
  const el = c._model.elements[0];
  const req = c._elementRequest(el);
  assert.deepEqual(req.reasons.map((r: Any) => text(c._reasonText(r))), ['Wetterstation: getrennt (Farbregel)']);
  // detail window footer: the card's verdict, not a second one
  const sheet = sheetFor(c, req);
  assert.deepEqual(sheet._involved().map((d: Any) => `${d.device?.id}:${d.level}`), ['station:crit']);
});

clock('#207 back online, paused, English, a cloud device with a router tracker', () => {
  // connected: quiet
  assert.equal(byDev(card({ station: 'home' })).station.level, 'ok');
  // paused (HA label "expected offline"): grey, no error
  const p = byDev(card({ pausedStation: true }));
  assert.deepEqual(p.station.reasons.map((r: Any) => `${r.code}:${r.severity}`), ['device.paused:paused']);
  assert.equal(p.station.level, 'ok');
  // English
  const en = card({ lang: 'en' });
  assert.match(text(en._renderDevice(byDev(en).station)), /disconnected – not on the network/);
  assert.deepEqual(en._elementRequest(en._model.elements[0]).reasons.map((r: Any) => text(en._reasonText(r))), ['Wetterstation: disconnected (colour rule)']);
  // the cloud meter's entity stays "available" – its router tracker knows better
  const m = byDev(card({ station: 'home', meter: 'not_home' }));
  assert.deepEqual(m.meter.reasons.map((r: Any) => `${r.code}:${r.severity}`), ['device.disconnected:crit']);
});

clock('#207 the tracker of a device not on the card is watched: its change re-renders the card', () => {
  const c = card({ station: 'home' });
  assert.ok(c._watched.has('device_tracker.meter'), 'the meter’s connection is watched though only its power sensor is on the card');
});

/** an outdoor card whose official warnings come from an online service (HA: entry_type "service") */
function terrace(o: { warn?: string; lang?: 'de' | 'en' } = {}): Any {
  const st: Any = {
    'weather.home': { state: 'cloudy', attributes: { temperature: 5, temperature_unit: '°C', humidity: 80, friendly_name: 'Wetter' } },
    'sensor.warnstufe': { state: o.warn ?? 'unavailable', last_changed: new Date(NOW - 50 * 60_000).toISOString(), attributes: { friendly_name: 'Aktuelle Warnstufe' } },
    'sensor.aussen': { state: '5.5', attributes: { device_class: 'temperature', unit_of_measurement: '°C', friendly_name: 'Außen' } },
  };
  const hass = hassOf(st, { language: o.lang });
  hass.entities = {
    'sensor.warnstufe': { entity_id: 'sensor.warnstufe', device_id: 'dwd', platform: 'dwd_weather_warnings' },
    'sensor.aussen': { entity_id: 'sensor.aussen', device_id: 'thermo', platform: 'zha' },
  };
  hass.devices = { dwd: { id: 'dwd', name: 'Warnregion', manufacturer: 'Deutscher Wetterdienst', entry_type: 'service' }, thermo: { id: 'thermo', name: 'Thermometer' } };
  const c: Any = new AnotherRoomCard();
  c.setConfig({ type: 'custom:not-another-room-card', name: 'Terrasse', room_type: 'outdoor', outdoor: 'weather.home', warnings: 'sensor.warnstufe', header: ['sensor.aussen'] });
  c.hass = hass;
  c._syncRegistry();
  c._resolveOutdoor?.();
  return c;
}

clock('#209 official warnings down: text only – no colour, no pause, "own limits in use"', () => {
  const c = terrace();
  const h = byDev(c);
  assert.equal(h.dwd.level, 'ok');
  const row = flat(c._renderDevice(h.dwd));
  assert.match(row, /class="drow lvl-ok\s+quiet"/, 'grey dot, not green');
  // since when, to the minute (NOW − 50 min, in the test's time zone)
  const since = new Intl.DateTimeFormat('de', { hour: '2-digit', minute: '2-digit' }).format(new Date(NOW - 50 * 60_000));
  assert.match(text(row), new RegExp(`Warnregion Dienst nicht erreichbar seit ${since} – eigene Grenzen aktiv`));
  // open: no pause button for a service
  c._expanded = 'dwd';
  assert.ok(!/Pause/.test(flat(c._renderDevice(h.dwd))), 'no pause button');
  // the flip trigger stays neutral
  assert.match(flat(c.render()), /class="(ear|flip) lvl-ok"/);
  // back: "Service · provider" in the right column
  const ok = terrace({ warn: '0' });
  assert.match(text(ok._renderDevice(byDev(ok).dwd)), /Warnregion Dienst · Deutscher Wetterdienst/);
  // English
  const en = terrace({ lang: 'en' });
  assert.match(text(en._renderDevice(byDev(en).dwd)), /Service unreachable since .+ – own limits in use/);
});

/** a kitchen: a cloud fridge (no network data) and a cloud curtain switch, each also known to the router as a client */
function kitchen(o: { links?: boolean; fridge?: string; extra?: Any[] } = {}): Any {
  const st: Any = {
    'climate.kuehl': { state: 'cool', attributes: { friendly_name: 'Kühlschrank', current_temperature: 5, temperature: 5, hvac_modes: ['cool'] } },
    'cover.vorhang': { state: 'open', attributes: { friendly_name: 'Vorhang' } },
    'device_tracker.kuehl_wlan': { state: o.fridge ?? 'home', attributes: { source_type: 'router', ip: '192.0.2.31', friendly_name: 'KFN WLAN' } },
    'device_tracker.rollo_wlan': { state: 'home', attributes: { source_type: 'router', ip: '192.0.2.32', friendly_name: 'Rollo WLAN' } },
    'sensor.licht': { state: '12', attributes: { friendly_name: 'Licht' } },
  };
  const hass = hassOf(st);
  hass.entities = {
    'climate.kuehl': { entity_id: 'climate.kuehl', device_id: 'kuehl', platform: 'miele' },
    'cover.vorhang': { entity_id: 'cover.vorhang', device_id: 'vorhang', platform: 'tuya' },
    'device_tracker.kuehl_wlan': { entity_id: 'device_tracker.kuehl_wlan', device_id: 'kuehl_client', platform: 'unifi' },
    'device_tracker.rollo_wlan': { entity_id: 'device_tracker.rollo_wlan', device_id: 'rollo_client', platform: 'unifi' },
  };
  hass.devices = {
    kuehl: { id: 'kuehl', name: 'KFN', manufacturer: 'Miele' },
    vorhang: { id: 'vorhang', name: 'Vorhang Bad', manufacturer: 'Tuya' },
    kuehl_client: { id: 'kuehl_client', name: 'KFN' },
    rollo_client: { id: 'rollo_client', name: 'Rollo Bad' },
  };
  const c: Any = new AnotherRoomCard();
  c.setConfig({
    type: 'custom:not-another-room-card',
    name: 'Küche',
    outdoor: false,
    elements: [
      { channels: [{ climate: 'climate.kuehl' }], name: 'Kühlschrank', ...(o.links !== false ? { link: 'device_tracker.kuehl_wlan' } : {}) },
      { entity: 'cover.vorhang', ...(o.links !== false ? { link: 'device_tracker.rollo_wlan' } : {}) },
      ...(o.extra ?? []),
    ],
  });
  c.hass = hass;
  c._syncRegistry();
  return c;
}

clock('#212 element link: IP, reachability and "disconnected" for cloud devices – each its own', () => {
  const c = kitchen();
  const h = byDev(c);
  // the router clients are no devices of their own on the back side
  assert.deepEqual(Object.keys(h).sort(), ['kuehl', 'vorhang']);
  // IP on the back side, the right one for each device
  c._expanded = 'kuehl';
  assert.match(text(c._renderDevice(h.kuehl)), /IP 192\.0\.2\.31/);
  c._expanded = 'vorhang';
  assert.match(text(c._renderDevice(h.vorhang)), /IP 192\.0\.2\.32/);
  // reachability in the detail window: from the link
  const req = c._elementRequest(c._model.elements[1]);
  assert.ok(req.series.some((sp: Any) => sp.role === 'uptime' && sp.entity === 'device_tracker.rollo_wlan'), 'uptime from the router entry');
  // the fridge's cloud entity stays "available" – the router knows it is gone
  const off = byDev(kitchen({ fridge: 'not_home' }));
  assert.deepEqual(off.kuehl.reasons.map((r: Any) => `${r.code}:${r.severity}`), ['device.disconnected:crit']);
  assert.equal(off.vorhang.level, 'ok');
  // watched: a change of the router entry re-renders the card
  assert.ok(c._watched.has('device_tracker.kuehl_wlan') && c._watched.has('device_tracker.rollo_wlan'));
  // without links: as before – no IP, no connection
  const plain = kitchen({ links: false });
  plain._expanded = 'kuehl';
  assert.ok(!/IP /.test(text(plain._renderDevice(byDev(plain).kuehl))));
  assert.equal(byDev(kitchen({ links: false, fridge: 'not_home' })).kuehl.level, 'ok');
});

clock('#212 link checks: missing, not a connection, two links for one device', () => {
  const c = kitchen({
    extra: [
      { entity: 'sensor.licht', link: 'device_tracker.gibts_nicht' },
      { entity: 'climate.kuehl', link: 'device_tracker.rollo_wlan' },
      { entity: 'cover.vorhang', link: 'sensor.licht' },
    ],
  });
  assert.deepEqual(c._runtimeIssues().map((i: Any) => `${i.path}: ${i.key}`), [
    'elements[2].link: config.link_missing',
    'elements[3].link: config.link_twice',
    'elements[4].link: config.link_not_connection',
    'elements[4].link: config.link_twice',
  ]);
  assert.match(text(c._renderIssues(c._model)), /„link“: Entität device_tracker\.gibts_nicht fehlt\./);
  // the first link counts
  assert.equal(c._linkOf('kuehl'), 'device_tracker.kuehl_wlan');
});

clock('#212 device card: its link stands for its device, also a router entry of another HA device', () => {
  const st: Any = {
    'sensor.meter_power': { state: '320', attributes: { device_class: 'power', unit_of_measurement: 'W', friendly_name: 'Smart Meter Leistung' } },
    'device_tracker.meter_wlan': { state: 'home', attributes: { source_type: 'router', ip: '192.0.2.40', friendly_name: 'SmartMeter WLAN' } },
  };
  const hass = hassOf(st);
  hass.entities = {
    'sensor.meter_power': { entity_id: 'sensor.meter_power', device_id: 'meter', platform: 'anker_solix' },
    'device_tracker.meter_wlan': { entity_id: 'device_tracker.meter_wlan', device_id: 'meter_client', platform: 'unifi' },
  };
  hass.devices = { meter: { id: 'meter', name: 'Smart Meter', manufacturer: 'Anker' }, meter_client: { id: 'meter_client', name: 'Anker SmartMeter' } };
  const c: Any = new NotAnotherDeviceCard();
  c.setConfig({ type: 'custom:not-another-device-card', device: 'meter', link: 'device_tracker.meter_wlan' });
  c.hass = hass;
  c.shouldUpdate(new Map([['hass', undefined]]));
  c._syncRegistry();
  const h = byDev(c);
  assert.deepEqual(Object.keys(h), ['meter'], 'the router client is no second device');
  c._expanded = 'meter';
  assert.match(text(c._renderDevice(h.meter)), /IP 192\.0\.2\.40/);
  hass.states['device_tracker.meter_wlan'].state = 'not_home';
  assert.deepEqual(byDev(c).meter.reasons.map((r: Any) => r.code), ['device.disconnected']);
});

/** a device card for a battery thermometer with a firmware update entity and a problem sensor */
async function thermo(o: { temp?: string; battery?: string; problem?: string; update?: Any; quietFor?: number; paused?: boolean; service?: boolean; lang?: 'de' | 'en'; hints?: string[]; type?: string } = {}): Promise<Any> {
  const seen = new Date(NOW - (o.quietFor ?? 0)).toISOString();
  const st: Any = {
    'sensor.th_temp': { state: o.temp ?? '21.5', last_changed: o.temp === 'unavailable' ? new Date(NOW - 2 * HOUR).toISOString() : seen, last_updated: seen, last_reported: seen, attributes: { device_class: 'temperature', unit_of_measurement: '°C', friendly_name: 'Thermometer Temperatur' } },
    'sensor.th_battery': { state: o.battery ?? '80', last_changed: seen, last_updated: seen, last_reported: seen, attributes: { device_class: 'battery', unit_of_measurement: '%', friendly_name: 'Thermometer Batterie' } },
    'binary_sensor.th_overheat': { state: o.problem ?? 'off', last_changed: seen, last_updated: seen, last_reported: seen, attributes: { device_class: 'problem', friendly_name: 'Überhitzung' } },
    'update.th_fw': { state: o.update ? 'on' : 'off', last_changed: seen, last_updated: seen, last_reported: seen, attributes: { friendly_name: 'Firmware', latest_version: '1.4.2', ...(o.update ?? {}) } },
    ...(o.type ? { 'binary_sensor.th_battery_plus_low': { state: o.battery !== undefined && Number(o.battery) < 25 ? 'on' : 'off', attributes: { device_class: 'battery', battery_type_and_quantity: o.type } } } : {}),
  };
  const hass = hassOf(st, { language: o.lang });
  hass.entities = {
    'sensor.th_temp': { entity_id: 'sensor.th_temp', device_id: 'th', platform: 'zha' },
    'sensor.th_battery': { entity_id: 'sensor.th_battery', device_id: 'th', platform: 'zha', entity_category: 'diagnostic' },
    'binary_sensor.th_overheat': { entity_id: 'binary_sensor.th_overheat', device_id: 'th', platform: 'zha', entity_category: 'diagnostic' },
    'update.th_fw': { entity_id: 'update.th_fw', device_id: 'th', platform: 'zha', entity_category: 'config' },
    ...(o.type ? { 'binary_sensor.th_battery_plus_low': { entity_id: 'binary_sensor.th_battery_plus_low', device_id: 'th', platform: 'battery_notes' } } : {}),
  };
  hass.devices = { th: { id: 'th', name: 'Thermometer', manufacturer: 'Aqara', model: 'T1', ...(o.service ? { entry_type: 'service' } : {}), ...(o.paused ? { labels: ['erwartet_offline'] } : {}) } };
  hass.labels = { erwartet_offline: { label_id: 'erwartet_offline', name: 'Erwartet offline' } };
  const c: Any = new NotAnotherDeviceCard();
  c.setConfig({ type: 'custom:not-another-device-card', device: 'th', header: ['sensor.th_temp'], info: false, ...(o.hints ? { hints: o.hints } : {}) });
  c.hass = hass;
  c.shouldUpdate(new Map([['hass', undefined]]));
  c._syncRegistry();
  // learned silence limits load in the background (as after a render) – the second answer has them
  c._lineItems();
  c.updated(new Map());
  await settle(() => c._lineItems());
  return c;
}
const lineOfDevice = (c: Any): [string, string] => {
  const tpl = c._insightLine();
  return [classesOf(tpl, 'r-insight'), text(tpl)];
};

test('#210 device card line: the device state, sparingly – red before yellow before advice', async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  try {
    // all fine: no line
    assert.deepEqual(lineOfDevice(await thermo()), ['', '']);
    // battery low (with its type from Battery Notes), update as advice behind it
    assert.deepEqual(lineOfDevice(await thermo({ battery: '8', update: {}, type: '2× AAA' })), ['r-insight risk-high', 'Batterie 8 % – 2× AAA tauschen · Update 1.4.2 verfügbar']);
    // without Battery Notes
    assert.deepEqual(lineOfDevice(await thermo({ battery: '18' }))[1], 'Batterie 18 % – tauschen');
    // a problem sensor: its name
    assert.deepEqual(lineOfDevice(await thermo({ problem: 'on' })), ['r-insight risk-raised', 'Überhitzung']);
    // silent for 3 days: what to do
    assert.deepEqual(lineOfDevice(await thermo({ quietFor: 72 * HOUR }))[1], 'Keine neuen Werte seit 3 Tagen – Batterie oder Funk prüfen');
    // a low battery explains the silence: one statement
    assert.deepEqual(lineOfDevice(await thermo({ quietFor: 72 * HOUR, battery: '5' }))[1], 'Batterie 5 % – tauschen');
    // unreachable says it all: no battery, problem or update behind it
    assert.deepEqual(lineOfDevice(await thermo({ temp: 'unavailable', battery: '5', problem: 'on', update: {} })), ['r-insight risk-high', 'Nicht erreichbar seit 2 h']);
    // update installing
    assert.deepEqual(lineOfDevice(await thermo({ update: { in_progress: true, update_percentage: 45 } })), ['r-insight risk-low', 'Update läuft – 45 %']);
    // two statements and "+n"
    const busy = lineOfDevice(await thermo({ battery: '8', problem: 'on', update: {} }));
    assert.equal(busy[1], 'Batterie 8 % – tauschen · Überhitzung +1');
    // switches: only health, no update advice
    assert.deepEqual(lineOfDevice(await thermo({ battery: '8', update: {}, hints: ['health'] }))[1], 'Batterie 8 % – tauschen');
    assert.deepEqual(lineOfDevice(await thermo({ battery: '8', update: {}, hints: ['update'] }))[1], 'Update 1.4.2 verfügbar');
    // paused, a service: nothing
    assert.deepEqual(lineOfDevice(await thermo({ battery: '8', paused: true })), ['', '']);
    assert.deepEqual(lineOfDevice(await thermo({ temp: 'unavailable', service: true })), ['', '']);
    // English
    assert.deepEqual(lineOfDevice(await thermo({ battery: '8', type: '2× AAA', lang: 'en' }))[1], 'Battery 8 % – replace 2× AAA');
    // a tap shows the back side
    const c = await thermo({ battery: '8' });
    let flipped = false;
    c._flip = async () => {
      flipped = true;
    };
    c._onLineTap(c._lineItems().messages);
    assert.ok(flipped, 'tap on the device state flips to the back side');
  } finally {
    mock.timers.reset();
  }
});

test('#218 auto resume: a paused device is back once it is reachable – unknown counts, unavailable not', () => {
  for (const [state, resumed] of [['unknown', true], ['open', true], ['unavailable', false]] as const) {
    const hass = hassOf({ 'cover.vorhang': { state, last_changed: new Date(NOW - HOUR).toISOString(), attributes: { friendly_name: 'Vorhang' } } });
    hass.entities = { 'cover.vorhang': { entity_id: 'cover.vorhang', device_id: 'vh', platform: 'tuya' } };
    // paused two hours ago, the state changed one hour ago
    hass.devices = { vh: { id: 'vh', name: 'Vorhang', labels: ['erwartet_offline'], modified_at: (NOW - 2 * HOUR) / 1000 } };
    hass.labels = { erwartet_offline: { label_id: 'erwartet_offline', name: 'Erwartet offline' } };
    const c: Any = new AnotherRoomCard();
    c.setConfig({ type: 'custom:not-another-room-card', name: 'Bad', outdoor: false, elements: ['cover.vorhang'] });
    c.hass = hass;
    c._syncRegistry();
    const calls: Array<[string, boolean]> = [];
    c._togglePause = async (id: string, on: boolean) => void calls.push([id, on]);
    c._autoResume();
    assert.deepEqual(calls, resumed ? [['cover.vorhang', false]] : [], state);
  }
});

/** a smart meter whose first header value is the house demand of the energy system (another HA device) */
function meterCard(o: { type: 'device' | 'room'; header: string[]; details?: boolean }): Any {
  const st: Any = {
    'sensor.netzbezug': { state: '120', attributes: { device_class: 'power', unit_of_measurement: 'W', friendly_name: 'Netzbezug' } },
    'sensor.hausbedarf': { state: '320', attributes: { device_class: 'power', unit_of_measurement: 'W', friendly_name: 'Hausbedarf' } },
    'device_tracker.meter_wlan': { state: 'home', attributes: { source_type: 'router', ip: '192.0.2.41', friendly_name: 'Anker SmartMeter' } },
  };
  const hass = hassOf(st);
  hass.entities = {
    'sensor.netzbezug': { entity_id: 'sensor.netzbezug', device_id: 'meter', platform: 'anker_solix' },
    'sensor.hausbedarf': { entity_id: 'sensor.hausbedarf', device_id: 'site', platform: 'anker_solix' },
    'device_tracker.meter_wlan': { entity_id: 'device_tracker.meter_wlan', device_id: 'meter_client', platform: 'unifi' },
  };
  hass.devices = { meter: { id: 'meter', name: 'Smart Meter' }, site: { id: 'site', name: 'System Energiesystem', model: 'Solarbank Site' }, meter_client: { id: 'meter_client', name: 'Anker SmartMeter' } };
  const header = o.header.map((e, i) => (i === 0 && o.details ? { entity: e, details: ['device_tracker.meter_wlan'] } : e));
  const c: Any = o.type === 'device' ? new NotAnotherDeviceCard() : new AnotherRoomCard();
  if (o.type === 'device') c.setConfig({ type: 'custom:not-another-device-card', entity: 'sensor.netzbezug', link: 'device_tracker.meter_wlan', header });
  else c.setConfig({ type: 'custom:not-another-room-card', name: 'Flur', outdoor: false, header });
  c.hass = hass;
  if (o.type === 'device') c.shouldUpdate(new Map([['hass', undefined]]));
  c._syncRegistry();
  return c;
}
test('#235 the update text is blue on the back side, a yellow reason beside it is not', async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  try {
    const c = await thermo({ battery: '18', update: {} });
    const row = flat(c._renderDevice(c._health().find((d: Any) => d.device?.id === 'th')));
    assert.deepEqual([...row.matchAll(/<span class="upd">([^<]*)</g)].map((x) => x[1]), ['Update 1.4.2 verfügbar']);
    assert.match(row, /class="drow lvl-warn/);
    assert.match(text(row), /Batterie.* · Update 1\.4\.2 verfügbar/);
  } finally {
    mock.timers.reset();
  }
});

const uptimes = (c: Any): string[] => c._headerSheet('history').series.filter((sp: Any) => sp.role === 'uptime').map((sp: Any) => sp.entity);

test('#219 device card: reachability only for its own device – a foreign header value gets no bar', () => {
  // the smart meter case: house demand (energy system) first, the meter's own grid import second
  assert.deepEqual(uptimes(meterCard({ type: 'device', header: ['sensor.hausbedarf', 'sensor.netzbezug'] })), ['device_tracker.meter_wlan']);
  // only foreign values in the header: the card's own device still gets its bar
  assert.deepEqual(uptimes(meterCard({ type: 'device', header: ['sensor.hausbedarf'] })), ['device_tracker.meter_wlan']);
  // the user's way around it (17.12.2026) keeps working: a configured connection replaces the automatic bars
  assert.deepEqual(uptimes(meterCard({ type: 'device', header: ['sensor.hausbedarf', 'sensor.netzbezug'], details: true })), ['device_tracker.meter_wlan']);
  // room card: unchanged – every device of its header values gets one
  assert.equal(uptimes(meterCard({ type: 'room', header: ['sensor.hausbedarf', 'sensor.netzbezug'] })).length, 2);
});

test('#222 the NAS case: paused, HA restarts while it is off – stays paused; once the router sees it again – resumed', () => {
  const restarted = new Date(NOW - HOUR).toISOString();
  const run = (tracker: string): Array<[string, boolean]> => {
    const hass = hassOf({
      'device_tracker.nas_ts459pro': { state: tracker, last_changed: restarted, attributes: { source_type: 'router', friendly_name: 'NAS' } },
      'sensor.nas_rx': { state: '0', last_changed: restarted, attributes: { unit_of_measurement: 'B/s', friendly_name: 'NAS RX' } },
    });
    hass.entities = {
      'device_tracker.nas_ts459pro': { entity_id: 'device_tracker.nas_ts459pro', device_id: 'nas', platform: 'unifi' },
      'sensor.nas_rx': { entity_id: 'sensor.nas_rx', device_id: 'nas', platform: 'unifi' },
    };
    // paused two hours ago, HA restarted one hour ago: every state is fresh
    hass.devices = { nas: { id: 'nas', name: 'NAS', labels: ['erwartet_offline'], modified_at: (NOW - 2 * HOUR) / 1000 } };
    hass.labels = { erwartet_offline: { label_id: 'erwartet_offline', name: 'Erwartet offline' } };
    const c: Any = new AnotherRoomCard();
    c.setConfig({ type: 'custom:not-another-room-card', name: 'HW-Raum', outdoor: false, elements: [{ entity: 'device_tracker.nas_ts459pro', name: 'NAS', show: 'active' }, 'sensor.nas_rx'] });
    c.hass = hass;
    c._syncRegistry();
    const calls: Array<[string, boolean]> = [];
    c._togglePause = async (id: string, on: boolean) => void calls.push([id, on]);
    c._autoResume();
    return calls;
  };
  assert.deepEqual(run('not_home'), [], 'still off: the router does not see it – the pause holds');
  assert.equal(run('home').length, 1, 'back in the network: the pause is lifted once');
});
