import { test } from 'node:test';
import assert from 'node:assert/strict';
import { minifyTemplates } from '../scripts/minify-templates.mjs';

test('template minifier: css and html literal parts shrink, expressions and plain strings stay', () => {
  const src = [
    "const a = css`",
    "  /* comment */",
    "  .x {",
    "    color: red;",
    "    width: calc(10px * var(--s));",
    "  }",
    "`;",
    "const b = html`<div class=\"a\">",
    "    ${cond ? html`<span>  x  </span>` : nothing}",
    "    ${'keep   this'}",
    "  </div>`;",
    "const c = `plain   ${x}   text`;",
    "// a comment with `backticks`",
    "const d = 'quote ` inside';",
  ].join('\n');
  const out = minifyTemplates(src);
  assert.ok(out.includes('css` .x{color:red;width:calc(10px * var(--s))}`'), out);
  assert.ok(out.includes('<span> x </span>'));
  assert.ok(out.includes("${'keep   this'}"));
  assert.ok(out.includes('`plain   ${x}   text`'));
  assert.ok(out.includes('// a comment with `backticks`'));
  assert.ok(out.includes("'quote ` inside'"));
});
