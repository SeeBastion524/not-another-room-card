// Device health, minimal v0.1 set (concept §11): unreachable entities and device batteries.
// Drives the dog-ear tint (neutral / warn / crit) and the device back side. Pure logic, unit-tested.
import type { HassDevice, HassEntity, HassEntityRegistryEntry } from './types.js';
import { deviceName, groupByDevice, isRouterTracker, type DeviceGroup } from './devices.js';
import { num } from './channel.js';
import type { Reason } from './reason.js';
import { clock } from './clock.js';

export type HealthLevel = 'ok' | 'warn' | 'crit';

// The device reasons (codes in docs/reasons.md):
// device.missing / device.unavailable (crit) · device.disconnected (crit: its router tracker says it left the network,
// #207) · device.dormant (its network is switched off on purpose) and
// device.paused (expected offline) – both "paused", never an error · device.problem (a problem sensor: problem /
// tamper → warn, smoke, gas … → crit) · device.update (info, does not change the level) · device.stale (nothing
// reported for too long) · device.flaky (back online, but dropped out repeatedly in 24 h) · device.battery_low /
// device.battery_critical · device.updating (info: an update is installing, #210) · device.service_down (info: an online service – weather, warnings, cloud – is not
// reachable; services never colour anything, #209).

export interface DeviceHealth extends DeviceGroup {
  level: HealthLevel;
  reasons: Reason[];
  /** device battery entity (shown even when ok) */
  battery?: { entity: string; value?: number; low: boolean; type?: string; replaced?: string };
  /** newest report of any of its entities (ms), if known */
  lastSeen?: number;
  /** an online service (HA: entry_type "service") – never coloured (#209) */
  service?: boolean;
  /** not working right now, but no fault (paused, its network switched off, a service down): a grey dot */
  quiet?: boolean;
}

/** default: a device silent for more than a day is suspicious */
export const STALE_HOURS = 24;

export interface HealthOptions {
  paused?: ReadonlySet<string>;
  /** 0 = off */
  staleHours?: number;
  now?: number;
  /** per-device limit (learned) or 'pending' while it is being learned – default: staleHours */
  limitFor?: (deviceId: string, lastSeen: number, baseMs: number) => number | 'pending';
  /** connection quality of a device over 24 h, if known and not fine */
  /** entities that may be unavailable right now (their device's link is switched off) */
  dormant?: ReadonlySet<string>;
  flaky?: (deviceId: string) => { entity: string; outages: number; downMs: number; level: Exclude<HealthLevel, 'ok'> } | undefined;
  /** the device's connection entity – the same one the reachability uses (#207) */
  linkOf?: (deviceId: string) => string | undefined;
}

/** the device (or this entity of it) is not reporting right now – for whatever reason */
const OFFLINE_CODES: ReadonlySet<string> = new Set(['device.missing', 'device.unavailable', 'device.disconnected', 'device.service_down', 'device.paused', 'device.dormant']);

export const BATTERY_WARN = 25;
export const BATTERY_CRIT = 10;

const RANK: Record<HealthLevel, number> = { ok: 0, warn: 1, crit: 2 };

export function worst(levels: Iterable<HealthLevel>): HealthLevel {
  let w: HealthLevel = 'ok';
  for (const l of levels) if (RANK[l] > RANK[w]) w = l;
  return w;
}

/** device classes of binary sensors that report a device problem, with their level */
export const PROBLEM_CLASSES: Readonly<Record<string, Exclude<HealthLevel, 'ok'>>> = {
  problem: 'warn',
  // connection sensors (Wi-Fi, cloud, gateway link): a problem while they are OFF
  connectivity: 'warn',
  tamper: 'warn',
  safety: 'crit',
  smoke: 'crit',
  gas: 'crit',
  carbon_monoxide: 'crit',
  moisture: 'crit',
};

export interface HealthIndex {
  batteries: Map<string, string[]>;
  /** device → Battery Notes "battery low" sensors (#163): their threshold decides amber, their notes are info */
  notes?: Map<string, string[]>;
  /** device → binary sensors with a problem device class */
  problems: Map<string, string[]>;
  /** device → update entities (firmware) */
  updates: Map<string, string[]>;
  /** device → all its entities (for the last report: signal, link, diagnostics report more often) */
  all: Map<string, string[]>;
}

/**
 * Everything the health check reads besides the card's own entities, per device. Built once per registry
 * object (not per render). Hidden entities are skipped – hiding a noisy sensor in HA silences it here too.
 */
export function healthIndex(
  entities: Record<string, HassEntityRegistryEntry> | undefined,
  states: Record<string, HassEntity>,
): HealthIndex {
  const idx: HealthIndex = { batteries: new Map(), problems: new Map(), updates: new Map(), all: new Map(), notes: new Map() };
  if (!entities) return idx;
  const add = (m: Map<string, string[]>, dev: string, id: string): void => {
    const list = m.get(dev);
    if (list) list.push(id);
    else m.set(dev, [id]);
  };
  for (const id in entities) {
    const e = entities[id];
    if (!e.device_id) continue;
    add(idx.all, e.device_id, id);
    if (e.hidden) continue;
    const dc = states[id]?.attributes.device_class;
    const isBinary = id.startsWith('binary_sensor.');
    // Battery Notes (compatibility before own build, 13.12.2026): its entities are no extra battery of the device –
    // only its "battery low" sensor is kept, as the source of the amber threshold and of the battery notes
    if (e.platform === 'battery_notes') {
      if (isBinary && dc === 'battery') add(idx.notes!, e.device_id, id);
      continue;
    }
    if (dc === 'battery' && (isBinary || (id.startsWith('sensor.') && e.entity_category === 'diagnostic'))) add(idx.batteries, e.device_id, id);
    else if (isBinary && typeof dc === 'string' && PROBLEM_CLASSES[dc]) add(idx.problems, e.device_id, id);
    else if (id.startsWith('update.')) add(idx.updates, e.device_id, id);
  }
  return idx;
}

const asIndex = (x: Map<string, string[]> | HealthIndex): HealthIndex =>
  x instanceof Map ? { batteries: x, problems: new Map(), updates: new Map(), all: new Map(), notes: new Map() } : x;

export function batteryOf(id: string, s: HassEntity | undefined): DeviceHealth['battery'] & { level: HealthLevel } {
  if (!s || s.state === 'unavailable' || s.state === 'unknown') return { entity: id, low: false, level: 'ok' };
  if (id.startsWith('binary_sensor.')) {
    const low = s.state === 'on';
    return { entity: id, low, level: low ? 'warn' : 'ok' };
  }
  const v = num(s.state);
  const level: HealthLevel = v === undefined ? 'ok' : v < BATTERY_CRIT ? 'crit' : v < BATTERY_WARN ? 'warn' : 'ok';
  return { entity: id, value: v, low: level !== 'ok', level };
}

/**
 * Sensor classes that report on their own, again and again: environment values drift, batteries and radio
 * signal are sent periodically. Only devices with such a sensor can be "silent for too long" – a curtain, a
 * switch or a pump that nobody used for days is not a problem; for them only the connection counts.
 */
export const PERIODIC_CLASSES: ReadonlySet<string> = new Set([
  'temperature', 'humidity', 'pressure', 'atmospheric_pressure', 'illuminance', 'carbon_dioxide', 'pm1', 'pm25', 'pm10',
  'volatile_organic_compounds', 'volatile_organic_compounds_parts', 'moisture', 'battery', 'signal_strength', 'voltage',
]);

/** does any of these entities report periodically by nature? */
export function reportsPeriodically(ids: Iterable<string>, states: Record<string, HassEntity>): boolean {
  for (const id of ids) {
    if (!id.startsWith('sensor.')) continue;
    const dc = states[id]?.attributes.device_class;
    if (typeof dc === 'string' && PERIODIC_CLASSES.has(dc)) return true;
  }
  return false;
}

/** Health per device of the card's entities; problems first, otherwise card order. */
export function deviceHealth(
  entityIds: string[],
  states: Record<string, HassEntity>,
  entities: Record<string, HassEntityRegistryEntry> | undefined,
  devices: Record<string, HassDevice> | undefined,
  index: Map<string, string[]> | HealthIndex,
  opts: ReadonlySet<string> | HealthOptions = {},
): DeviceHealth[] {
  const { batteries, problems, updates, all, notes } = asIndex(index);
  const o: HealthOptions = opts instanceof Set ? { paused: opts } : (opts as HealthOptions);
  const paused = o.paused ?? new Set<string>();
  const staleMs = (o.staleHours ?? STALE_HOURS) * 3600_000;
  const now = o.now ?? clock();
  const out = groupByDevice(entityIds, entities, devices).map((g): DeviceHealth => {
    const reasons: Reason[] = [];
    const device = g.device?.id;
    const add = (r: Reason): void => {
      reasons.push(device ? { ...r, device } : r);
    };
    // the device's gateway (Zigbee bridge, coordinator, Hue bridge …) offline: that is the cause (#177)
    let gateway: { gateway: string; gateway_id: string } | null | undefined;
    const gatewayCause = (): { gateway: string; gateway_id: string } | null => {
      if (gateway !== undefined) return gateway;
      const gw = g.device?.via_device_id;
      gateway = gw && gatewayOffline(gw, states, { problems, all }) ? { gateway: deviceName(devices?.[gw]) ?? gw, gateway_id: gw } : null;
      return gateway;
    };
    for (const id of g.entities) {
      const s = states[id];
      if (!s) {
        add({ code: 'device.missing', severity: 'crit', entity: id });
      } else if (s.state === 'unavailable') {
        if (paused.has(id)) add({ code: 'device.paused', severity: 'paused', entity: id });
        else if (o.dormant?.has(id)) add({ code: 'device.dormant', severity: 'paused', entity: id });
        else {
          const via = gatewayCause();
          const since = Date.parse(s.last_changed);
          add({ code: 'device.unavailable', severity: 'crit', entity: id, ...(via ? { values: via } : {}), ...(Number.isNaN(since) ? {} : { since }) });
        }
      }
    }
    // its router tracker says it left the network (#207): the entities of a cloud integration often stay "available"
    // then, but the device is gone – the same fact the reachability shows. Paused / switched-off network: grey.
    const lid = device ? o.linkOf?.(device) : undefined;
    const ls = lid ? states[lid] : undefined;
    if (lid && ls?.state === 'not_home' && isRouterTracker(lid, ls) && !reasons.some((r) => OFFLINE_CODES.has(r.code))) {
      const since = Date.parse(ls.last_changed);
      if (paused.has(lid) || g.entities.some((id) => paused.has(id))) add({ code: 'device.paused', severity: 'paused', entity: lid });
      else if (!o.dormant?.has(lid)) add({ code: 'device.disconnected', severity: 'crit', entity: lid, ...(Number.isNaN(since) ? {} : { since }) });
    }
    const battReason = (entity: string, level: Exclude<HealthLevel, 'ok'>, value?: number): Reason => ({
      code: level === 'crit' ? 'device.battery_critical' : 'device.battery_low',
      severity: level,
      entity,
      ...(value !== undefined ? { values: { percent: value } } : {}),
    });
    let battery: DeviceHealth['battery'];
    // Battery Notes on the device (#163): amber by its threshold, red below 10 % stays ours (it has no "critical")
    const nid = g.device ? notes?.get(g.device.id)?.[0] : undefined;
    const ns = nid ? states[nid] : undefined;
    const notesLow = ns && ns.state !== 'unavailable' && ns.state !== 'unknown' ? ns.state === 'on' : undefined;
    const info = (b: NonNullable<DeviceHealth['battery']>): NonNullable<DeviceHealth['battery']> => {
      const type = ns?.attributes.battery_type_and_quantity ?? ns?.attributes.battery_type;
      const replaced = ns?.attributes.battery_last_replaced;
      return { ...b, ...(typeof type === 'string' && type ? { type } : {}), ...(typeof replaced === 'string' && replaced ? { replaced } : {}) };
    };
    const own = g.device ? (batteries.get(g.device.id) ?? []) : [];
    for (const bid of own) {
      let b = batteryOf(bid, states[bid]);
      if (notesLow !== undefined && b.level !== 'crit') b = { ...b, low: notesLow, level: notesLow ? 'warn' : 'ok' };
      if (!battery || b.low) battery = info({ entity: b.entity, value: b.value, low: b.low });
      if (b.level !== 'ok') add(battReason(bid, b.level, b.value));
    }
    // only Battery Notes knows the battery (e.g. its own low template): its verdict alone
    if (!own.length && nid && notesLow !== undefined) {
      battery = info({ entity: nid, low: notesLow });
      if (notesLow) add(battReason(nid, 'warn'));
    }
    if (g.device) {
      for (const pid of problems.get(g.device.id) ?? []) {
        const ps = states[pid];
        const dc = String(ps?.attributes.device_class ?? '');
        // problem sensors report trouble with "on", connection sensors with "off"; unavailable/unknown: nothing to report
        if (ps?.state !== (dc === 'connectivity' ? 'off' : 'on')) continue;
        const level = PROBLEM_CLASSES[dc] ?? 'warn';
        add({ code: 'device.problem', severity: level, entity: pid, values: { device_class: dc } });
      }
      for (const uid of updates.get(g.device.id) ?? []) {
        const us = states[uid];
        if (us?.state !== 'on') continue;
        // installing right now (#210): HA's in_progress (true, or a percentage before 2024.11) / update_percentage
        const busy = us.attributes.in_progress;
        if (busy === true || typeof busy === 'number') {
          const pct = num(us.attributes.update_percentage) ?? (typeof busy === 'number' ? busy : undefined);
          add({ code: 'device.updating', severity: 'info', entity: uid, ...(pct !== undefined ? { values: { percent: pct } } : {}) });
          continue;
        }
        const v = us.attributes.latest_version;
        add({ code: 'device.update', severity: 'info', entity: uid, ...(typeof v === 'string' ? { values: { version: v } } : {}) });
      }
    }
    // last report: newest of all entities we know for this device (card entities, battery, problem, update)
    const known = [
      ...g.entities,
      ...(g.device ? (all.get(g.device.id) ?? [...(batteries.get(g.device.id) ?? []), ...(problems.get(g.device.id) ?? []), ...(updates.get(g.device.id) ?? [])]) : []),
    ];
    let lastSeen: number | undefined;
    for (const id of known) {
      const s = states[id];
      if (!s || s.state === 'unavailable') continue;
      const t = Date.parse(s.last_reported ?? s.last_updated);
      if (!Number.isNaN(t) && (lastSeen === undefined || t > lastSeen)) lastSeen = t;
    }
    const offline = reasons.some((r) => OFFLINE_CODES.has(r.code));
    if (staleMs > 0 && g.device && !offline && lastSeen !== undefined && reportsPeriodically(known, states)) {
      const limit = o.limitFor ? o.limitFor(g.device.id, lastSeen, staleMs) : staleMs;
      if (limit !== 'pending' && now - lastSeen > limit) {
        add({ code: 'device.stale', severity: 'warn', entity: g.entities[0], since: lastSeen });
      }
    }
    // offline right now says more than "unstable" – only a device that is back gets the flaky hint
    const fl = g.device && !offline && !g.entities.some((id) => paused.has(id)) ? o.flaky?.(g.device.id) : undefined;
    if (fl) {
      add({ code: 'device.flaky', severity: fl.level, entity: fl.entity, values: { outages: fl.outages, down_min: Math.max(1, Math.round(fl.downMs / 60_000)) } });
    }
    // an online service (weather, warnings, cloud API): nothing to do for the user – text only, never a colour (#209)
    const service = g.device?.entry_type === 'service';
    const one = bundle(service ? quietService(reasons, states) : reasons);
    const quiet = one.some((r) => r.severity === 'paused' || r.code === 'device.service_down');
    return { ...g, level: worst(one.map((r) => levelOf(r))), reasons: one, battery, lastSeen, ...(service ? { service } : {}), ...(quiet ? { quiet } : {}) };
  });
  return out
    .map((d, i) => ({ d, i }))
    .sort((a, b) => RANK[b.d.level] - RANK[a.d.level] || a.i - b.i)
    .map((x) => x.d);
}

/**
 * A service's reasons (#209): unavailable → "service unreachable since …", no "unstable", everything else at most
 * info. A missing entity stays – that is a configuration error the user can fix.
 */
function quietService(reasons: Reason[], states: Record<string, HassEntity>): Reason[] {
  const out: Reason[] = [];
  for (const r of reasons) {
    if (r.code === 'device.flaky') continue;
    if (r.code === 'device.unavailable') {
      const since = r.entity ? Date.parse(states[r.entity]?.last_changed ?? '') : NaN;
      out.push({ code: 'device.service_down', severity: 'info', ...(r.entity ? { entity: r.entity } : {}), ...(r.device ? { device: r.device } : {}), ...(Number.isNaN(since) ? {} : { since }) });
    } else if (r.code !== 'device.missing' && (r.severity === 'warn' || r.severity === 'crit')) out.push({ ...r, severity: 'info' });
    else out.push(r);
  }
  return out;
}

/** a reason's share in the device level: warn and crit count, everything else (info, paused) does not */
function levelOf(r: Reason): HealthLevel {
  return r.severity === 'crit' || r.severity === 'warn' ? r.severity : 'ok';
}

/**
 * One device, one cause (#177): while the device is offline, its own connection sensor saying "disconnected" is the
 * same fact – it moves into the offline reason (`values.link`) instead of standing beside it. The same offline code
 * for several of its entities becomes one reason (`values.entities`). Other reasons stay as they are.
 */
export function bundle(reasons: Reason[]): Reason[] {
  const offline = reasons.some((r) => OFFLINE_CODES.has(r.code));
  const link = offline ? reasons.filter((r) => r.code === 'device.problem' && r.values?.device_class === 'connectivity') : [];
  const out: Reason[] = [];
  const byCode = new Map<string, Reason>();
  for (const r of reasons) {
    if (link.includes(r)) continue;
    if (!OFFLINE_CODES.has(r.code)) {
      out.push(r);
      continue;
    }
    const first = byCode.get(r.code);
    if (!first) {
      const copy: Reason = { ...r, values: { ...r.values } };
      byCode.set(r.code, copy);
      out.push(copy);
    } else if (r.entity) {
      first.values!.entities = `${first.values!.entities ?? first.entity},${r.entity}`;
    }
  }
  const lead = out.find((r) => OFFLINE_CODES.has(r.code));
  if (lead && link.length) lead.values!.link = link.map((r) => r.entity).join(',');
  // no empty value bags
  for (const r of out) if (r.values && !Object.keys(r.values).length) delete r.values;
  return out;
}

/**
 * Is this gateway (the `via_device` of a device: Zigbee bridge, coordinator, Hue bridge …) itself offline?
 * Its connection sensor says "disconnected", or none of its entities reports (update entities live in HA and
 * stay available). Needs at least one entity with a state – an unknown gateway is never blamed.
 */
export function gatewayOffline(id: string, states: Record<string, HassEntity>, idx: Pick<HealthIndex, 'problems' | 'all'>): boolean {
  for (const pid of idx.problems.get(id) ?? []) {
    const s = states[pid];
    if (s?.attributes.device_class === 'connectivity' && s.state === 'off') return true;
  }
  const known = (idx.all.get(id) ?? []).filter((e) => !e.startsWith('update.') && states[e]);
  return known.length > 0 && known.every((e) => states[e].state === 'unavailable');
}

/** All battery / problem / update entities of the card's devices – watched so the dog-ear updates. */
export function healthWatchIds(
  entityIds: Iterable<string>,
  entities: Record<string, HassEntityRegistryEntry> | undefined,
  index: Map<string, string[]> | HealthIndex,
  devices?: Record<string, HassDevice>,
): string[] {
  const { batteries, problems, updates, notes } = asIndex(index);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of entityIds) {
    const dev = entities?.[id]?.device_id;
    if (!dev || seen.has(dev)) continue;
    seen.add(dev);
    out.push(...(batteries.get(dev) ?? []), ...(problems.get(dev) ?? []), ...(updates.get(dev) ?? []), ...(notes?.get(dev) ?? []));
    // the gateway's connection sensor: when it comes back, the "gateway offline" cause has to go (#177)
    const gw = devices?.[dev]?.via_device_id;
    if (gw && !seen.has(`gw:${gw}`)) {
      seen.add(`gw:${gw}`);
      out.push(...(problems.get(gw) ?? []));
    }
  }
  return out;
}
