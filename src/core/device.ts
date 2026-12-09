// Device Card scope (concept §10): one device, found by its id or by any of its entities. Pure logic, unit-tested.

import type { HassDevice, HassEntityRegistryEntry } from './types.js';

type Entities = Record<string, HassEntityRegistryEntry> | undefined;
type Devices = Record<string, HassDevice> | undefined;

/** device id from `device:` (id) or `entity:` (any entity of the device) */
export function resolveDeviceId(cfg: { device?: unknown; entity?: unknown }, entities: Entities, devices: Devices): string | undefined {
  if (typeof cfg.device === 'string' && devices?.[cfg.device]) return cfg.device;
  if (typeof cfg.entity === 'string') return entities?.[cfg.entity]?.device_id ?? undefined;
  return undefined;
}

/** domains that are actions or inputs, not a state worth a circle */
const SKIP_DOMAINS = new Set(['update', 'button', 'event', 'image', 'camera', 'scene', 'select', 'number', 'text', 'input_button', 'notify', 'tts', 'stt', 'wake_word', 'conversation', 'todo', 'ai_task']);

/**
 * The device's main entities, in registry order: not hidden, no config/diagnostic category, no actions.
 * These become the card's circles when no elements are configured – and they are its health scope
 * ("unavailable" only counts for core entities, concept §11.2).
 */
export function primaryEntities(deviceId: string, entities: Entities): string[] {
  if (!entities) return [];
  const out: string[] = [];
  for (const e of Object.values(entities)) {
    if (e.device_id !== deviceId || e.hidden || e.entity_category) continue;
    if ((e as { disabled_by?: unknown }).disabled_by) continue;
    if (SKIP_DOMAINS.has(e.entity_id.split('.')[0])) continue;
    out.push(e.entity_id);
  }
  return out;
}

export type InfoKey = 'model' | 'firmware' | 'manufacturer' | 'area' | 'text';
export const INFO_KEYS: readonly InfoKey[] = ['model', 'firmware', 'manufacturer', 'area'];

/** one info part: a registry field (with label) or an entity (state or attribute) – optionally with an icon */
export type InfoPart =
  | { kind: 'text'; key: InfoKey; value: string; icon?: string }
  | { kind: 'entity'; entity: string; attribute?: string; icon?: string };

/** `info:` entry – a key, an entity id, or { key | entity, attribute?, icon? } or { text, icon? } (fixed text, e.g. "5 GHz") */
export type InfoItem = string | { key?: string; entity?: string; attribute?: string; icon?: string; text?: string };

/** registry facts for the info line; entities are passed through for the card to format */
export function deviceInfo(device: HassDevice | undefined, items: readonly InfoItem[], areaName?: (id: string) => string | undefined): InfoPart[] {
  const parts: InfoPart[] = [];
  for (const it of items) {
    const o = typeof it === 'string' ? (it.includes('.') ? { entity: it } : { key: it }) : it;
    const icon = typeof o.icon === 'string' ? o.icon : undefined;
    if (typeof o.entity === 'string') {
      parts.push({ kind: 'entity', entity: o.entity, ...(o.attribute ? { attribute: String(o.attribute) } : {}), ...(icon ? { icon } : {}) });
      continue;
    }
    // fixed text from the configuration: facts HA does not expose (a WLAN's band, a location …)
    if ('text' in o && typeof o.text === 'string' && o.text) {
      parts.push({ kind: 'text', key: 'text', value: o.text, ...(icon ? { icon } : {}) });
      continue;
    }
    const k = o.key;
    if (!device || !k) continue;
    const v =
      k === 'model' ? device.model
      : k === 'firmware' ? device.sw_version
      : k === 'manufacturer' ? device.manufacturer
      : k === 'area' && device.area_id ? areaName?.(device.area_id) ?? device.area_id
      : undefined;
    if (v) parts.push({ kind: 'text', key: k as InfoKey, value: String(v), ...(icon ? { icon } : {}) });
  }
  return parts;
}
