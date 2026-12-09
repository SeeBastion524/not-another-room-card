// Manual pause ("expected offline"): an HA label on the device (or on the entity without a device).
// Stored in Home Assistant itself, so every panel and browser sees the same state and the user can
// also find or remove it in Settings → Labels. Setting it needs an admin (registry write).
import type { HassDevice, HassEntityRegistryEntry, HomeAssistant } from './types.js';

/** label ids HA derives from the names we create ("Erwartet offline" / "Expected offline") */
export const PAUSE_LABEL_IDS: ReadonlySet<string> = new Set(['erwartet_offline', 'expected_offline']);

export interface PauseTarget {
  deviceId?: string;
  entityId?: string;
}

/** where the pause label lives for this entity: its device, else the entity itself */
export function pauseTarget(entityId: string, entities: Record<string, HassEntityRegistryEntry> | undefined): PauseTarget {
  const dev = entities?.[entityId]?.device_id;
  return dev ? { deviceId: dev } : { entityId };
}

const hasPause = (labels: string[] | undefined): boolean => !!labels?.some((l) => PAUSE_LABEL_IDS.has(l));

export function isPaused(
  entityId: string,
  entities: Record<string, HassEntityRegistryEntry> | undefined,
  devices: Record<string, HassDevice> | undefined,
): boolean {
  const e = entities?.[entityId];
  if (hasPause(e?.labels)) return true;
  return !!e?.device_id && hasPause(devices?.[e.device_id]?.labels);
}

/** the card's entities that are paused (offline or not – the caller decides what offline means) */
export function pausedEntities(
  ids: Iterable<string>,
  entities: Record<string, HassEntityRegistryEntry> | undefined,
  devices: Record<string, HassDevice> | undefined,
): Set<string> {
  const out = new Set<string>();
  for (const id of ids) if (isPaused(id, entities, devices)) out.add(id);
  return out;
}

interface LabelEntry {
  label_id: string;
  name: string;
}

let labelPromise: Promise<string> | undefined;

/** id of our pause label – existing one if present, otherwise created (once per page) */
async function ensureLabel(hass: HomeAssistant, name: string): Promise<string> {
  if (!labelPromise) {
    labelPromise = (async () => {
      const list = await hass.callWS<LabelEntry[]>({ type: 'config/label_registry/list' });
      const found = list.find((l) => PAUSE_LABEL_IDS.has(l.label_id) || l.name === name);
      if (found) return found.label_id;
      const created = await hass.callWS<LabelEntry>({
        type: 'config/label_registry/create',
        name,
        icon: 'mdi:pause-circle-outline',
      });
      return created.label_id;
    })().catch((e) => {
      labelPromise = undefined;
      throw e;
    });
  }
  return labelPromise;
}

/** set or clear the pause label on the device (or entity) – needs an admin user */
export async function setPaused(hass: HomeAssistant, target: PauseTarget, paused: boolean, labelName: string): Promise<void> {
  if (target.deviceId) {
    const current = hass.devices?.[target.deviceId]?.labels ?? [];
    const keep = current.filter((l) => !PAUSE_LABEL_IDS.has(l));
    const labels = paused ? [...keep, await ensureLabel(hass, labelName)] : keep;
    await hass.callWS({ type: 'config/device_registry/update', device_id: target.deviceId, labels });
    return;
  }
  if (target.entityId) {
    const current = hass.entities?.[target.entityId]?.labels ?? [];
    const keep = current.filter((l) => !PAUSE_LABEL_IDS.has(l));
    const labels = paused ? [...keep, await ensureLabel(hass, labelName)] : keep;
    await hass.callWS({ type: 'config/entity_registry/update', entity_id: target.entityId, labels });
  }
}
