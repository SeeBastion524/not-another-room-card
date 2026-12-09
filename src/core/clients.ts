// Who is connected: network clients (router-tracked device_trackers) whose attribute matches, e.g. the WLAN
// name (`essid: MeinWLAN`) or the access point / switch MAC (`ap_mac` – value from the device registry).
// Read live from HA states; nothing is stored.
import type { HassDevice, HassEntity } from './types.js';

export interface ClientRow {
  entity: string;
  name: string;
  /** connected since (ms) */
  since?: number;
}

export function connectedClients(states: Record<string, HassEntity>, attribute: string, value: string): ClientRow[] {
  const want = value.trim().toLowerCase();
  const out: ClientRow[] = [];
  for (const [id, s] of Object.entries(states)) {
    if (!id.startsWith('device_tracker.') || s.state !== 'home') continue;
    const v = s.attributes[attribute];
    if (v === undefined || v === null || String(v).trim().toLowerCase() !== want) continue;
    const name = String(s.attributes.friendly_name ?? s.attributes.name ?? s.attributes.host_name ?? id);
    const t = Date.parse(s.last_changed ?? '');
    out.push({ entity: id, name, ...(Number.isFinite(t) ? { since: t } : {}) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** MAC address of a device from its registry connections (for `ap_mac` / `sw_mac` matching) */
export function deviceMac(device: HassDevice | undefined): string | undefined {
  const c = device?.connections?.find(([kind]) => kind === 'mac');
  return c?.[1];
}
