// A foreign house may hold what no fixture knows (clean-up before 0.10.0): one card that fails must not silence the others,
// keep the page busy or cost the history of the whole house.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, at, house } from './house.js';
import { type Any, MIN, flat, text } from './helpers.js';

const G = globalThis as Any;
let timers: Array<{ f: () => void; ms: number }> = [];
G.window = { setTimeout: (f: () => void, ms: number) => timers.push({ f, ms }), clearTimeout: () => undefined };
G.location = { pathname: '/wall-panel/0' };
const store: Any = {};
G.localStorage = Object.defineProperties(store, { getItem: { value: (k: string) => store[k] ?? null }, setItem: { value: (k: string, v: string) => void (store[k] = v) }, removeItem: { value: (k: string) => void delete store[k] } });
const { NotAnotherIncidentCard } = await import('../src/cards/incident-card.js');
const { AnotherRoomCard } = await import('../src/cards/room-card.js');

const NOW = at(14, 20);
const errors: unknown[][] = [];
/** the cards of the house; `fails` decides when the one called "Flur" throws – or has nothing to say */
async function page(fails: () => boolean | 'quiet', fn: (c: Any, asked: () => number, next: (states?: Any) => void) => Promise<void>): Promise<void> {
  const real = AnotherRoomCard.prototype.incidents;
  const { error, warn } = console;
  errors.length = 0;
  timers = [];
  let config = 0;
  mock.timers.enable({ apis: ['Date'], now: NOW });
  console.error = console.warn = (...a: unknown[]) => void errors.push(a);
  (AnotherRoomCard.prototype as Any).incidents = function (this: Any, drift?: boolean): Any {
    const how = this.title === 'Flur' && fails();
    if (how === 'quiet') return [];
    if (how) throw new TypeError('something no fixture has');
    return real.call(this, drift);
  };
  try {
    const h = house();
    const cards = CARDS.map((c, i) => (i ? c : { ...c, test: `robust${Math.random()}` }));
    const hass = h.hass(NOW);
    const ask = hass.callWS;
    hass.callWS = async (m: Any) => (m.type === 'lovelace/config' ? (config++, { views: [{ cards }] }) : ask(m));
    const c: Any = new NotAnotherIncidentCard();
    Object.defineProperty(c, 'isConnected', { value: true });
    c.setConfig({ type: 'custom:not-another-incident-card' });
    c.hass = hass;
    await c._open();
    let n = 0;
    await fn(c, () => config, (states = {}) => c._house.push((c.hass = { ...c.hass, states: { ...c.hass.states, 'light.fremd': { state: String(n++) }, ...states } })));
    c._leave();
  } finally {
    (AnotherRoomCard.prototype as Any).incidents = real;
    Object.assign(console, { error, warn });
    mock.timers.reset();
  }
}
const say = (c: Any): string => text(c.render());
const tick = (): Promise<void> => new Promise((res) => setTimeout(res, 1));
/** everything loaded, the diary written */
async function complete(c: Any): Promise<void> {
  for (let i = 0; c._house.settling && i < 200; i++) await tick();
  assert.ok(!c._house.settling);
  while (c._house.log.busy) await tick();
  await c._house.log.update(c.hass);
}

test('one card fails: the others are asked, the failing one is named, the history of the rest is there', async () => {
  await page(() => true, async (c, asked, next) => {
    assert.ok(c._house, 'the house opened');
    assert.equal(asked(), 1, 'the dashboard is read once');
    await complete(c);
    assert.equal(c._house.log.failed, false);
    assert.match(say(c), /^2 Dinge brauchen dich .*kuehlschrank instabil/);
    assert.match(flat(c.render()), /Flur[\s\S]*nicht auswerten/);
    c._tap('day');
    assert.match(say(c), /^\d Meldungen/);
    // told once in the browser's console, not with every new state
    const told = errors.length;
    assert.ok(told >= 1 && String(errors[0]).includes('Flur'), String(errors[0]));
    for (let i = 0; i < 3; i++) {
      mock.timers.setTime(NOW + (i + 1) * 2 * MIN);
      next();
    }
    await complete(c);
    assert.equal(errors.length, told);
  });
});

test('a card that failed for a moment counts again as soon as it can', async () => {
  let broken = true;
  await page(() => broken, async (c, _asked, next) => {
    assert.match(flat(c.render()), /nicht auswerten/);
    broken = false;
    mock.timers.setTime(NOW + 2 * MIN);
    for (let i = 0; i < 4; i++) next();
    await complete(c);
    assert.ok(!flat(c.render()).includes('nicht auswerten'));
    assert.match(say(c), /gateway offline/);
    // … and the other way round: what it said before does not stay forever
    broken = true;
    next({ 'switch.licht': { ...c.hass.states['switch.licht'], state: 'off' } });
    assert.ok(!say(c).includes('gateway offline'));
    assert.match(flat(c.render()), /nicht auswerten/);
  });
});

test('opening the house fails altogether: tried again after a minute, not at once', async () => {
  await page(() => false, async (c) => {
    const calls: number[] = [];
    c._leave();
    c._house = undefined;
    Object.defineProperty(c.hass, 'user', { get: () => (calls.push(1), (() => { throw new Error('nothing there'); })()) });
    timers = [];
    const opening = c._open();
    for (let i = 0; i < 20; i++) await tick();
    assert.equal(calls.length, 1);
    assert.ok(c._opening, 'not at once');
    assert.equal(timers[timers.length - 1]?.ms, MIN);
    timers[timers.length - 1].f();
    await opening;
    assert.equal(c._opening, false);
  });
});

test('the language or the time format of the profile changes: the card is drawn again', async () => {
  await page(() => false, async (c) => {
    await complete(c);
    const changed = (locale: Any): boolean => {
      const old = c.hass;
      c.hass = { ...old, locale };
      return c.shouldUpdate(new Map([['hass', old]]));
    };
    assert.equal(changed({ ...c.hass.locale }), false, 'nothing new');
    assert.equal(changed({ ...c.hass.locale, time_format: '12' }), true);
    assert.match(say(c), /since 2:05 PM|seit 2:05 PM/);
    assert.equal(changed({ language: 'en', time_format: '12' }), true);
  });
});

test('a card without messages fails: that alone is news for the page', async () => {
  let how: boolean | 'quiet' = 'quiet';
  await page(() => how, async (c, _asked, next) => {
    await complete(c);
    how = true;
    const round = c._round;
    next({ 'switch.licht': { ...c.hass.states['switch.licht'], state: 'off' } });
    assert.ok(c._round > round);
    assert.match(flat(c.render()), /nicht auswerten/);
  });
});

test('devices or entities are renamed, added, paused: every card looks them up again', async () => {
  await page(() => false, async (c, _asked, next) => {
    const { cards } = c._house;
    let prepared = 0;
    for (const x of cards) {
      const prepare = x.prepare.bind(x);
      x.prepare = (hass: Any): void => (prepared++, prepare(hass));
    }
    next();
    assert.equal(prepared, 0);
    c._house.push((c.hass = { ...c.hass, entities: { ...c.hass.entities } }));
    assert.equal(prepared, cards.length);
  });
});
