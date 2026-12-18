// #224: the build packs the dictionaries with every key once – the bundle must say exactly what the sources say.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IMPORTS, packCode, packIndex } from '../scripts/i18n-pack.mjs';
import de from '../.test-build/src/i18n/de.js';
import en from '../.test-build/src/i18n/en.js';

/** run the generated code and get its dictionaries back */
async function unpack(code) {
  const mod = await import(`data:text/javascript;base64,${Buffer.from(`${code}export { de, en };`).toString('base64')}`);
  return { de: mod.de, en: mod.en };
}

test('#224 packed dictionaries are the sources, key for key', async () => {
  const p = await unpack(packCode(de, en));
  assert.deepEqual(p.de, { ...de });
  assert.deepEqual(p.en, { ...en });
  assert.ok(Object.keys(p.en).length > 500, 'the real dictionaries');
});

test('#224 a key only English has stays missing in German – localize() falls back to English as before', async () => {
  const p = await unpack(packCode({ a: 'A-de' }, { a: 'A-en', b: 'B-en' }));
  assert.deepEqual(p.de, { a: 'A-de' });
  assert.deepEqual(p.en, { a: 'A-en', b: 'B-en' });
  assert.ok(!('b' in p.de));
});

test('#224 texts with quotes, line breaks, placeholders and non-ASCII survive', async () => {
  const tricky = { 'x.y': 'Fenster „Süd“ – {since}\nzweite Zeile \\ "quoted" `tick` ${not}' };
  const p = await unpack(packCode(tricky, tricky));
  assert.deepEqual(p.de, tricky);
});

test('#224 the build stops when the imports in index.ts change, instead of packing nothing', () => {
  const src = readFileSync(new URL('../src/i18n/index.ts', import.meta.url), 'utf8');
  assert.ok(src.includes(IMPORTS), 'index.ts has the imports the plugin replaces');
  assert.ok(!packIndex(src, de, en).includes("from './de.js'"));
  assert.throws(() => packIndex(src.replace(IMPORTS, "import de from './de.js';\nimport en from './english.js';\n"), de, en), /imports of de\/en/);
});

test('#224 end to end: index.ts built with the plugin says every text as the sources do', async () => {
  const { build } = await import('esbuild');
  const { i18nPackPlugin } = await import('../scripts/i18n-pack.mjs');
  const r = await build({ entryPoints: [new URL('../src/i18n/index.ts', import.meta.url).pathname], bundle: true, format: 'esm', write: false, minify: true, plugins: [i18nPackPlugin], logLevel: 'silent' });
  const out = r.outputFiles[0].text;
  assert.ok(!out.includes('"ui.target":"Sollwert"') && !/ui\.target["']?:\s*["']Sollwert/.test(out), 'no dictionary object literal left');
  const { localize } = await import(`data:text/javascript;base64,${Buffer.from(out).toString('base64')}`);
  for (const k of Object.keys(en)) {
    assert.equal(localize('en', k), en[k], k);
    assert.equal(localize('de', k), de[k] ?? en[k], k);
    assert.equal(localize('de-AT', k), de[k] ?? en[k], k);
  }
  assert.equal(localize('de', 'sheet.via_gateway', { name: 'Hub' }), 'über Hub – offline');
  assert.equal(localize('fr', 'ui.target'), en['ui.target'], 'other languages fall back to English');
});
