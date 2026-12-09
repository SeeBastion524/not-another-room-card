// Small badges on element chips / circles for device events (concept §11): you see at a glance that
// something is up with the device behind an element, without flipping the card. Pure logic, tested.
import type { HassEntity } from './types.js';
import type { DeviceHealth, HealthReason } from './health.js';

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

/** one badge for a health reason – every event has one; unreachable wins over everything */
export function badgeFor(r: HealthReason, states: Record<string, HassEntity>): Badge | undefined {
  const name = (id: string): string => String(states[id]?.attributes.friendly_name ?? id);
  if (r.kind === 'unavailable' || r.kind === 'missing') return { icon: 'mdi:link-variant-off', tone: 'crit', rank: 40, title: name(r.entity) };
  if (r.kind === 'problem') {
    const dc = String(states[r.entity]?.attributes.device_class ?? '');
    return { icon: PROBLEM_ICONS[dc], tone: r.level, rank: r.level === 'crit' ? 30 : 20, title: name(r.entity) };
  }
  if (r.kind === 'battery') {
    return { icon: r.level === 'crit' ? 'mdi:battery-alert-variant-outline' : 'mdi:battery-low', tone: r.level, rank: r.level === 'crit' ? 29 : 19, title: name(r.entity) };
  }
  if (r.kind === 'flaky') return { icon: 'mdi:wifi-strength-alert-outline', tone: r.level, rank: r.level === 'crit' ? 28 : 17, title: name(r.entity) };
  if (r.kind === 'stale') return { icon: 'mdi:clock-alert-outline', tone: 'warn', rank: 18, title: name(r.entity) };
  if (r.kind === 'update') return { icon: 'mdi:update', tone: 'info', rank: 10, title: name(r.entity) };
  if (r.kind === 'paused') return PAUSE_BADGE;
  if (r.kind === 'dormant') return undefined;
  return undefined;
}

/** entity → strongest badge of its device */
export function badgeMap(health: DeviceHealth[], states: Record<string, HassEntity>): Map<string, Badge> {
  const out = new Map<string, Badge>();
  for (const d of health) {
    let best: Badge | undefined;
    for (const r of d.reasons) {
      const b = badgeFor(r, states);
      if (b && (!best || b.rank > best.rank)) best = b;
    }
    if (best) for (const id of d.entities) out.set(id, best);
  }
  return out;
}
