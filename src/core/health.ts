// Device health, minimal v0.1 set (concept §11): unreachable entities and device batteries.
// Drives the dog-ear tint (neutral / warn / crit) and the device back side. Pure logic, unit-tested.
import type { HassDevice, HassEntity, HassEntityRegistryEntry } from './types.js';
import { groupByDevice, type DeviceGroup } from './devices.js';
import { num } from './channel.js';

export type HealthLevel = 'ok' | 'warn' | 'crit';

export type HealthReason =
  | { kind: 'missing'; entity: string }
  | { kind: 'unavailable'; entity: string }
  /** unavailable because its device is switched off on purpose (WLAN disabled: no clients) – no problem */
  | { kind: 'dormant'; entity: string }
  /** offline, but expected right now (seasonal device, holiday) – shown, not a problem */
  | { kind: 'paused'; entity: string }
  /** a sensor of the device reports a problem (device_class problem / tamper → warn, smoke, gas … → crit) */
  | { kind: 'problem'; entity: string; level: Exclude<HealthLevel, 'ok'> }
  /** firmware update available – information only, does not change the level */
  | { kind: 'update'; entity: string; version?: string }
  /** nothing reported for a long time (last_reported of all its entities) */
  | { kind: 'stale'; entity: string; since: number }
  /** connected now, but dropped out repeatedly in the last 24 h (ratio 0…1) */
  | { kind: 'flaky'; entity: string; outages: number; downMs: number; level: Exclude<HealthLevel, 'ok'> }
  | { kind: 'battery'; entity: string; value?: number; level: Exclude<HealthLevel, 'ok'> };

export interface DeviceHealth extends DeviceGroup {
  level: HealthLevel;
  reasons: HealthReason[];
  /** device battery entity (shown even when ok) */
  battery?: { entity: string; value?: number; low: boolean };
  /** newest report of any of its entities (ms), if known */
  lastSeen?: number;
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
}

export const BATTERY_WARN = 25;
export const BATTERY_CRIT = 10;

const RANK: Record<HealthLevel, number> = { ok: 0, warn: 1, crit: 2 };

export function worst(levels: Iterable<HealthLevel>): HealthLevel {
  let w: HealthLevel = 'ok';
  for (const l of levels) if (RANK[l] > RANK[w]) w = l;
  return w;
}

/**
 * device_id → battery entities. Built once per registry object (cheap enough, not per render).
 * binary_sensor battery (on = low, e.g. Homematic) always counts; a battery *sensor* only when it is
 * a diagnostic entity – so a storage's state of charge (Solarbank, device_class battery) is never a problem.
 */
export function batteryIndex(
  entities: Record<string, HassEntityRegistryEntry> | undefined,
  states: Record<string, HassEntity>,
): Map<string, string[]> {
  return healthIndex(entities, states).batteries;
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
  const idx: HealthIndex = { batteries: new Map(), problems: new Map(), updates: new Map(), all: new Map() };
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
    if (dc === 'battery' && (isBinary || (id.startsWith('sensor.') && e.entity_category === 'diagnostic'))) add(idx.batteries, e.device_id, id);
    else if (isBinary && typeof dc === 'string' && PROBLEM_CLASSES[dc]) add(idx.problems, e.device_id, id);
    else if (id.startsWith('update.')) add(idx.updates, e.device_id, id);
  }
  return idx;
}

const asIndex = (x: Map<string, string[]> | HealthIndex): HealthIndex =>
  x instanceof Map ? { batteries: x, problems: new Map(), updates: new Map(), all: new Map() } : x;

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
  const { batteries, problems, updates, all } = asIndex(index);
  const o: HealthOptions = opts instanceof Set ? { paused: opts } : (opts as HealthOptions);
  const paused = o.paused ?? new Set<string>();
  const staleMs = (o.staleHours ?? STALE_HOURS) * 3600_000;
  const now = o.now ?? Date.now();
  const out = groupByDevice(entityIds, entities, devices).map((g): DeviceHealth => {
    const reasons: HealthReason[] = [];
    let missing = 0;
    for (const id of g.entities) {
      const s = states[id];
      if (!s) {
        reasons.push({ kind: 'missing', entity: id });
        missing++;
      } else if (s.state === 'unavailable') {
        if (paused.has(id)) reasons.push({ kind: 'paused', entity: id });
        else if (o.dormant?.has(id)) reasons.push({ kind: 'dormant', entity: id });
        else {
          reasons.push({ kind: 'unavailable', entity: id });
          missing++;
        }
      }
    }
    let battery: DeviceHealth['battery'];
    const levels: HealthLevel[] = missing ? ['crit'] : [];
    for (const bid of g.device ? (batteries.get(g.device.id) ?? []) : []) {
      const b = batteryOf(bid, states[bid]);
      if (!battery || b.low) battery = { entity: b.entity, value: b.value, low: b.low };
      if (b.level !== 'ok') {
        reasons.push({ kind: 'battery', entity: bid, value: b.value, level: b.level });
        levels.push(b.level);
      }
    }
    if (g.device) {
      for (const pid of problems.get(g.device.id) ?? []) {
        const ps = states[pid];
        const dc = String(ps?.attributes.device_class ?? '');
        // problem sensors report trouble with "on", connection sensors with "off"; unavailable/unknown: nothing to report
        if (ps?.state !== (dc === 'connectivity' ? 'off' : 'on')) continue;
        const level = PROBLEM_CLASSES[dc] ?? 'warn';
        reasons.push({ kind: 'problem', entity: pid, level });
        levels.push(level);
      }
      for (const uid of updates.get(g.device.id) ?? []) {
        const us = states[uid];
        if (us?.state !== 'on') continue;
        const v = us.attributes.latest_version;
        reasons.push({ kind: 'update', entity: uid, version: typeof v === 'string' ? v : undefined });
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
    const offline = reasons.some((r) => r.kind === 'unavailable' || r.kind === 'paused' || r.kind === 'missing' || r.kind === 'dormant');
    if (staleMs > 0 && g.device && !offline && lastSeen !== undefined && reportsPeriodically(known, states)) {
      const limit = o.limitFor ? o.limitFor(g.device.id, lastSeen, staleMs) : staleMs;
      if (limit !== 'pending' && now - lastSeen > limit) {
        reasons.push({ kind: 'stale', entity: g.entities[0], since: lastSeen });
        levels.push('warn');
      }
    }
    // offline right now says more than "unstable" – only a device that is back gets the flaky hint
    const fl = g.device && !offline && !g.entities.some((id) => paused.has(id)) ? o.flaky?.(g.device.id) : undefined;
    if (fl) {
      reasons.push({ kind: 'flaky', ...fl });
      levels.push(fl.level);
    }
    return { ...g, level: worst(levels), reasons, battery, lastSeen };
  });
  return out
    .map((d, i) => ({ d, i }))
    .sort((a, b) => RANK[b.d.level] - RANK[a.d.level] || a.i - b.i)
    .map((x) => x.d);
}

/** All battery / problem / update entities of the card's devices – watched so the dog-ear updates. */
export function healthWatchIds(
  entityIds: Iterable<string>,
  entities: Record<string, HassEntityRegistryEntry> | undefined,
  index: Map<string, string[]> | HealthIndex,
): string[] {
  const { batteries, problems, updates } = asIndex(index);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of entityIds) {
    const dev = entities?.[id]?.device_id;
    if (!dev || seen.has(dev)) continue;
    seen.add(dev);
    out.push(...(batteries.get(dev) ?? []), ...(problems.get(dev) ?? []), ...(updates.get(dev) ?? []));
  }
  return out;
}
