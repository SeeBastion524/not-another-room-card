// Shared by the fixture runner and the diagnostic round trip: the fixture format and a Home Assistant stand-in.
type Any = Record<string, any>;

export interface Fixture {
  meta: { name: string; source: 'constructed' | 'export'; ha?: string; now: string; notes?: string };
  areas?: Any;
  devices?: Any;
  entities?: Any;
  states: Any;
  cards: Any[];
}

/** the plain text a template shows: markup, attributes and property bindings dropped */
export function textOf(v: unknown): string {
  if (v === null || v === undefined || typeof v === 'symbol' || typeof v === 'boolean') return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (Array.isArray(v)) return v.map(textOf).join(' ');
  const t = v as Any;
  if (Array.isArray(t.strings) && Array.isArray(t.values)) {
    // values inside a tag (attributes, .props, @events) vanish together with the tag
    let raw = '';
    t.strings.forEach((s: string, i: number) => {
      raw += s;
      if (i < t.values.length) raw += `\u0000${i}\u0001`;
    });
    let out = '';
    let inTag = false;
    for (let k = 0; k < raw.length; k++) {
      const ch = raw[k];
      if (ch === '<') inTag = true;
      if (ch === '\u0000') {
        const end = raw.indexOf('\u0001', k);
        const idx = Number(raw.slice(k + 1, end));
        if (!inTag) out += ` ${textOf(t.values[idx])} `;
        k = end;
        continue;
      }
      if (!inTag) out += ch;
      if (ch === '>') {
        inTag = false;
        out += ' ';
      }
    }
    return out;
  }
  return '';
}

export const tidy = (s: string): string => s.replace(/\s+/g, ' ').trim();

export function hassOf(f: Fixture): Any {
  const states = Object.fromEntries(
    Object.entries(f.states).map(([id, s]: [string, Any]) => [
      id,
      { entity_id: id, attributes: {}, last_changed: f.meta.now, last_updated: f.meta.now, ...s },
    ]),
  );
  const entities = Object.fromEntries(Object.entries(f.entities ?? {}).map(([id, e]: [string, Any]) => [id, { entity_id: id, ...e }]));
  return {
    states,
    entities,
    devices: f.devices ?? {},
    areas: f.areas ?? {},
    language: 'de',
    locale: { language: 'de', number_format: 'language', time_format: '24' },
    config: { version: f.meta.ha ?? '2026.12.0', unit_system: { temperature: '°C' } },
    user: { is_admin: true },
    // like HA: German number format, unit behind it
    formatEntityState: (s: Any, v?: string) => {
      const raw = v ?? s.state;
      const n = Number(raw);
      if (raw === '' || Number.isNaN(n)) return raw;
      const unit = s.attributes?.unit_of_measurement;
      return `${n.toLocaleString('de-DE', { maximumFractionDigits: 2 })}${unit ? ` ${unit}` : ''}`;
    },
    // HA's signature: (stateObj, attribute, value?) – without value it reads the attribute itself
    formatEntityAttributeValue: (s: Any, a: string, v?: unknown) => String(v ?? s.attributes?.[a]),
    formatEntityAttributeName: (_s: Any, a: string) => a,
    callService: async () => undefined,
    // no history / forecast in stage 1 – learning, flaky and airing stay out (C2)
    callWS: async () => ({}),
  };
}
