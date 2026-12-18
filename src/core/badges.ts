// Small badges on element chips / circles for device events (concept §11): you see at a glance that
// something is up with the device behind an element, without flipping the card. Pure logic, tested.
import type { HassEntity } from './types.js';
import type { DeviceHealth } from './health.js';
import type { Reason } from './reason.js';

export interface Badge {
  /** mdi icon, or undefined for a plain filled dot */
  icon?: string;
  tone: 'crit' | 'warn' | 'info' | 'muted';
  /** higher wins when several events hit one element */
  rank: number;
  /** tooltip (entity name of the cause) */
  title: string;
}

const PROBLEM_ICONS: Record<string, string> = {
  problem: 'mdi:alert-circle',
  tamper: 'mdi:shield-alert',
  safety: 'mdi:shield-alert',
  smoke: 'mdi:smoke-detector-alert',
  gas: 'mdi:gas-cylinder',
  carbon_monoxide: 'mdi:molecule-co',
  moisture: 'mdi:water-alert',
  connectivity: 'mdi:lan-disconnect',
};

/** paused by hand – lowest rank, any real event of the device wins */
export const PAUSE_BADGE: Badge = { icon: 'mdi:pause', tone: 'muted', rank: 1, title: 'pause' };

/** one badge for a device reason – every event has one; unreachable wins over everything */
export function reasonBadge(r: Reason, states: Record<string, HassEntity>): Badge | undefined {
  const title = r.entity ? String(states[r.entity]?.attributes.friendly_name ?? r.entity) : '';
  const crit = r.severity === 'crit';
  const tone = crit ? 'crit' : 'warn';
  switch (r.code) {
    case 'device.unavailable':
    case 'device.missing':
      return { icon: 'mdi:link-variant-off', tone: 'crit', rank: 40, title };
    case 'device.disconnected':
      return { icon: 'mdi:lan-disconnect', tone: 'crit', rank: 40, title };
    case 'device.problem':
      return { icon: PROBLEM_ICONS[String(r.values?.device_class ?? '')], tone, rank: crit ? 30 : 20, title };
    case 'device.battery_low':
    case 'device.battery_critical':
      return { icon: crit ? 'mdi:battery-alert-variant-outline' : 'mdi:battery-low', tone, rank: crit ? 29 : 19, title };
    case 'device.flaky':
      return { icon: 'mdi:wifi-strength-alert-outline', tone, rank: crit ? 28 : 17, title };
    case 'device.stale':
      return { icon: 'mdi:clock-alert-outline', tone: 'warn', rank: 18, title };
    case 'device.update':
      return { icon: 'mdi:update', tone: 'info', rank: 10, title };
    case 'device.paused':
      return PAUSE_BADGE;
    case 'device.service_down':
      // an online service is down: a quiet grey mark, never a colour (#209)
      return { icon: 'mdi:cloud-off-outline', tone: 'muted', rank: 2, title };
    default:
      // device.dormant: switched off on purpose – nothing to flag
      return undefined;
  }
}

/** entity → strongest badge of its device */
export function badgeMap(health: DeviceHealth[], states: Record<string, HassEntity>): Map<string, Badge> {
  const out = new Map<string, Badge>();
  for (const d of health) {
    let best: Badge | undefined;
    for (const r of d.reasons) {
      const b = reasonBadge(r, states);
      if (b && (!best || b.rank > best.rank)) best = b;
    }
    if (best) for (const id of d.entities) out.set(id, best);
  }
  return out;
}
