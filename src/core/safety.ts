// Safety events (concept: "quiet by default" – except here): smoke, carbon monoxide, gas, water, generic safety.
// Detected by the binary sensor's device class, no configuration needed; they outrank everything else.
import type { HassEntity } from './types.js';
import type { Reason } from './reason.js';

/** priority order: the first one wins the banner */
export const SAFETY_ORDER = ['smoke', 'carbon_monoxide', 'gas', 'moisture', 'safety'] as const;
export type SafetyKind = (typeof SAFETY_ORDER)[number];

export const SAFETY_ICONS: Readonly<Record<SafetyKind, string>> = {
  smoke: 'mdi:fire',
  carbon_monoxide: 'mdi:molecule-co',
  gas: 'mdi:gas-cylinder',
  moisture: 'mdi:water-alert',
  safety: 'mdi:alert-octagon',
};

export interface SafetyAlarm {
  entity: string;
  kind: SafetyKind;
}

export function safetyKind(s: HassEntity | undefined): SafetyKind | undefined {
  if (!s || !s.entity_id.startsWith('binary_sensor.')) return undefined;
  const dc = s.attributes.device_class;
  return (SAFETY_ORDER as readonly string[]).includes(String(dc)) ? (dc as SafetyKind) : undefined;
}

/** a safety event as a reason – always red */
export function safetyReason(a: SafetyAlarm): Reason {
  return { code: `safety.${a.kind}`, severity: 'crit', entity: a.entity };
}

/** active safety alarms among `ids` (state "on"), most severe first */
export function activeAlarms(ids: Iterable<string>, states: Record<string, HassEntity>): SafetyAlarm[] {
  const out: SafetyAlarm[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const s = states[id];
    const kind = safetyKind(s);
    if (kind && s!.state === 'on') out.push({ entity: id, kind });
  }
  return out.sort((a, b) => SAFETY_ORDER.indexOf(a.kind) - SAFETY_ORDER.indexOf(b.kind));
}

/** presence classes: someone is in the room while one of them is on */
export const OCCUPANCY_CLASSES: ReadonlySet<string> = new Set(['occupancy', 'presence', 'motion']);

/** occupied? explicit sensors plus presence/motion sensors among `ids`; undefined = no sensor at all */
export function occupied(explicit: string[], ids: Iterable<string>, states: Record<string, HassEntity>): { on: boolean; entity?: string } | undefined {
  const found: string[] = [...explicit];
  for (const id of ids) {
    const s = states[id];
    if (id.startsWith('binary_sensor.') && OCCUPANCY_CLASSES.has(String(s?.attributes.device_class)) && !found.includes(id)) found.push(id);
  }
  if (!found.length) return undefined;
  const on = found.find((id) => states[id]?.state === 'on');
  return { on: !!on, entity: on };
}
