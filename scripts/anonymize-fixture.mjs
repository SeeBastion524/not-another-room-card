// Turn a raw HA export (scripts/export-fixture.js) plus card configurations into an anonymised fixture.
// Usage (after `npm test`, which builds .test-build):
//   node scripts/anonymize-fixture.mjs <raw.json> <cards.json> <out.json> [--name <fixture>] [--terms "Name1,WLAN,Ort"]
// cards.json: a JSON list of card configurations (type custom:not-another-room-card / -device-card).
// Never commit the raw export – only the output, after a look at it.
import { readFileSync, writeFileSync } from 'node:fs';
import { anonymize } from '../.test-build/src/core/anonymize.js';

const [rawPath, cardsPath, outPath, ...rest] = process.argv.slice(2);
if (!rawPath || !cardsPath || !outPath) {
  console.error('usage: node scripts/anonymize-fixture.mjs <raw.json> <cards.json> <out.json> [--name n] [--terms "a,b"]');
  process.exit(1);
}
const opt = (k) => {
  const i = rest.indexOf(k);
  return i >= 0 ? rest[i + 1] : undefined;
};
const raw = JSON.parse(readFileSync(rawPath, 'utf8'));
raw.cards = JSON.parse(readFileSync(cardsPath, 'utf8'));
const out = anonymize(raw, { name: opt('--name') ?? 'export', terms: (opt('--terms') ?? '').split(',').filter(Boolean) });
writeFileSync(outPath, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${outPath}: ${Object.keys(out.states).length} states, ${Object.keys(out.devices).length} devices, ${out.cards.length} cards`);
