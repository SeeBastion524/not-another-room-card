import de from './de.js';
import en from './en.js';

export type Dict = Record<string, string>;
const DICTS: Record<string, Dict> = { de, en };

/** Localize a key; falls back to English, then to the key itself. `{name}` placeholders are replaced. */
export function localize(language: string | undefined, key: string, params?: Record<string, string | number>): string {
  const lang = (language ?? 'en').split('-')[0];
  let text = DICTS[lang]?.[key] ?? en[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) text = text.split(`{${k}}`).join(String(v));
  }
  return text;
}
