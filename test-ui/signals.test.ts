// #240 · A channel circle (fridge) speaks for its device: an open door colours the circle itself, an outage reads
// "offline" like everywhere else, and a warning behind "+n" shows in its colour.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { AnotherRoomCard } from '../src/cards/room-card.js';
import { type Any, NOW, flat, text, hassOf } from './helpers.js';

type Zone = 'ok' | 'warm' | 'hot' | 'unknown' | 'unavailable';
interface Case {
  fridge: Zone;
  freezer: 'ok' | 'unavailable';
  door: 'off' | 'on' | 'unknown' | 'unavailable';
  icon: boolean;
  paused: boolean;
  lang: 'de' | 'en';
}
const DOOR_ICON = 'mdi:fridge-alert-outline';

function kitchen(k: Case, before = 1, more: Any = {}): Any {
  const zone = (state: string, target: number, cur: number, hi: number): Any => ({ state, attributes: state === 'cool' ? { temperature: target, current_temperature: cur, min_temp: target - 5, max_temp: hi, hvac_modes: ['cool'], friendly_name: 'Zone' } : { friendly_name: 'Zone' } });
  const st: Any = {
    'climate.f': zone(k.fridge === 'unknown' || k.fridge === 'unavailable' ? k.fridge : 'cool', 5, { ok: 5, warm: 7, hot: 12, unknown: 0, unavailable: 0 }[k.fridge], 9),
    'climate.g': zone(k.freezer === 'ok' ? 'cool' : k.freezer, -18, -18, -15),
    'binary_sensor.t': { state: k.door, attributes: { device_class: 'door', friendly_name: 'Tür' } },
  };
  const lights = Array.from({ length: 6 }, (_, i) => `light.l${i}`);
  for (const id of lights) st[id] = { state: 'on', attributes: { friendly_name: id } };
  const hass = hassOf(st, { language: k.lang });
  hass.entities = Object.fromEntries(['climate.f', 'climate.g', 'binary_sensor.t'].map((id) => [id, { entity_id: id, device_id: 'k', platform: 'miele' }]));
  hass.devices = { k: { id: 'k', name: 'Kühlschrank', manufacturer: 'H', model: 'M', ...(k.paused ? { labels: ['erwartet_offline'] } : {}) } };
  hass.labels = { erwartet_offline: { label_id: 'erwartet_offline', name: 'Erwartet offline' } };
  const c: Any = new AnotherRoomCard();
  c.setConfig({
    type: 'custom:not-another-room-card',
    name: 'Küche',
    elements: [...lights.slice(0, before), { channels: [{ climate: 'climate.f' }, { climate: 'climate.g' }], name: 'Kühlschrank', deviation_semantics: 'limit', tolerance: 1, signals: [k.icon ? { entity: 'binary_sensor.t', icon: DOOR_ICON } : 'binary_sensor.t'] }, ...lights.slice(before, 4)],
    ...more,
  });
  c.hass = hass;
  c.shouldUpdate(new Map([['hass', undefined]]));
  c._syncRegistry();
  return c;
}

/** the fridge circle and its place among the circles */
function circle(c: Any): { html: string; at: number } {
  const orbs = flat(c.render()).split(/<div class="orb /).slice(1);
  const at = orbs.findIndex((x) => /title=Kühlschrank/.test(x));
  return { html: orbs[at] ?? '', at };
}

test('#240 invariant 30: the fridge circle says what is wrong – colour, icon, words, place – and the back side agrees', () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const bad: string[] = [];
  let n = 0;
  try {
    for (const fridge of ['ok', 'warm', 'hot', 'unknown', 'unavailable'] as const)
      for (const freezer of ['ok', 'unavailable'] as const)
        for (const door of ['off', 'on', 'unknown', 'unavailable'] as const)
          for (const icon of [false, true])
            for (const paused of [false, true])
              for (const lang of ['de', 'en'] as const) {
                n++;
                const k: Case = { fridge, freezer, door, icon, paused, lang };
                const c = kitchen(k);
                const { html, at } = circle(c);
                const gone = [fridge, freezer].filter((x) => x === 'unavailable').length;
                const crit = fridge === 'hot' || (gone > 0 && !paused);
                const warn = fridge === 'warm' || door === 'on';
                const tone = /--chip-color:var\(--arc-color-(\w+)\)/.exec(html)?.[1];
                const say = (what: string): void => void bad.push(`${JSON.stringify(k)}: ${what}`);
                if (tone !== (crit ? 'crit' : warn ? 'warn' : undefined)) say(`Farbe ${tone}`);
                // offline in words ⇔ every zone gone; red outage ⇔ the back side is red
                const offline = /class="chip unavailable/.test(html);
                if (offline !== (gone === 2 && !paused)) say(`offline ${offline}`);
                if (offline && !/>offline</.test(html)) say('ohne Wort');
                if (/class="chip paused/.test(html) !== (gone === 2 && paused)) say('pausiert falsch');
                const back = c._health().find((d: Any) => d.device?.id === 'k');
                if (gone && (back.level === 'crit') !== !paused) say(`Rückseite ${back.level}`);
                // the door: its icon on the circle (not when nothing answers), otherwise the small one beside the values
                const own = html.includes(`.icon=${DOOR_ICON}`);
                if (own !== (icon && door === 'on' && gone < 2)) say(`Symbol ${own}`);
                if (/class="sig"/.test(html) !== (!icon && door === 'on' && gone < 2)) say('kleines Symbol falsch');
                // an open door alone never moves the circles; a real problem goes to the front
                const first = crit || fridge === 'warm';
                if (at !== (first ? 0 : 1)) say(`Platz ${at}`);
                // mini mode: visible ⇔ something is wrong (its device badge counts, too)
                c._overview = true;
                const mini = circle(c).at >= 0;
                if ((crit || warn) && !mini) say('fehlt im Mini-Modus');
                if (!crit && !warn && door === 'off' && !gone && mini) say('ruhig, aber im Mini-Modus');
              }
  } finally {
    mock.timers.reset();
  }
  console.log(`\n#240 Invariante 30: ${n} Fälle, ${bad.length} Verstöße`);
  assert.equal(bad.length, 0, bad.slice(0, 12).join('\n'));
});

test('#240 "+n" takes the colour of what it hides', () => {
  const k: Case = { fridge: 'ok', freezer: 'ok', door: 'on', icon: true, paused: false, lang: 'de' };
  const tones = (c: Any): string[] => [...flat(c.render()).matchAll(/class="orb (\w)-only"[\s\S]*?class="more-c ?(\w*)">/g)].map((x) => `${x[1]}:${x[2]}`);
  // fifth of five: hidden only on the smallest card; there "+3" is yellow
  assert.deepEqual(tones(kitchen(k, 4)), ['n:warn']);
  assert.deepEqual(tones(kitchen({ ...k, door: 'off' }, 4)), ['n:']);
  // second of five: always in sight
  assert.deepEqual(tones(kitchen(k, 1)), ['n:']);
  // fixed order: an outage keeps its place, "+n" turns red
  assert.deepEqual(tones(kitchen({ ...k, fridge: 'unavailable', freezer: 'unavailable' }, 4, { arrange: 'sequence' })), ['n:crit']);
});

test('#240 the message names the door, the values stay', () => {
  const c = kitchen({ fridge: 'ok', freezer: 'ok', door: 'on', icon: true, paused: false, lang: 'de' });
  assert.deepEqual(c._channelReasons(c._model.elements[1]).map((r: Any) => `${r.code} ${r.severity}`), ['signal.on warn']);
  assert.match(text(circle(c).html), /5° \| -?−?-?18°/);
});

test('an open door in the list of the whole house: whose door it is – in the fridge\'s own window just the door (1 January 2027)', () => {
  const k: Case = { fridge: 'ok', freezer: 'ok', door: 'on', icon: true, paused: false, lang: 'de' };
  const said = (c: Any): string[] => {
    const [r] = c._channelReasons(c._model.elements.find((e: Any) => e.kind === 'channels'));
    return [c._reasonText(r), c.incidentText(r)];
  };
  assert.deepEqual(said(kitchen(k)), ['Tür offen', 'Kühlschrank: Tür offen']);
  assert.deepEqual(said(kitchen({ ...k, lang: 'en' })), ['Tür open', 'Kühlschrank: Tür open']);
  const change = (attributes: Any, name?: string | null): Any => {
    const c = kitchen(k);
    c.hass = { ...c.hass, states: { ...c.hass.states, 'binary_sensor.t': { state: 'on', attributes } } };
    if (name !== undefined) c._model.elements.find((e: Any) => e.kind === 'channels').name = name ?? undefined;
    return c;
  };
  // the circle has a name of its own
  assert.deepEqual(said(change({ device_class: 'door', friendly_name: 'Tür' }, 'Getränke')), ['Tür offen', 'Getränke: Tür offen']);
  // a contact without a device (a helper): the circle knows whose door it is
  const helper = change({ device_class: 'door', friendly_name: 'Tür' });
  delete helper.hass.entities['binary_sensor.t'].device_id;
  assert.deepEqual(said(helper), ['Tür offen', 'Kühlschrank: Tür offen']);
  // no name on the circle: the device's
  assert.deepEqual(said(change({ device_class: 'door', friendly_name: 'Tür' }, null)), ['Tür offen', 'Kühlschrank: Tür offen']);
  // the sensor says it already
  assert.deepEqual(said(change({ device_class: 'door', friendly_name: 'Kühlschranktür' })), ['Kühlschranktür offen', 'Kühlschranktür offen']);
  // not a door: what Home Assistant calls the state
  assert.deepEqual(said(change({ device_class: 'problem', friendly_name: 'Störung' })), ['Störung: on', 'Kühlschrank – Störung: on']);
});
