// B3 (#179): the diagnostic export really replays a card. For every card of every fixture: card → export →
// the same card on the export alone → the same device levels, badge tones, hints and reasons. And nothing private
// leaves: no IP or MAC address in any export. The button sits on the back side, for admins only.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AnotherRoomCard } from '../src/cards/room-card.js';
import { NotAnotherDeviceCard } from '../src/cards/device-card.js';
import { hassOf, textOf, tidy, type Fixture } from './harness.js';

type Any = Record<string, any>;
const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'test-ui', 'fixtures');
const files = readdirSync(DIR).filter((f) => f.endsWith('.json') && !f.endsWith('.expected.json'));

function card(cfg: Any, hass: Any): Any {
  const c: Any = cfg.type === 'custom:not-another-device-card' ? new NotAnotherDeviceCard() : new AnotherRoomCard();
  c.setConfig(cfg);
  c.hass = hass;
  c._syncRegistry?.();
  c._resolveOutdoor?.();
  return c;
}

/** what must survive the anonymisation: behaviour, not names */
function behaviour(c: Any): Any {
  c.render();
  const sorted = (xs: string[]) => [...xs].sort();
  return {
    levels: sorted(c._health().map((d: Any) => d.level)),
    badges: sorted([...c._badges.values()].map((b: Any) => `${b.icon ?? 'dot'} ${b.tone}`)),
    issues: sorted(c._model.issues.map((i: Any) => i.key)),
    reasons: sorted(c._collectReasons().map((r: Any) => `${r.code}:${r.severity}`)),
  };
}

for (const file of files) {
  test(`export round trip ${file}: the export alone gives the same behaviour`, () => {
    const f = JSON.parse(readFileSync(join(DIR, file), 'utf8')) as Fixture;
    mock.timers.enable({ apis: ['Date'], now: Date.parse(f.meta.now) });
    try {
      for (const cfg of f.cards) {
        const a = card(cfg, hassOf(f));
        const before = behaviour(a);
        const e = a._exportData();
        const text = JSON.stringify(e);
        assert.ok(!/\b(?:\d{1,3}\.){3}\d{1,3}\b/.test(text.replace(/0\.0\.0\.0/g, '')), `${file}: IP address in the export`);
        assert.ok(!/\b[0-9a-f]{2}(?::[0-9a-f]{2}){5}\b/i.test(text.replace(/00:00:00:00:00:00/g, '')), `${file}: MAC address in the export`);
        assert.equal(e.cards.length, 1);
        const b = card(e.cards[0], hassOf(e as unknown as Fixture));
        assert.deepEqual(behaviour(b), before, `${file} · ${cfg.name ?? cfg.entity}`);
        assert.deepEqual([...e.reasons.map((r: Any) => `${r.code}:${r.severity}`)].sort(), before.reasons, 'the export carries what the card says');
      }
    } finally {
      mock.timers.reset();
    }
  });
}

test('export button: on the back side, admins only', () => {
  const f = JSON.parse(readFileSync(join(DIR, 'zigbee2mqtt.json'), 'utf8')) as Fixture;
  const back = (admin: boolean) => {
    const hass = hassOf(f);
    hass.user = { is_admin: admin };
    const c = card(f.cards[0], hass);
    c._view = 'devices';
    return tidy(textOf(c.render()));
  };
  assert.ok(back(true).includes('Für Fehlerbericht kopieren'));
  assert.ok(!back(false).includes('Für Fehlerbericht kopieren'));
});

test('C2: uptime rows of a paused device are marked – its running outage shows grey', () => {
  const f = JSON.parse(readFileSync(join(DIR, 'eigenes-haus.json'), 'utf8')) as Fixture;
  mock.timers.enable({ apis: ['Date'], now: Date.parse(f.meta.now) });
  try {
    const hass = hassOf(f);
    let found = 0;
    for (const cfg of f.cards) {
      const c = card(cfg, hass);
      const paused = c._health().filter((d: Any) => d.reasons.some((r: Any) => r.code === 'device.paused' || r.code === 'device.dormant'));
      if (!paused.length) continue;
      const rows = c._withReach([], [...c._cardIds]);
      const ids = new Set(paused.flatMap((d: Any) => d.entities));
      const marked = rows.filter((s: Any) => s.paused);
      assert.ok(marked.length > 0, `${cfg.name}: paused device without grey uptime`);
      assert.ok(rows.filter((s: Any) => !s.paused).every((s: Any) => !ids.has(s.entity)));
      found++;
    }
    assert.ok(found > 0, 'the own-house fixture has paused devices');
  } finally {
    mock.timers.reset();
  }
});
