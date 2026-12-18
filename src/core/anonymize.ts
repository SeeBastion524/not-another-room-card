import { PAUSE_LABEL_IDS } from './pause.js';
import type { Reason } from './reason.js';

// Anonymise a snapshot of HA (areas, devices, entities, states) together with card configurations – for test
// fixtures now (B1) and for the diagnostic export of the card later (B3). Pure, no DOM, no network.
//
// What stays: everything the card logic reads – domains, device classes, units, numeric values, registry
// structure (device ↔ entity ↔ via device), manufacturer/model/firmware, the technical words in entity ids that
// the card evaluates (humid, rssi, duty_cycle …).
// What goes: names of people, rooms and networks (→ neutral tokens), IP and MAC addresses, serial numbers,
// identifiers, URLs, tokens, coordinates, and every attribute that is not on the positive list.

export interface Snapshot {
  meta?: Record<string, unknown>;
  areas?: Record<string, Record<string, unknown>>;
  devices?: Record<string, Record<string, unknown>>;
  entities?: Record<string, Record<string, unknown>>;
  states: Record<string, { state: string; attributes?: Record<string, unknown>; last_changed?: string; last_updated?: string; last_reported?: string }>;
  cards?: unknown[];
}

export interface AnonymizeOptions {
  /** private words (people, networks, places) – replaced everywhere, case-insensitive, by stable tokens */
  terms?: string[];
  /** fixture name for meta */
  name?: string;
  /** the card's current reasons (B2) – rewritten with the same ids and names (diagnostic export, B3) */
  reasons?: Reason[];
  /** network clients (device trackers with an SSID) – default true; the export keeps them only for `clients:` */
  clients?: boolean;
  /** all entities of the gateways too (the health check reads them: "gateway offline", #177) – default false */
  gatewayEntities?: boolean;
  /** entity ids the snapshot does not know (missing entities in a config) get neutral ids too – default false */
  strictIds?: boolean;
}

/** an anonymised reason: like Reason, with neutral ids and names */
export type AnonReason = Omit<Reason, 'code'> & { code: string };

const ENTITY_ID = /^[a-z_]+\.[a-z0-9_]+$/;

/** attributes the card logic reads – everything else is dropped */
export const KEEP_ATTRIBUTES: ReadonlySet<string> = new Set([
  'device_class', 'unit_of_measurement', 'state_class', 'friendly_name', 'icon', 'supported_features', 'options',
  'hvac_modes', 'hvac_action', 'current_temperature', 'temperature', 'target_temp_high', 'target_temp_low',
  'min_temp', 'max_temp', 'target_temp_step', 'current_humidity', 'humidity', 'preset_mode', 'preset_modes',
  'fan_mode', 'fan_modes', 'temperature_unit', 'pressure', 'pressure_unit', 'wind_speed', 'wind_speed_unit',
  'battery_level', 'installed_version', 'latest_version', 'in_progress', 'release_summary',
  'current_position', 'current_tilt_position', 'brightness', 'color_mode', 'supported_color_modes', 'color_temp_kelvin',
  'min', 'max', 'step', 'mode', 'state_tomorrow', 'rssi_device', 'rssi_peer', 'duty_cycle', 'source_type',
  'essid', 'is_wired', 'status', 'fan_speed', 'fan_speed_list',
  // outdoor card (#194): weather entity and official warnings – levels and times, no region or free text
  'wind_gust_speed', 'uv_index', 'precipitation_unit', 'warning_count', 'awareness_level',
  // Battery Notes
  'battery_type', 'battery_quantity', 'battery_type_and_quantity', 'battery_low', 'battery_low_threshold', 'battery_last_replaced',
]);

/** never kept, even if a card refers to them */
const BLOCK_ATTRIBUTE = /(^|_)(ip|ips|ip_address|mac|bssid|hostname|host_name|host|latitude|longitude|gps_accuracy|access_token|entity_picture|serial|serial_number|token|password|url|address|oui)$/i;

/** technical words in entity ids that the card evaluates or that make a fixture readable */
const SAFE_WORDS: ReadonlySet<string> = new Set([
  'humidity', 'humid', 'feucht', 'feuchtigkeit', 'temperature', 'temperatur', 'absolute', 'rssi', 'duty', 'cycle',
  'battery', 'batterie', 'plus', 'low', 'window', 'fenster', 'door', 'tur', 'contact', 'power', 'leistung', 'energy',
  'energie', 'state', 'status', 'clients', 'rx', 'tx', 'latency', 'wan', 'co2', 'carbon', 'dioxide', 'heating',
  'level', 'signal', 'wifi', 'connection', 'cloud', 'firmware', 'update', 'led', 'error', 'problem', 'smoke', 'rauch',
  'occupancy', 'motion', 'illuminance', 'pressure', 'pollenflug', 'solar', 'pv1', 'pv2', 'pv3', 'pv4',
]);

const IPV4 = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const MAC = /\b[0-9a-f]{2}(?:[:-][0-9a-f]{2}){5}\b/gi;

const DEVICE_KEYS = ['manufacturer', 'model', 'sw_version', 'hw_version', 'entry_type', 'disabled_by'];
const ENTITY_KEYS = ['platform', 'entity_category', 'hidden', 'icon', 'display_precision', 'translation_key'];

/** every string in the cards that is an entity id known to the snapshot */
export function referencedEntities(cards: unknown[], states: Snapshot['states']): Set<string> {
  const out = new Set<string>();
  const walk = (v: unknown): void => {
    if (typeof v === 'string') {
      if (ENTITY_ID.test(v) && states[v]) out.add(v);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(cards);
  return out;
}

export function anonymize(raw: Snapshot, opts: AnonymizeOptions = {}): Required<Snapshot> & { reasons?: AnonReason[] } {
  const cards = (raw.cards ?? []) as unknown[];
  const devicesIn = raw.devices ?? {};
  const entitiesIn = raw.entities ?? {};
  const areasIn = raw.areas ?? {};

  // ---- private words → stable tokens (longest first, so "Zimmer Konrad" wins over "Konrad")
  const terms = [...new Set((opts.terms ?? []).map((t) => t.trim()).filter((t) => t.length >= 3))].sort((a, b) => b.length - a.length);
  // network names (SSIDs) are private too – the card cannot know them as such, so every SSID becomes "wlan<n>",
  // the same everywhere (client attributes and a `clients: { value: … }` filter alike)
  const ssids = new Set<string>();
  for (const st of Object.values(raw.states)) {
    const e = st.attributes?.essid;
    if (typeof e === 'string' && e.trim().length >= 3 && !terms.includes(e.trim())) ssids.add(e.trim());
  }
  const words = [...terms.map((t, i) => ({ t, token: `name${i + 1}` })), ...[...ssids].map((t, i) => ({ t, token: `wlan${i + 1}` }))].sort((x, y) => y.t.length - x.t.length);
  const termRe = words.map(({ t, token }) => ({ re: new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ _]/g, '[ _]'), 'gi'), token }));
  const scrub = (s: string): string => {
    let out = s.replace(IPV4, '0.0.0.0').replace(MAC, '00:00:00:00:00:00');
    for (const { re, token } of termRe) out = out.replace(re, token);
    return out;
  };

  // ---- selection: what the cards use, all entities of those devices (health reads them), their via devices,
  //      weather entities (automatic outdoor source) and network clients (connected-clients lists)
  const used = referencedEntities(cards, raw.states);
  const devs = new Set<string>();
  // a device card names its device directly (`device: <id>`)
  const walkDev = (v: unknown, key?: string): void => {
    if (typeof v === 'string') {
      if (key === 'device' && devicesIn[v]) devs.add(v);
    } else if (Array.isArray(v)) v.forEach((x) => walkDev(x));
    else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => walkDev(x, k));
  };
  walkDev(cards);
  for (const id of used) {
    const d = entitiesIn[id]?.device_id;
    if (typeof d === 'string') devs.add(d);
  }
  for (const [id, e] of Object.entries(entitiesIn)) if (typeof e.device_id === 'string' && devs.has(e.device_id)) used.add(id);
  for (const id of Object.keys(raw.states)) {
    if (id.startsWith('weather.')) used.add(id);
    if (opts.clients !== false && id.startsWith('device_tracker.') && raw.states[id].attributes?.essid !== undefined) used.add(id);
  }
  // via devices (gateways) as records, so "via" chains stay intact
  const gateways = new Set<string>();
  for (const d of [...devs]) {
    let via = devicesIn[d]?.via_device_id;
    while (typeof via === 'string' && !devs.has(via) && devicesIn[via]) {
      devs.add(via);
      gateways.add(via);
      via = devicesIn[via].via_device_id;
    }
  }
  if (opts.gatewayEntities) {
    for (const [id, e] of Object.entries(entitiesIn)) if (typeof e.device_id === 'string' && gateways.has(e.device_id) && raw.states[id]) used.add(id);
  }
  for (const id of used) {
    const d = entitiesIn[id]?.device_id;
    if (typeof d === 'string' && devicesIn[d]) devs.add(d);
  }

  // ---- ids
  const areaMap = new Map<string, string>();
  const areaOf = (a: unknown): string | null => {
    if (typeof a !== 'string' || !a) return null;
    if (!areaMap.has(a)) areaMap.set(a, `area${areaMap.size + 1}`);
    return areaMap.get(a)!;
  };
  const devMap = new Map<string, string>();
  [...devs].sort().forEach((d, i) => devMap.set(d, `dev${i + 1}`));
  const idMap = new Map<string, string>();
  [...used].sort().forEach((id, i) => {
    const [domain, obj] = id.split('.');
    const words = obj.split('_').filter((w) => SAFE_WORDS.has(w));
    idMap.set(id, `${domain}.e${i + 1}${words.length ? `_${words.join('_')}` : ''}`);
  });
  // entity ids the snapshot does not have (a missing entity in the config): neutral too, if asked
  const unknown = new Map<string, string>();
  const mapId = (id: string): string => {
    const known = idMap.get(id);
    if (known || !opts.strictIds || !ENTITY_ID.test(id)) return known ?? id;
    if (!unknown.has(id)) unknown.set(id, `${id.split('.')[0]}.unknown${unknown.size + 1}`);
    return unknown.get(id)!;
  };

  // ---- devices: neutral names, technical facts only
  const devName = new Map<string, string>();
  const devices: Record<string, Record<string, unknown>> = {};
  for (const [d, anon] of devMap) {
    const src = devicesIn[d] ?? {};
    const name = `Gerät ${anon.slice(3)}`;
    devName.set(d, String(src.name_by_user ?? src.name ?? ''));
    const out: Record<string, unknown> = { id: anon, name };
    for (const k of DEVICE_KEYS) if (src[k] !== undefined && src[k] !== null) out[k] = typeof src[k] === 'string' ? scrub(src[k] as string) : src[k];
    const via = src.via_device_id;
    out.via_device_id = typeof via === 'string' && devMap.has(via) ? devMap.get(via) : null;
    // only the card's own pause label survives (it changes the behaviour), other labels may carry names
    const labels = Array.isArray(src.labels) ? (src.labels as unknown[]).filter((l): l is string => typeof l === 'string' && PAUSE_LABEL_IDS.has(l)) : [];
    if (labels.length) out.labels = labels;
    out.area_id = areaOf(src.area_id);
    devices[anon] = out;
  }

  // ---- entities (registry)
  const entities: Record<string, Record<string, unknown>> = {};
  for (const id of used) {
    const src = entitiesIn[id];
    if (!src) continue;
    const out: Record<string, unknown> = {};
    if (typeof src.device_id === 'string' && devMap.has(src.device_id)) out.device_id = devMap.get(src.device_id);
    for (const k of ENTITY_KEYS) if (src[k] !== undefined && src[k] !== null) out[k] = src[k];
    if (src.area_id) out.area_id = areaOf(src.area_id);
    const labels = Array.isArray(src.labels) ? (src.labels as unknown[]).filter((l): l is string => typeof l === 'string' && PAUSE_LABEL_IDS.has(l)) : [];
    if (labels.length) out.labels = labels;
    entities[mapId(id)] = out;
  }

  // ---- attributes the cards ask for explicitly (`attribute: …`) are kept too, unless blocked
  const cardAttrs = new Set<string>();
  const walkAttr = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walkAttr);
    else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) {
        if (k === 'attribute' && typeof x === 'string') cardAttrs.add(x);
        walkAttr(x);
      }
    }
  };
  walkAttr(cards);
  const keepAttr = (k: string): boolean => !BLOCK_ATTRIBUTE.test(k) && (KEEP_ATTRIBUTES.has(k) || cardAttrs.has(k) || /^warning_\d+_(level|start|end)$/.test(k));

  // ---- states
  const states: Snapshot['states'] = {};
  for (const id of [...used].sort()) {
    const s = raw.states[id];
    if (!s) continue;
    const attributes: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(s.attributes ?? {})) {
      if (!keepAttr(k)) continue;
      attributes[k] = typeof v === 'string' ? scrub(v) : Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? scrub(x) : x)) : v;
    }
    // friendly name: neutral device name + the entity's own part ("Gerät 3 Luftfeuchtigkeit")
    const dev = entitiesIn[id]?.device_id;
    const fn = String(s.attributes?.friendly_name ?? '');
    if (typeof dev === 'string' && devMap.has(dev)) {
      const own = devName.get(dev) ?? '';
      const rest = own && fn.toLowerCase().startsWith(own.toLowerCase()) ? fn.slice(own.length).trim() : '';
      attributes.friendly_name = `${devices[devMap.get(dev)!].name}${rest ? ` ${scrub(rest)}` : ''}`;
    } else {
      attributes.friendly_name = `Entität ${mapId(id).split('.')[1].replace(/^e/, '')}`;
    }
    states[mapId(id)] = {
      state: scrub(s.state),
      attributes,
      ...(s.last_changed ? { last_changed: s.last_changed } : {}),
      ...(s.last_updated ? { last_updated: s.last_updated } : {}),
      ...(s.last_reported ? { last_reported: s.last_reported } : {}),
    };
  }

  // ---- areas
  const areas: Record<string, Record<string, unknown>> = {};
  for (const [a, anon] of areaMap) {
    const src = areasIn[a] ?? {};
    areas[anon] = { area_id: anon, name: `Bereich ${anon.slice(4)}`, ...(src.icon ? { icon: src.icon } : {}) };
  }

  // ---- cards: entity ids and areas mapped, card names neutral, every other text scrubbed
  let room = 0;
  const mapCard = (v: unknown, key?: string, depth = 0): unknown => {
    if (typeof v === 'string') {
      if (ENTITY_ID.test(v) && (idMap.has(v) || opts.strictIds)) return mapId(v);
      if (key === 'area') return areaOf(v);
      if (key === 'device' && devMap.has(v)) return devMap.get(v);
      return scrub(v);
    }
    if (Array.isArray(v)) return v.map((x) => mapCard(x, undefined, depth + 1));
    if (v && typeof v === 'object') {
      const o = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mapCard(x, k, depth + 1)]));
      if (depth === 1 && 'type' in o && typeof o.name === 'string') o.name = `Karte ${++room}`;
      return o;
    }
    return v;
  };
  const cardsOut = (mapCard(cards) as unknown[]) ?? [];

  // ---- reasons: same ids, gateway by its neutral device name, every other text scrubbed
  const reasons = opts.reasons?.map((r): AnonReason => {
    const out: AnonReason = { code: r.code, severity: r.severity };
    if (r.entity) out.entity = mapId(r.entity);
    if (r.device) out.device = devMap.get(r.device) ?? 'dev?';
    if (r.since !== undefined) out.since = r.since;
    if (r.values) {
      const gw = typeof r.values.gateway_id === 'string' ? devMap.get(r.values.gateway_id) : undefined;
      out.values = Object.fromEntries(
        Object.entries(r.values).map(([k, v]) => {
          if (typeof v === 'number') return [k, v];
          if (k === 'gateway_id') return [k, gw ?? 'dev?'];
          if (k === 'gateway') return [k, gw ? String(devices[gw].name) : 'Gateway'];
          return [k, v.split(',').map((x) => (ENTITY_ID.test(x) ? mapId(x) : scrub(x))).join(',')];
        }),
      );
    }
    return out;
  });

  return {
    meta: { name: opts.name ?? 'export', source: 'export', ...(raw.meta?.ha ? { ha: raw.meta.ha } : {}), ...(raw.meta?.now ? { now: raw.meta.now } : {}), notes: 'anonymisiert (src/core/anonymize.ts)' },
    areas,
    devices,
    entities,
    states,
    cards: cardsOut,
    ...(reasons ? { reasons } : {}),
  };
}
