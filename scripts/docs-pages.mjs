// Generated parts of the documentation (#217) – written between markers in the Markdown pages, so the prose around
// them stays hand-written and the generated part never goes stale:
//   <!-- GENERATED:messages --> … <!-- /GENERATED -->   every sentence the card can say, from the dictionaries
//   <!-- GENERATED:reference --> … <!-- /GENERATED -->  every YAML option with type, allowed values and default,
//                                                         from src/core/config/types.ts and normalize.ts
// `node scripts/docs-pages.mjs` writes the pages; `--check` only compares (the test does that).
import { build } from 'esbuild';
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PAGES = {
  de: { messages: 'website/meldungen.md', reference: 'website/mit-ki.md' },
  en: { messages: 'website-en/messages.md', reference: 'website-en/with-ai.md' },
};

async function dict(lang) {
  const r = await build({ entryPoints: [join(ROOT, `src/i18n/${lang}.ts`)], bundle: true, format: 'esm', write: false, logLevel: 'silent' });
  return (await import(`data:text/javascript;base64,${Buffer.from(r.outputFiles[0].text).toString('base64')}`)).default;
}

// ---------- messages ----------

const GROUPS = [
  { key: 'safety', match: (k) => k.startsWith('reason.safety.'), de: 'Sicherheit – der ganze Raum wird rot', en: 'Safety – the whole room turns red' },
  { key: 'regulation', match: (k) => k.startsWith('reason.regulation.'), de: 'Heizung', en: 'Heating' },
  { key: 'climate', match: (k) => /^reason\.(climate|air)\./.test(k), de: 'Raumklima: Feuchte, Schimmel, Luft', en: 'Room climate: humidity, mould, air' },
  { key: 'cold', match: (k) => k.startsWith('reason.cold.'), de: 'Kühlschrank und Gefrieren', en: 'Fridge and freezer' },
  { key: 'weather', match: (k) => k.startsWith('reason.weather.'), de: 'Außenbereich', en: 'Outdoors' },
  { key: 'device', match: (k) => k.startsWith('reason.device.'), de: 'Geräte – Rückseite und Abzeichen', en: 'Devices – back side and badges' },
  { key: 'rule', match: (k) => /^reason\.(rule|duty|deviation|signal|color)\./.test(k), de: 'Farben aus deinen Regeln', en: 'Colours from your rules' },
  { key: 'line', match: (k) => k.startsWith('line.'), de: 'Hinweiszeile unter den Werten (Kurzform)', en: 'Hint line under the values (short form)' },
  { key: 'sheet', match: (k) => /^(climate|airing|air|cold)\./.test(k), de: 'Im Raumklima-Fenster', en: 'In the climate window' },
];

/** `{since}` → `…`; `{which}` (the window's name, only among several) disappears */
const show = (t) =>
  String(t)
    .replace(/\{which\}/g, '')
    .replace(/\{[a-z_]+\}/g, '…')
    .replace(/\|/g, '\\|')
    .replace(/\n/g, ' ')
    .trim();

function messages(lang, d) {
  const out = [];
  for (const g of GROUPS) {
    const keys = Object.keys(d).filter((k) => g.match(k));
    if (!keys.length) continue;
    const rows = [...new Map(keys.map((k) => [show(d[k]), k])).entries()]
      .filter(([text]) => text && text !== '…')
      .sort(([a], [b]) => a.localeCompare(b, lang));
    out.push(`### ${g[lang]}`, '', lang === 'de' ? '| Text | Schlüssel |' : '| Text | Key |', '|---|---|');
    for (const [text, k] of rows) out.push(`| ${text} | \`${k}\` |`);
    out.push('');
  }
  return out.join('\n');
}

// ---------- options reference ----------

function walk(dir) {
  return readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : f.endsWith('.ts') ? [join(dir, f)] : []));
}

/** option → { values, fallback } from the `oneOf(…, CONST, 'default')` calls of the normalisation */
function choices() {
  const src = walk(join(ROOT, 'src/core')).map((f) => readFileSync(f, 'utf8')).join('\n');
  const consts = {};
  for (const m of src.matchAll(/const ([A-Z_]+)(?::[^=]+)? = \[([^\]]*)\]/g)) consts[m[1]] = [...m[2].matchAll(/'([^']*)'/g)].map((x) => x[1]);
  const out = {};
  for (const m of src.matchAll(/oneOf(?:<[^>]*>)?\([^,]+,\s*(?:'([a-z_]+)'|`\$\{p\}\.([a-z_]+)`)[^;]*?,\s*([A-Z_]+),\s*'([^']*)'\)/g)) {
    const name = m[1] ?? m[2];
    if (consts[m[3]]) out[name] ??= { values: consts[m[3]], fallback: m[4] };
  }
  const removed = consts.REMOVED ?? [];
  // the same name with other values per place, and options read by their own function
  const at = (iface, key, c, fallback) => (out[`${iface}.${key}`] = { values: consts[c] ?? c, fallback });
  at('RawElement', 'show', 'SHOW', 'always');
  at('RawHeaderItem', 'show', 'HEADER_SHOW', 'always');
  at('RawActuators', 'display', 'DISPLAYS', 'segments');
  at('RawRoomCardConfig', 'arrange', ['priority', 'sequence'], 'priority');
  at('RawRoomCardConfig', 'display', ['details', 'overview'], 'details');
  return { out, removed };
}

/** the keys of an interface: name, type, the comment above */
function iface(src, name) {
  const body = new RegExp(`export interface ${name}\\b[^{]*\\{([\\s\\S]*?)\\n\\}`).exec(src)?.[1] ?? '';
  const keys = [];
  let doc = '';
  let open = false;
  for (const raw of body.split('\n')) {
    const line = raw.trim();
    if (open || line.startsWith('/**')) {
      // a doc comment, one line or several
      const text = line.replace(/^\/\*\*/, '').replace(/\*\/$/, '').replace(/^\*\s?/, '').trim();
      doc = open ? `${doc} ${text}`.trim() : text;
      open = !line.endsWith('*/');
      continue;
    }
    const k = /^ {2}([a-z_]+)(\?)?:\s*(.+?);\s*$/.exec(raw);
    if (k) keys.push({ key: k[1], optional: !!k[2], type: k[3], doc }), (doc = '');
    else if (line && !line.startsWith('//')) doc = '';
  }
  return keys;
}

function reference() {
  const src = readFileSync(join(ROOT, 'src/core/config/types.ts'), 'utf8');
  const { out: ch, removed } = choices();
  const typeOf = (k, name) => {
    const c = ch[`${name}.${k.key}`] ?? ch[k.key];
    if (k.key === 'color') return 'colour rule – { state: { on: ok }, default: warn } | { steps: [{ from: 80, color: warn }] } | { entity, state: {…} }';
    if (k.key === 'tap_action' || k.key === 'hold_action') return 'HA action – { action: navigate | perform-action | url | more-info | toggle | none, … }';
    if (c) return `${c.values.join(' | ')}  (default ${c.fallback})`;
    return k.type.replace(/RawMember/g, 'entity').replace(/RawTile/g, 'tile').replace(/RawChannel/g, 'channel').replace(/RawActuators/g, 'actuators').replace(/\s+/g, ' ');
  };
  const block = (title, name, indent, skip = []) => {
    const lines = [`${indent}# ${title}`];
    for (const k of iface(src, name)) {
      if (removed.includes(k.key) || skip.includes(k.key)) continue;
      lines.push(`${indent}${k.key}: ${typeOf(k, name)}${k.doc ? `   # ${k.doc}` : ''}`);
    }
    return lines.join('\n');
  };
  return [
    '```yaml',
    '# Not Another Room Card – every YAML option (generated from the source). Comments in English.',
    '# A header value or element may also be just an entity id: "- sensor.x".',
    'type: custom:not-another-room-card        # or custom:not-another-device-card (see the end)',
    block('card', 'RawRoomCardConfig', '', ['type', 'header', 'elements']),
    'header:                                   # values at the top, the first is the big one',
    '  - ' + block('header value', 'RawHeaderItem', '    ').trimStart(),
    'elements:                                 # the circles around the room icon',
    '  - ' + block('element (circle)', 'RawElement', '    ').trimStart(),
    '# channels (in a header value or an element) – a thermostat or a cooling zone:',
    'channels:',
    '  - ' + block('channel', 'RawChannel', '    ').trimStart(),
    '# actuators (valves) as an object:',
    block('actuators', 'RawActuators', '  '),
    '# tiles (running totals in a detail window):',
    block('tile', 'RawTile', '  '),
    '# device card (custom:not-another-device-card): the options of the room card, plus',
    'device: string                            # the device id – or:',
    'entity: string                            # any entity of the device; the card finds the device',
    'link: string                              # its connection: router entry (cloud devices) or the switch that turns it on and off',
    'info: list                                # lines under the card: { entity, attribute?, icon? } or { key: firmware | model | … }',
    '```',
  ].join('\n');
}

// ---------- write / check ----------

function replaceBetween(text, name, content) {
  const re = new RegExp(`(<!-- GENERATED:${name} -->)[\\s\\S]*?(<!-- /GENERATED -->)`);
  if (!re.test(text)) throw new Error(`docs-pages: marker <!-- GENERATED:${name} --> missing`);
  return text.replace(re, `$1\n\n${content}\n\n$2`);
}

export async function pages() {
  const out = {};
  const ref = reference();
  for (const lang of ['de', 'en']) {
    const d = await dict(lang);
    const m = join(ROOT, PAGES[lang].messages);
    const r = join(ROOT, PAGES[lang].reference);
    out[m] = replaceBetween(readFileSync(m, 'utf8'), 'messages', messages(lang, d));
    out[r] = replaceBetween(readFileSync(r, 'utf8'), 'reference', ref);
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv.includes('--check');
  let stale = 0;
  for (const [file, text] of Object.entries(await pages())) {
    if (readFileSync(file, 'utf8') === text) continue;
    if (check) {
      console.error(`stale: ${file}`);
      stale++;
    } else writeFileSync(file, text);
  }
  if (stale) process.exit(1);
  console.log(check ? 'docs pages up to date' : 'docs pages written');
}
