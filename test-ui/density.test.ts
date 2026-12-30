// #235 · Size rules: a warning never disappears because the card is small. The rules are plain CSS, so they are read here
// (the layout itself was measured in a browser: 180–360 px, all arcs, with pictures and long names).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardStyles } from '../src/styles.js';
import { AnotherRoomCard } from '../src/cards/room-card.js';
import { type Any, flat, hassOf } from './helpers.js';

const css = cardStyles.map((c: Any) => c.cssText).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
/** split at top-level commas: `:is(a, b) .c, .d` → two selectors */
const split = (sel: string): string[] => sel.split(/,(?![^(]*\))/).map((x) => x.trim());
const hidden = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /display:\s*none/.test(m[2])).flatMap((m) => split(m[1]));

test('#235 no size hides the hint line when it is yellow or red', () => {
  const line = hidden.filter((s) => /\.r-insight(:not\([^)]*\))?$/.test(s));
  assert.ok(line.length > 0, 'S hides advice');
  for (const s of line) assert.ok(s.endsWith(':not(.risk-raised, .risk-high)'), `hides warnings: ${s}`);
  // the first statement stays, too
  for (const s of hidden.filter((x) => /\.r-insight\s*>/.test(x))) assert.ok(s.includes(':not(.st:first-child, .s-more)'), s);
});

test('#235 auto: L from a card of about 240 px, below it S – M only by hand', () => {
  const auto = css.slice(css.indexOf('@container (min-width: 560px)'));
  const queries = [...auto.matchAll(/@container ([^{]+)\{/g)].map((m) => m[1].trim());
  assert.deepEqual(queries, ['(min-width: 560px)', '(min-width: 204px)', '(min-width: 204px) and (max-width: 280px)', '(max-width: 203.98px)']);
  // M: advice stays, only the device card's model line goes
  const m = hidden.filter((s) => s.includes('.size-m'));
  assert.ok(m.some((s) => s.endsWith('.d-info')));
  assert.ok(!m.some((s) => /\.r-insight/.test(s)));
});

/** circles of a card with n elements: on a phone (m), on the smallest card (n) and in full width (w) */
function circles(n: number, arc: number): { w: number; m: number; n: number; more: string[] } {
  const ids = Array.from({ length: n }, (_, i) => `light.l${i}`);
  const c: Any = new AnotherRoomCard();
  c.setConfig({ type: 'custom:not-another-room-card', name: 'R', arc, elements: ids });
  c.hass = hassOf(Object.fromEntries(ids.map((id) => [id, { state: 'on', attributes: { friendly_name: id } }])));
  const markup = flat(c.render());
  const orbs = [...markup.matchAll(/class="orb ([^"]*)"/g)].map((x) => x[1]).filter((x) => !/-only/.test(x));
  const without = (cls: string): number => orbs.filter((x) => !x.includes(cls)).length;
  const more = [...markup.matchAll(/class="orb (\w-only)"[\s\S]*?class="more-c[^"]*">([^<]*)</g)].map((x) => `${x[1]} ${x[2]}`);
  return { w: without('w-hide'), m: without('m-hide'), n: without('n-hide'), more };
}

test('#235 phone: at most five places on the arc, the rest as "+n" with the right number', () => {
  assert.deepEqual(circles(3, 180), { w: 3, m: 3, n: 3, more: [] });
  assert.deepEqual(circles(5, 180), { w: 5, m: 5, n: 2, more: ['n-only +3'] });
  assert.deepEqual(circles(7, 180), { w: 7, m: 4, n: 2, more: ['m-only +3', 'n-only +5'] });
  assert.deepEqual(circles(9, 180), { w: 6, m: 4, n: 2, more: ['w-only +3', 'm-only +5', 'n-only +7'] });
  // wide arcs: the lower circles would cover the name
  assert.deepEqual(circles(7, 270), { w: 7, m: 4, n: 2, more: ['m-only +3', 'n-only +5'] });
  assert.deepEqual(circles(8, 360), { w: 8, m: 4, n: 2, more: ['m-only +4', 'n-only +6'] });
});
