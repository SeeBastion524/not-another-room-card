// Entity → device lookup from the registries the frontend already has (concept §8, §9.3).
import type { HassDevice, HassEntity, HassEntityRegistryEntry } from './types.js';
import { LINK_STATES } from './history.js';

export interface DeviceGroup {
  device?: HassDevice;
  /** entities of this card that belong to the device, in card order */
  entities: string[];
}

export function deviceName(d: HassDevice | undefined): string | undefined {
  return (d?.name_by_user ?? d?.name ?? undefined)?.trim();
}

/** Groups the card's entities by device; entities without device form groups of their own. */
export function groupByDevice(
  entityIds: string[],
  entities: Record<string, HassEntityRegistryEntry> | undefined,
  devices: Record<string, HassDevice> | undefined,
): DeviceGroup[] {
  const groups: DeviceGroup[] = [];
  const byDevice = new Map<string, DeviceGroup>();
  for (const id of entityIds) {
    const devId = entities?.[id]?.device_id ?? undefined;
    const device = devId ? devices?.[devId] : undefined;
    if (device) {
      let g = byDevice.get(device.id);
      if (!g) {
        g = { device, entities: [] };
        byDevice.set(device.id, g);
        groups.push(g);
      }
      if (!g.entities.includes(id)) g.entities.push(id);
    } else {
      groups.push({ entities: [id] });
    }
  }
  return groups;
}

/** "Hersteller Modell · FW x" – only the parts that exist. */
export function deviceLine(d: HassDevice | undefined): string {
  if (!d) return '';
  const model = [d.manufacturer, d.model].filter(Boolean).join(' ');
  return [model, d.sw_version ? `FW ${d.sw_version}` : ''].filter(Boolean).join(' · ');
}

/** per state object: HA keeps the same one until the entity changes, so this is worked out once per change (#234) */
const CONNECTION = new WeakMap<HassEntity, boolean>();

/** by its nature a connection: router tracker, connectivity sensor, a connected/disconnected state */
export function isConnection(id: string, s: HassEntity): boolean {
  let is = CONNECTION.get(s);
  if (is === undefined) {
    const d = id.split('.')[0];
    const opts = s.attributes.options;
    if (d === 'device_tracker') is = s.attributes.source_type === 'router';
    else if (d === 'binary_sensor') is = s.attributes.device_class === 'connectivity';
    else is = LINK_STATES.has(s.state) || (Array.isArray(opts) && opts.includes('connected'));
    CONNECTION.set(s, is);
  }
  return is;
}

/** a device tracker of the router (UniFi, FRITZ!Box …): it knows whether the device is on the network – "home" = connected */
export function isRouterTracker(id: string, s: HassEntity | undefined): boolean {
  return id.startsWith('device_tracker.') && s?.attributes.source_type === 'router';
}

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const IPV6 = /^[0-9a-f]{0,4}(:[0-9a-f]{0,4}){2,7}$/i;
const IP_ATTRS = ['ip', 'ip_address', 'ipv4', 'host'];

/** looks like an IPv4/IPv6 address (not a host name) */
export function isIp(v: unknown): v is string {
  return typeof v === 'string' && (IPV4.test(v.trim()) || IPV6.test(v.trim()));
}

/**
 * The device's IP address, if HA knows it: a device tracker's `ip` attribute (UniFi, FRITZ!Box …), any of its
 * entities' ip/ip_address attribute, an explicitly linked entity (`link:` – e.g. the router's tracker of a device
 * whose integration has no address), a router tracker with the same MAC, or a sensor whose state is an address.
 */
export function deviceIp(
  deviceId: string,
  entities: Record<string, HassEntityRegistryEntry> | undefined,
  states: Record<string, HassEntity>,
  opts: { device?: HassDevice; extra?: readonly (string | undefined)[] } = {},
): string | undefined {
  const attrIp = (id: string | undefined): string | undefined => {
    const st = id ? states[id] : undefined;
    if (st) for (const a of IP_ATTRS) if (isIp(st.attributes[a])) return (st.attributes[a] as string).trim();
    return undefined;
  };
  const ids = entities ? Object.values(entities).filter((e) => e.device_id === deviceId).map((e) => e.entity_id) : [];
  const ordered = [...ids.filter((id) => id.startsWith('device_tracker.')), ...ids.filter((id) => !id.startsWith('device_tracker.')), ...(opts.extra ?? [])];
  for (const id of ordered) {
    const ip = attrIp(id);
    if (ip) return ip;
  }
  const mac = opts.device?.connections?.find(([kind]) => kind === 'mac')?.[1]?.toLowerCase();
  if (mac) {
    for (const [id, st] of Object.entries(states)) {
      if (id.startsWith('device_tracker.') && String(st.attributes.mac ?? '').toLowerCase() === mac) {
        const ip = attrIp(id);
        if (ip) return ip;
      }
    }
  }
  for (const id of ids) {
    const st = states[id];
    if (st && id.startsWith('sensor.') && isIp(st.state)) return st.state.trim();
  }
  return undefined;
}
