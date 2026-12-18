// Shared helpers for the UI tests: a fixed clock, a minimal `hass`, templates as plain text.
import { ArcDetailSheet } from '../src/sheet/detail-sheet.js';

export type Any = Record<string, any>;

export const NOW = Date.parse('2026-12-14T12:00:00.000Z');
export const MIN = 60_000;
export const HOUR = 60 * MIN;

/** a template as plain markup with every value filled in (attributes included) */
export function flat(v: unknown): string {
  if (v === null || v === undefined || typeof v === 'symbol' || typeof v === 'boolean' || typeof v === 'function') return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (Array.isArray(v)) return v.map(flat).join('');
  const t = v as Any;
  if (Array.isArray(t.strings) && Array.isArray(t.values)) return t.strings.map((s: string, i: number) => s + (i < t.values.length ? flat(t.values[i]) : '')).join('');
  return '';
}

/** visible text of a template */
export const text = (v: unknown): string => flat(v).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

/** classes of the first element with this class */
export const classesOf = (v: unknown, cls: string): string =>
  new RegExp(`class="([^"]*\\b${cls}\\b[^"]*)"`).exec(flat(v))?.[1].replace(/\s+/g, ' ').trim() ?? '';

export interface HassOptions {
  /** history per entity: [{ s, lu }] as the recorder answers */
  history?: Any;
  unit?: '°C' | '°F';
  language?: 'de' | 'en';
  /** answer of `weather.get_forecasts` per weather entity */
  forecast?: Any;
}

/** a minimal `hass`: states get entity_id, last_changed/last_updated (NOW unless given) and attributes */
export function hassOf(states: Any, o: HassOptions = {}): Any {
  for (const [k, s] of Object.entries(states)) states[k] = { entity_id: k, last_changed: new Date(NOW).toISOString(), last_updated: new Date(NOW).toISOString(), attributes: {}, ...(s as Any) };
  const language = o.language ?? 'de';
  return {
    states,
    entities: {},
    devices: {},
    areas: {},
    language,
    locale: { language, number_format: 'language', time_format: '24' },
    config: { version: '2026.12.0', unit_system: { temperature: o.unit ?? '°C' } },
    user: { is_admin: true },
    formatEntityState: (s: Any) => s.state,
    formatEntityAttributeValue: (s: Any, a: string, v?: unknown) => String(v ?? s.attributes?.[a]),
    formatEntityAttributeName: (_s: Any, a: string) => a,
    callService: async () => undefined,
    callWS: async (msg: Any) => {
      if (msg.type === 'history/history_during_period') return Object.fromEntries((msg.entity_ids ?? []).map((id: string) => [id, o.history?.[id] ?? []]));
      if (msg.service === 'get_forecasts') return { response: Object.fromEntries(Object.entries(o.forecast ?? {}).map(([id, f]) => [id, { forecast: f }])) };
      return {};
    },
  };
}

/** call, let pending history requests settle, call again – the second answer is the one with history */
export async function settle<T>(f: () => T): Promise<T> {
  f();
  await new Promise((res) => setTimeout(res, 0));
  await new Promise((res) => setTimeout(res, 0));
  return f();
}

/** a detail window for a request, without the DOM */
export function sheetFor(card: Any, req: Any, tab = 'control'): Any {
  const s: Any = Object.create(ArcDetailSheet.prototype);
  Object.defineProperty(s, 'hass', { value: card.hass, writable: true });
  Object.defineProperty(s, 'req', { value: req, writable: true });
  Object.defineProperty(s, '_tab', { value: tab, writable: true });
  s._pending = new Map();
  return s;
}
