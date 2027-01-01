// #234, step 1: the past replayed says what the card said live. An invented week with known troubles; at each
// moment the card is asked live (clock at that moment, history as the recorder would have answered then) and once
// more ten days later through `atMoment()`. Both must give the same reasons and words – any rule that still looks
// at the real clock, asks for data or peeks into the future shows up here.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AnotherRoomCard } from '../src/cards/room-card.js';
import { NotAnotherDeviceCard } from '../src/cards/device-card.js';
import { atMoment, lastIndexAt } from '../src/core/clock.js';
import { learnDevice } from '../src/core/learn.js';
import { hassOf as fixtureHass } from './harness.js';
import { type Any, HOUR, MIN, NOW, hassOf } from './helpers.js';

const DAY = 24 * HOUR;
const START = NOW - 5 * DAY;
type Entry = { s: string; a?: Any; lu: number };

/** what never changes about an entity */
const FIXED: Any = {
  'climate.raum': { friendly_name: 'Thermostat', hvac_modes: ['off', 'heat'] },
  'sensor.co2': { friendly_name: 'CO2', device_class: 'carbon_dioxide', unit_of_measurement: 'ppm' },
  'sensor.feuchte': { friendly_name: 'Feuchte', device_class: 'humidity', unit_of_measurement: '%' },
  'binary_sensor.fenster': { friendly_name: 'Fenster', device_class: 'window' },
  'binary_sensor.rauch': { friendly_name: 'Rauchmelder', device_class: 'smoke' },
  'sensor.funk': { friendly_name: 'Funksensor', device_class: 'temperature', unit_of_measurement: '°C' },
  'weather.home': { friendly_name: 'Zuhause' },
};

function week(): Record<string, Entry[]> {
  const out: Record<string, Entry[]> = Object.fromEntries(Object.keys(FIXED).map((k) => [k, []]));
  const put = (id: string, t: number, s: string, a?: Any): void => void out[id].push({ s, lu: t / 1000, ...(a ? { a } : {}) });
  for (let t = START - 9 * DAY; t <= NOW; t += 15 * MIN) {
    const d = (t - START) / DAY;
    // days 1–2: the heating never gets there; afterwards it does
    const cur = d > 1 && d < 2.6 ? 18.2 : 21;
    put('climate.raum', t, 'heat', { current_temperature: cur + 0.1 * (Math.round(t / HOUR) % 2), temperature: 21, hvac_action: cur < 20 ? 'heating' : 'idle' });
    put('sensor.co2', t, String(d > 3 && d < 3.3 ? 2100 : 700));
    put('sensor.feuchte', t, String(d > 3.5 && d < 4 ? 74 : 45));
    if (t % (2 * HOUR) === 0) put('weather.home', t, 'cloudy', { temperature: 2 + (Math.round(t / HOUR) % 3), humidity: 80 });
    // the radio sensor falls silent on day 2
    if (d < 2 && t % HOUR === 0) put('sensor.funk', t, String(20 + (Math.round(t / HOUR) % 4) / 10));
  }
  put('binary_sensor.fenster', START - 8 * DAY, 'off');
  put('binary_sensor.rauch', START - 8 * DAY, 'off');
  // airing: short, then forgotten for two hours
  for (const [at, min] of [[0.3, 6], [0.6, 120], [2.8, 40]]) {
    put('binary_sensor.fenster', START + at * DAY, 'on');
    put('binary_sensor.fenster', START + at * DAY + min * MIN, 'off');
  }
  put('binary_sensor.rauch', START + 4.2 * DAY, 'on');
  put('binary_sensor.rauch', START + 4.2 * DAY + 3 * MIN, 'off');
  put('sensor.co2', START + 4.5 * DAY, 'unavailable');
  out['sensor.co2'].sort((a, b) => a.lu - b.lu);
  return out;
}

const WEEK = week();

/** the states Home Assistant had at `t` */
function statesAt(t: number): Any {
  const out: Any = {};
  for (const [id, list] of Object.entries(WEEK)) {
    const i = lastIndexAt(list, t);
    if (i < 0) continue;
    let from = i;
    while (from > 0 && list[from - 1].s === list[i].s) from--;
    out[id] = { state: list[i].s, attributes: { ...FIXED[id], ...(list[i].a ?? {}) }, last_changed: new Date(list[from].lu * 1000).toISOString(), last_updated: new Date(list[i].lu * 1000).toISOString() };
  }
  return out;
}

/** the recorder's answer at that time: nothing after `end`, the state at the start first */
function recorder(msg: Any): Any {
  if (msg.type !== 'history/history_during_period') return {};
  const [from, to] = [Date.parse(msg.start_time), Date.parse(msg.end_time)];
  return Object.fromEntries(
    msg.entity_ids.map((id: string) => {
      const list = WEEK[id] ?? [];
      const slice = list.slice(Math.max(0, lastIndexAt(list, from)), lastIndexAt(list, to) + 1);
      return [id, slice.map((e) => (msg.no_attributes ? { s: e.s, lu: e.lu } : e))];
    }),
  );
}

const REGISTRY: Any = {
  entities: { 'sensor.funk': { entity_id: 'sensor.funk', device_id: 'dev1' }, 'binary_sensor.rauch': { entity_id: 'binary_sensor.rauch', device_id: 'dev2' } },
  devices: { dev1: { id: 'dev1', name: 'Funksensor' }, dev2: { id: 'dev2', name: 'Rauchmelder' } },
};

const CARD = {
  type: 'custom:not-another-room-card',
  name: 'Büro',
  header: [{ channels: [{ climate: 'climate.raum' }] }, { entity: 'sensor.feuchte' }, { entity: 'sensor.co2' }],
  windows: ['binary_sensor.fenster'],
  elements: [{ entity: 'binary_sensor.fenster' }, { entity: 'binary_sensor.rauch' }, { entity: 'sensor.funk' }],
};

function cardAt(t: number, callWS: (m: Any) => Any): Any {
  const c: Any = new AnotherRoomCard();
  c.setConfig(CARD);
  c.hass = { ...hassOf(statesAt(t)), ...REGISTRY, callWS: async (m: Any) => callWS(m) };
  c._syncRegistry();
  c._resolveOutdoor();
  return c;
}

/** codes, severities, values and sentences – "unstable" stays out of a replay on purpose */
const says = (c: Any): string[] =>
  [...c._collectReasons(), ...c._roomReasons()]
    .filter((r: Any) => r.code !== 'device.flaky')
    .map((r: Any) => `${r.code} ${r.severity} ${JSON.stringify(r.values ?? {})} ${c._reasonText(r)}`)
    .sort();

/** what the card does after drawing: learn the usual silence of devices that got quiet */
async function learn(c: Any): Promise<void> {
  for (const dev of c._learnQueue) await learnDevice(c.hass, dev, c._batteries.all.get(dev) ?? [], c._model.staleHours * HOUR);
  c._learnQueue.clear();
}

const flush = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await new Promise((res) => setTimeout(res, 0));
};

test('replay: an invented week says the same ten days later as it did live', async () => {
  // every 7 h (the caches of the live card have expired by then) plus the interesting minutes
  const moments: number[] = [];
  for (let t = START; t <= NOW; t += 7 * HOUR) moments.push(t);
  for (const at of [0.3, 0.6, 1, 2.6, 2.8, 3, 4.2, 4.5]) for (const min of [1, 5, 12, 20, 35, 50, 90, 130]) moments.push(START + at * DAY + min * MIN);
  moments.push(START + DAY + 5 * HOUR, START + DAY + 20 * HOUR);
  moments.sort((a, b) => a - b);

  const live = new Map<number, string[]>();
  mock.timers.enable({ apis: ['Date'], now: START });
  try {
    for (const t of moments) {
      mock.timers.setTime(t);
      const c = cardAt(t, recorder);
      says(c);
      await learn(c);
      await flush();
      live.set(t, says(c));
    }
    mock.timers.setTime(NOW + 10 * DAY);
    const wrong: string[] = [];
    let asked = 0;
    for (const t of moments) {
      const c = cardAt(t, () => (asked++, {}));
      const got = atMoment(t, (id) => WEEK[id], () => says(c));
      if (JSON.stringify(got) !== JSON.stringify(live.get(t))) wrong.push(`${new Date(t).toISOString()}\n  live   ${live.get(t)!.join('\n         ')}\n  replay ${got.join('\n         ')}`);
    }
    assert.equal(wrong.length, 0, `${wrong.length} of ${moments.length} moments differ:\n${wrong.slice(0, 4).join('\n')}`);
    assert.equal(asked, 0, 'a replay requests nothing');
  } finally {
    mock.timers.reset();
  }
  // the week really contains what it should – otherwise the comparison would prove nothing
  const codes = new Set([...live.values()].flat().map((x) => x.split(' ')[0]));
  for (const code of ['safety.smoke', 'regulation.window_long', 'air.bad', 'climate.humidity_humid', 'device.stale', 'device.unavailable']) assert.ok(codes.has(code), `${code} never happened: ${[...codes].join(', ')}`);
  assert.ok([...codes].some((c) => c === 'regulation.stuck' || c === 'regulation.not_reaching'), `the heating never failed: ${[...codes].join(', ')}`);
});

test('replay: a device that was quiet and never learned raises no alarm, but asks to be learned', () => {
  const registry: Any = { entities: { 'sensor.selten': { entity_id: 'sensor.selten', device_id: 'selten' } }, devices: { selten: { id: 'selten', name: 'Selten' } } };
  const at = NOW - 3 * DAY;
  const c: Any = new AnotherRoomCard();
  c.setConfig({ type: 'custom:not-another-room-card', name: 'Büro', elements: [{ entity: 'sensor.selten' }] });
  const seen = new Date(at - 60 * HOUR).toISOString();
  c.hass = {
    ...hassOf({ 'sensor.selten': { state: '20', last_changed: seen, last_updated: seen, attributes: { device_class: 'temperature', unit_of_measurement: '°C' } } }),
    ...registry,
    callWS: () => assert.fail('a replay requests nothing'),
  };
  c._syncRegistry();
  assert.deepEqual(atMoment(at, () => undefined, () => c._collectReasons()), []);
  assert.deepEqual([...c._learnQueue], ['selten']);
});

test('replay: every fixture card says the same on another day', () => {
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'test-ui', 'fixtures');
  let cards = 0;
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json') && !f.endsWith('.expected.json'))) {
    const f = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    const at = Date.parse(f.meta.now);
    const collect = (cfg: Any): Any => {
      const c: Any = cfg.type === 'custom:not-another-device-card' ? new NotAnotherDeviceCard() : new AnotherRoomCard();
      c.setConfig(cfg);
      c.hass = { ...fixtureHass(f), callWS: () => assert.fail('a replay requests nothing') };
      c._syncRegistry();
      c._resolveOutdoor?.();
      return c._collectReasons().map((r: Any) => `${r.code} ${r.severity} ${c._reasonText(r)}`);
    };
    for (const cfg of f.cards) {
      cards++;
      mock.timers.enable({ apis: ['Date'], now: at });
      const then = atMoment(at, () => undefined, () => collect(cfg));
      mock.timers.setTime(at + 40 * DAY);
      const later = atMoment(at, () => undefined, () => collect(cfg));
      mock.timers.reset();
      assert.deepEqual(later, then, `${file}: ${cfg.name ?? cfg.entity}`);
    }
  }
  assert.ok(cards > 30, `${cards} cards`);
});
