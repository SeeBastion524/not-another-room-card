// Bundles src/index.ts into a single ES module for Home Assistant.
// Usage: node scripts/build.mjs [--watch]
import { build, context } from 'esbuild';
import { readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { minifyTemplatesPlugin } from './minify-templates.mjs';
import { i18nPackPlugin } from './i18n-pack.mjs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
const outfile = 'dist/not-another-room-card.js';

/** @type {import('esbuild').BuildOptions} */
const options = {
  entryPoints: ['src/index.ts'],
  bundle: true,
  format: 'esm',
  target: 'es2021',
  minify: true,
  sourcemap: false,
  legalComments: 'none',
  outfile,
  define: { __VERSION__: JSON.stringify(pkg.version) },
  logLevel: 'info',
  // the dictionaries with every key once (#224) – before the template minifier, whose onLoad would take the file first
  plugins: [i18nPackPlugin, minifyTemplatesPlugin],
};

if (process.argv.includes('--watch')) {
  const ctx = await context({ ...options, minify: false, sourcemap: 'inline' });
  await ctx.watch();
  console.log('watching …');
} else {
  await build(options);
  // Performance budget (concept §12): core bundle <= 100 kB gzip (50 → 60 on 05.12.2026, → 100 on 08.12.2026, user
  // decision – stay lean anyway: a clean-up pass before publishing simplifies or removes what is not needed).
  const raw = statSync(outfile).size;
  const gz = gzipSync(readFileSync(outfile)).length;
  const budget = 100 * 1024;
  console.log(`bundle: ${(raw / 1024).toFixed(1)} kB raw, ${(gz / 1024).toFixed(1)} kB gzip (budget ${budget / 1024} kB)`);
  if (gz > budget) {
    console.error('Bundle exceeds performance budget.');
    process.exit(1);
  }
}
