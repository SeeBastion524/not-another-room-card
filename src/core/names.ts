// Name cleaning (concept §14 pitfall 10): friendly names often repeat the device name
// ("KFN 4795 AD bst Kühlschrank" → "Kühlschrank", "… 12-fach, motorisch WZ1" → "WZ1").
import type { HomeAssistant } from './types.js';
import { deviceName } from './devices.js';

export function cleanName(friendly: string, device?: string): string {
  const f = friendly.trim();
  const d = device?.trim();
  // whole words only: the "Kühlschranktür" of a "Kühlschrank" is no "tür"
  if (d && f.length > d.length && f.toLowerCase().startsWith(d.toLowerCase()) && !/[\p{L}\p{N}]/u.test(f.charAt(d.length))) {
    const rest = f.slice(d.length).replace(/^[\s\-–—:·,|]+/, '').trim();
    if (rest) return rest;
  }
  return f;
}

/** Short, human name for an entity: friendly name without the device prefix. */
export function shortName(hass: HomeAssistant, entityId: string): string {
  const s = hass.states[entityId];
  const friendly = typeof s?.attributes.friendly_name === 'string' ? s.attributes.friendly_name : entityId;
  const devId = hass.entities?.[entityId]?.device_id ?? undefined;
  return cleanName(friendly, deviceName(devId ? hass.devices?.[devId] : undefined));
}
