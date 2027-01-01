// Clock times follow the time format of the user's HA profile (#255), and only one place writes them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { hourText, timeText, type Reader } from '../src/core/day.js';
import { clockLabel } from '../src/core/reason-context.js';
import { entityIcon } from '../src/core/icons.js';
import { SAFETY_ORDER } from '../src/core/safety.js';
import { watchedEntitiesChanged } from '../src/core/watch.js';

const user = (language: string, time_format?: string): Reader => ({ language, locale: { language, time_format } });
const plain = (s: string): string => s.replace(/[\u00a0\u202f]/g, ' ');
const at = (h: number, m = 0): number => new Date(2027, 0, 8, h, m).getTime();

test('clock time: by language, as chosen in the profile', () => {
  const t = at(14, 5);
  const cases: Array<[Reader, string]> = [
    [user('de'), '14:05'],
    [user('de', 'language'), '14:05'],
    [user('de', '24'), '14:05'],
    [user('de', '12'), '2:05 PM'],
    [user('en'), '2:05 PM'],
    [user('en', 'language'), '2:05 PM'],
    [user('en', '12'), '2:05 PM'],
    [user('en', '24'), '14:05'],
    [user('en-GB'), '14:05'],
    [user('xx-invalid-language-tag'), '14:05'],
  ];
  for (const [u, text] of cases) assert.equal(plain(timeText(t, u)).toUpperCase().replace(/ NACHM\.$/, ' PM'), text, JSON.stringify(u.locale));
});

test('clock time: "system" follows the browser, not the language', () => {
  const half = !!new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12;
  for (const lang of ['de', 'en']) assert.equal(timeText(at(14, 5), user(lang, 'system')), timeText(at(14, 5), user(lang, half ? '12' : '24')), lang);
});

test('clock time: midnight and noon', () => {
  assert.equal(timeText(at(0, 5), user('en', '24')), '00:05');
  assert.equal(plain(timeText(at(0, 5), user('en', '12'))), '12:05 AM');
  assert.equal(plain(timeText(at(12, 5), user('en', '12'))), '12:05 PM');
});

test('clock time: the zone of Home Assistant counts', () => {
  const t = Date.UTC(2027, 0, 8, 13, 47);
  assert.equal(timeText(t, user('en', '24'), 'Europe/Berlin'), '14:47');
  assert.equal(plain(timeText(t, user('en', '12'), 'America/New_York')), '8:47 AM');
});

test('clock time without a profile: the language of Home Assistant', () => {
  assert.equal(timeText(at(14, 5), { language: 'de' }), '14:05');
  assert.equal(plain(timeText(at(14, 5), { language: 'en' })), '2:05 PM');
});

test('full hour: never a bare number', () => {
  assert.equal(plain(hourText(at(22), user('de'))), '22 Uhr');
  assert.equal(plain(hourText(at(7), user('de'))), '07 Uhr');
  assert.equal(plain(hourText(at(22), user('en'))), '10 PM');
  assert.equal(plain(hourText(at(7), user('en', '24'))), '07:00');
});

test('a moment in a sentence: today the time, before that with the date', () => {
  const now = at(18);
  assert.equal(clockLabel(at(14, 5), user('en', '24'), now), '14:05');
  assert.equal(plain(clockLabel(at(14, 5) - 24 * 3600_000, user('de'), now)), '07.01., 14:05');
  assert.equal(plain(clockLabel(at(14, 5) - 24 * 3600_000, user('en', '24'), now)), '01/07, 14:05');
});

test('the profile changes: a card is drawn again – for nothing else in it', () => {
  const a = <any>{ states: {}, language: 'en', locale: { language: 'en', time_format: '12', number_format: 'x' } };
  const changed = (more: object): boolean => watchedEntitiesChanged(a, <any>{ ...a, ...more }, new Set());
  assert.equal(changed({ locale: { ...a.locale } }), false);
  assert.equal(changed({ locale: { ...a.locale, time_format: '24' } }), true);
  assert.equal(changed({ locale: { ...a.locale, language: 'de' } }), true);
  assert.equal(changed({ language: 'de' }), true);
});

test('only core/day.ts decides how a time is written', () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (f.includes('.') ? [join(dir, f)] : files(join(dir, f))));
  assert.ok(files('src').length > 40, 'the sources were found');
  const own = files('src').filter((f) => f.endsWith('.ts') && !f.endsWith('core/day.ts') && /toLocaleTimeString|hour: '(2-digit|numeric)'/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(own, []);
});

test('detectors: every safety class has an icon of its own, at rest and triggered', () => {
  const icon = (device_class: string, state: string, more = {}): string => entityIcon(<any>{ states: { 'binary_sensor.x': { entity_id: 'binary_sensor.x', state, attributes: { device_class, ...more } } } }, 'binary_sensor.x');
  for (const kind of SAFETY_ORDER) for (const state of ['off', 'on', 'unavailable']) assert.ok(!/radiobox|checkbox/.test(icon(kind, state)), `${kind} ${state}`);
  assert.equal(icon('smoke', 'off', { icon: 'mdi:star' }), 'mdi:star', 'the icon set in HA wins');
  assert.equal(icon('tamper', 'off'), 'mdi:radiobox-blank', 'others stay as they are');
});
