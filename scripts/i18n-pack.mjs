// Packs the German and English dictionaries into the bundle with every key once (#224). The sources stay two plain
// files (src/i18n/de.ts, en.ts); only the build replaces their two imports in src/i18n/index.ts by one key list and
// the values interleaved de/en. Why: gzip looks back only 32 kB – the two dictionaries lay ~35 kB apart, so their
// 520 shared keys (~22 kB) were stored twice. Gain (18.12.2026): −13 kB raw, −2.9 kB gzip. No dependency.
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

/** the two imports this plugin replaces – a different line in index.ts stops the build instead of passing silently */
export const IMPORTS = "import de from './de.js';\nimport en from './en.js';\n";

/** code that builds `de` and `en` from one key list and the interleaved values – the same objects as the sources */
export function packCode(de, en) {
  const keys = [...new Set([...Object.keys(en), ...Object.keys(de)])];
  for (const k of keys) {
    if (k.includes('\n') || k === '__proto__') throw new Error(`i18n-pack: key ${JSON.stringify(k)} cannot be packed`);
  }
  const values = keys.flatMap((k) => [k in de ? de[k] : null, k in en ? en[k] : null]);
  return (
    `const K=${JSON.stringify(keys.join('\n'))}.split('\\n'),V=${JSON.stringify(values)},de={},en={};` +
    `K.forEach((k,i)=>{const d=V[2*i],e=V[2*i+1];if(d!=null)de[k]=d;if(e!=null)en[k]=e});\n`
  );
}

/** src/i18n/index.ts with the two imports replaced by the packed dictionaries */
export function packIndex(src, de, en) {
  if (!src.includes(IMPORTS)) throw new Error('i18n-pack: the imports of de/en in src/i18n/index.ts changed – adjust scripts/i18n-pack.mjs');
  return src.replace(IMPORTS, packCode(de, en));
}

/** a dictionary source (TypeScript, `export default { … }`) as an object */
async function load(file) {
  const r = await build({ entryPoints: [file], bundle: true, format: 'esm', write: false, logLevel: 'silent' });
  return (await import(`data:text/javascript;base64,${Buffer.from(r.outputFiles[0].text).toString('base64')}`)).default;
}

export const i18nPackPlugin = {
  name: 'i18n-pack',
  setup(b) {
    b.onLoad({ filter: /[\\/]src[\\/]i18n[\\/]index\.ts$/ }, async (args) => {
      const dir = args.path.replace(/index\.ts$/, '');
      const [de, en] = await Promise.all([load(`${dir}de.ts`), load(`${dir}en.ts`)]);
      return { contents: packIndex(readFileSync(args.path, 'utf8'), de, en), loader: 'ts', watchFiles: [`${dir}de.ts`, `${dir}en.ts`] };
    });
  },
};
