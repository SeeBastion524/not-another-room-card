// B1 · Fixtures: typical setups (own house anonymised, Zigbee2MQTT, ZHA, Hue, …) with their registry and states.
// For every card in a fixture the test records what the card does today – configuration hints, device health,
// badges, visible header values and the visible text – and compares it with `<name>.expected.json`.
// A change that moves any of this shows up here and has to be confirmed on purpose:
//   UPDATE_FIXTURES=1 npm run test:ui   (writes the expected files; the change is then visible in the PR diff)
// The fixture format is the format of the diagnostic export (B3), so an exported issue becomes a test case as is.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AnotherRoomCard } from '../src/cards/room-card.js';
import { NotAnotherDeviceCard } from '../src/cards/device-card.js';
import { hassOf, textOf, tidy, type Fixture } from './harness.js';

type Any = Record<string, any>;

// compiled to .ui-test-build/test-ui – the fixtures stay in the source folder
const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = join(HERE, '..', '..', 'test-ui', 'fixtures');
const UPDATE = process.env.UPDATE_FIXTURES === '1';

/** what one card does today, as plain data */
function snapshot(cfg: Any, hass: Any): Any {
  const c: Any = cfg.type === 'custom:not-another-device-card' ? new NotAnotherDeviceCard() : new AnotherRoomCard();
  c.setConfig(cfg);
  c.hass = hass;
  c._syncRegistry?.();
  // what shouldUpdate does on the first hass: resolve `outdoor:` header values
  c._resolveOutdoor?.();
  const text = tidy(textOf(c.render()));
  const health = (c._health() as Any[])
    .map((d) => ({
      device: d.device?.name ?? d.entities[0],
      level: d.level,
      reasons: d.reasons.map((r: Any) => r.code),
      ...(d.battery ? { battery: d.battery.value ?? (d.battery.low ? 'low' : 'ok') } : {}),
    }))
    .filter((d) => d.level !== 'ok' || d.reasons.length || d.battery !== undefined);
  const badges = Object.fromEntries([...(c._badges as Map<string, Any>)].map(([id, b]) => [id, `${b.icon ?? 'dot'} ${b.tone}`]));
  return {
    card: cfg.name ?? cfg.entity ?? cfg.area ?? cfg.type,
    issues: c._model.issues.map((i: Any) => `${i.path}: ${i.key}`),
    header: typeof c._shownHeader === 'function' ? c._shownHeader().map((h: Any) => (h.kind === 'value' ? h.entity : `channel ${h.channel.climate ?? h.channel.current}`)) : [],
    health,
    badges,
    text,
  };
}

const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith('.json') && !f.endsWith('.expected.json')) : [];

test('fixtures are there', () => {
  assert.ok(files.length > 0, `no fixtures in ${DIR}`);
});

for (const file of files) {
  test(`fixture ${file}: behaviour unchanged`, () => {
    const f = JSON.parse(readFileSync(join(DIR, file), 'utf8')) as Fixture;
    mock.timers.enable({ apis: ['Date'], now: Date.parse(f.meta.now) });
    try {
      const hass = hassOf(f);
      const got = { fixture: f.meta.name, cards: f.cards.map((cfg) => snapshot(cfg, hass)) };
      const expFile = join(DIR, file.replace(/\.json$/, '.expected.json'));
      if (UPDATE || !existsSync(expFile)) {
        writeFileSync(expFile, `${JSON.stringify(got, null, 2)}\n`);
        if (!UPDATE) assert.fail(`${file}: no expected file yet – written, please review and commit it`);
        return;
      }
      assert.deepEqual(got, JSON.parse(readFileSync(expFile, 'utf8')));
    } finally {
      mock.timers.reset();
    }
  });
}
