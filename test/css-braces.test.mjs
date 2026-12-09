import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// A stray "}" in a css`` block silently drops the next rule in the browser (radial labels stacked, 05.12.).
function check(file) {
  const src = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  const bad = [];
  let depth = 0;
  let inCss = false;
  let line = 1;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '\n') line++;
    if (!inCss && src.startsWith('css`', i)) {
      inCss = true;
      depth = 0;
      i += 3;
      continue;
    }
    if (!inCss) continue;
    if (c === '`') {
      if (depth !== 0) bad.push(`unbalanced block ending line ${line}`);
      inCss = false;
      continue;
    }
    if (c === '$' && src[i + 1] === '{') {
      let d = 1;
      i += 2;
      while (d && i < src.length) {
        if (src[i] === '{') d++;
        else if (src[i] === '}') d--;
        if (src[i] === '\n') line++;
        i++;
      }
      i--;
      continue;
    }
    if (c === '{') depth++;
    if (c === '}' && --depth < 0) {
      bad.push(`stray } at line ${line}`);
      depth = 0;
    }
  }
  return bad;
}

test('css blocks have balanced braces', () => {
  for (const f of ['src/styles.ts', 'src/sheet/detail-sheet.ts']) assert.deepEqual(check(f), [], f);
});
