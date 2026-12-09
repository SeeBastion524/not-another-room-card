// Shrinks the literal parts of Lit's tagged templates (css`…`, html`…`, svg`…`) in our own sources:
// comments out, whitespace runs to one space, no spaces around CSS punctuation. Expressions ${…} stay
// untouched (nested templates inside them are processed too). No dependency – a small scanner instead of
// a parser, used only on files that need it. esbuild's minify does not touch template contents.

const TAGS = new Set(['css', 'html', 'svg']);

function minifyCss(s) {
  return s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};,])\s*/g, '$1')
    .replace(/:\s+/g, ':')
    .replace(/;}/g, '}');
}

function minifyMarkup(s) {
  return s.replace(/\s+/g, ' ');
}

/** returns the tag directly before a backtick at position i (css / html / svg) or '' */
function tagBefore(src, i) {
  let j = i - 1;
  while (j >= 0 && /\s/.test(src[j])) j--;
  let k = j;
  while (k >= 0 && /[A-Za-z0-9_$]/.test(src[k])) k--;
  const word = src.slice(k + 1, j + 1);
  return TAGS.has(word) ? word : '';
}

/**
 * Scans code starting at i until `stop` (a '}' at depth 0 when inside ${…}, or end of input) and returns
 * [output, nextIndex]. Strings, comments and templates are copied; tagged templates are minified.
 */
function scanCode(src, i, insideExpr) {
  let out = '';
  let depth = 0;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (insideExpr && c === '}' && depth === 0) return [out, i];
    if (c === '{') depth++;
    else if (c === '}') depth--;
    if (c === '/' && n === '/') {
      const end = src.indexOf('\n', i);
      const stop = end === -1 ? src.length : end;
      out += src.slice(i, stop);
      i = stop;
      continue;
    }
    if (c === '/' && n === '*') {
      const end = src.indexOf('*/', i + 2);
      const stop = end === -1 ? src.length : end + 2;
      out += src.slice(i, stop);
      i = stop;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < src.length && src[j] !== c) j += src[j] === '\\' ? 2 : 1;
      out += src.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (c === '`') {
      const [t, next] = scanTemplate(src, i, tagBefore(src, i));
      out += t;
      i = next;
      continue;
    }
    out += c;
    i++;
  }
  return [out, i];
}

/** template starting at the backtick at i; returns [output, index after the closing backtick] */
function scanTemplate(src, i, tag) {
  let out = '`';
  let chunk = '';
  const flush = () => {
    out += tag === 'css' ? minifyCss(chunk) : tag ? minifyMarkup(chunk) : chunk;
    chunk = '';
  };
  i++;
  while (i < src.length) {
    const c = src[i];
    if (c === '\\') {
      chunk += src.slice(i, i + 2);
      i += 2;
      continue;
    }
    if (c === '`') {
      flush();
      return [out + '`', i + 1];
    }
    if (c === '$' && src[i + 1] === '{') {
      flush();
      const [expr, next] = scanCode(src, i + 2, true);
      out += '${' + expr + '}';
      i = next + 1;
      continue;
    }
    chunk += c;
    i++;
  }
  throw new Error('unterminated template literal');
}

export function minifyTemplates(src) {
  return scanCode(src, 0, false)[0];
}

/** esbuild plugin: applies minifyTemplates to our TypeScript sources */
export const minifyTemplatesPlugin = {
  name: 'minify-templates',
  setup(build) {
    build.onLoad({ filter: /[\\/]src[\\/].*\.ts$/ }, async (args) => {
      const { readFile } = await import('node:fs/promises');
      const src = await readFile(args.path, 'utf8');
      return { contents: minifyTemplates(src), loader: 'ts' };
    });
  },
};
