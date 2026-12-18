// #217: the generated parts of the docs (every message, the option reference for AI) match the source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pages } from '../scripts/docs-pages.mjs';

test('#217 generated doc pages are up to date (run: node scripts/docs-pages.mjs)', async () => {
  const want = await pages();
  assert.ok(Object.keys(want).length === 4);
  for (const [file, text] of Object.entries(want)) assert.equal(readFileSync(file, 'utf8'), text, `${file} is stale – run node scripts/docs-pages.mjs`);
});

test('#217 the option reference lists no removed option and every option of the editor', async () => {
  const want = await pages();
  const ref = Object.entries(want).find(([f]) => f.endsWith('mit-ki.md'))[1];
  for (const removed of ['layout:', 'icon_position:', 'remember_view:', 'flip_animation:', 'surface:']) assert.ok(!ref.includes(`\n${removed}`), removed);
  for (const key of ['shape:', 'size:', 'hints:', 'room_type:', 'absolute_humidity:', 'room_climate:', 'link:', 'channels:']) assert.ok(ref.includes(key), key);
});
