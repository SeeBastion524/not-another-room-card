// A foreign house may hold what no fixture knows: states and attributes that are missing, empty or of another kind.
// Every entity of every fixture gets each oddity in turn – no card may fail over it, front, back, messages or window.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hassOf, textOf } from './harness.js';
import { type Any, sheetFor } from './helpers.js';
import { AnotherRoomCard } from '../src/cards/room-card.js';
import { NotAnotherDeviceCard } from '../src/cards/device-card.js';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'test-ui', 'fixtures');
const files = readdirSync(DIR).filter((f) => f.endsWith('.json') && !f.endsWith('.expected.json'));

const STATES = ['', 'unknown', 'unavailable', 'none', 'NaN', '-', 'on', 'off', '1e400', '-40000', 'irgendwas'];
const VALUES: unknown[] = [undefined, null, '', 'abc', Number.NaN, 0, -1, true, [], {}];

/** everything a card can be asked for – `given`: the nonsense is Home Assistant's own, it may be shown as it is */
function use(hass: Any, cfg: Any, given = false): void {
  const c: Any = cfg.type === 'custom:not-another-device-card' ? new NotAnotherDeviceCard() : new AnotherRoomCard();
  c.setConfig(cfg);
  c.hass = hass;
  c._syncRegistry?.();
  c._resolveOutdoor?.();
  for (const view of ['values', 'devices']) {
    c._view = view;
    const nonsense = /.{0,40}(\bNaN\b|undefined|\[object).{0,30}/.exec(textOf(c.render()).replace(/\s+/g, ' '));
    if (!given) assert.ok(!nonsense, `shows „${nonsense?.[0]}“`);
  }
  c.incidents();
  const requests = [...(c._model.header.length ? [c._headerSheet('control')] : []), ...c._model.elements.map((e: Any) => (e.kind === 'value' ? c._elementRequest(e) : c._channelsRequest(e)))];
  for (const r of requests)
    for (const tab of ['control', 'messages']) {
      const s = sheetFor(c, r, tab);
      const m = s._messages(s._involved());
      if (tab === 'control') s._renderControlTab(r, m);
      else s._renderMessages(m);
    }
}

for (const file of files) {
  test(`odd data: ${file} – no card fails over it`, () => {
    const f = JSON.parse(readFileSync(join(DIR, file), 'utf8'));
    mock.timers.enable({ apis: ['Date'], now: Date.parse(f.meta.now) });
    const fails = new Map<string, string>();
    let tried = 0;
    const attempt = (hass: Any, cfg: Any, what: string): void => {
      tried++;
      try {
        use(hass, cfg, /= "NaN"|= \{\}|= null|= \[\]/.test(what));
      } catch (e) {
        const where = String((e as Error).stack).split('\n').find((l) => l.includes('/src/'))?.replace(/^.*\/src\//, '') ?? '';
        const key = `${(e as Error).message} @ ${where}`;
        if (!fails.has(key)) fails.set(key, what);
      }
    };
    try {
      const whole = hassOf(f);
      for (const cfg of f.cards) {
        attempt(whole, cfg, 'unchanged');
        const probe: Any = cfg.type === 'custom:not-another-device-card' ? new NotAnotherDeviceCard() : new AnotherRoomCard();
        probe.setConfig(cfg);
        probe.hass = whole;
        probe._syncRegistry?.();
        probe._resolveOutdoor?.();
        for (const id of probe._watched as Set<string>) {
          const s = whole.states[id];
          if (!s) continue;
          const put = (x: Any): Any => ({ ...whole, states: { ...whole.states, [id]: { ...s, ...x } } });
          for (const state of STATES) attempt(put({ state }), cfg, `${id} = "${state}"`);
          for (const a of Object.keys(s.attributes)) for (const v of VALUES) attempt(put({ attributes: { ...s.attributes, [a]: v } }), cfg, `${id}.${a} = ${JSON.stringify(v) ?? String(v)}`);
          attempt(put({ attributes: {} }), cfg, `${id} without attributes`);
          attempt(put({ last_changed: undefined, last_updated: undefined }), cfg, `${id} without times`);
          const { [id]: _s, ...others } = whole.states;
          attempt({ ...whole, states: others }, cfg, `${id} missing`);
          const { [id]: _e, ...entities } = whole.entities;
          attempt({ ...whole, entities }, cfg, `${id} not in the registry`);
        }
        attempt({ ...whole, entities: undefined, devices: undefined, areas: undefined }, cfg, 'no registry');
        attempt({ ...whole, user: undefined, config: undefined, locale: undefined }, cfg, 'no user, config, locale');
        attempt({ ...whole, devices: Object.fromEntries(Object.entries(whole.devices).map(([k]) => [k, { id: k }])) }, cfg, 'devices without anything');
      }
    } finally {
      mock.timers.reset();
    }
    assert.ok(tried > 20, String(tried));
    assert.deepEqual([...fails].map(([k, v]) => `${k}   (${v})`), []);
  });
}
