// Export for a bug report about the incident card (#251): what it lists, day by day. Only what is named here goes in –
// kinds, times and numbers; cards, devices and entities are numbered. No names, networks, places or addresses.
import type { HomeAssistant } from '../core/types.js';
import type { IncidentModel } from '../core/config/incident.js';
import type { Incident } from '../core/incidents.js';
import type { Reason } from '../core/reason.js';
import type { Day } from '../cards/incident-log.js';
import { languageOf } from '../core/day.js';

export interface IncidentExportInput {
  hass: Pick<HomeAssistant, 'config' | 'language' | 'locale'>;
  model: IncidentModel;
  /** what is asked: type and how many entities */
  cards: Array<{ type: string; entities: number }>;
  now: Incident[];
  days: Day[];
  diary: { at: number; failed: boolean; unrecorded: string[] };
  /** notes on the configuration (`path: key`) */
  issues: string[];
  version: string;
  build: string;
  time: number;
}

/** "2026-12-30T03:12:05Z +60 s" */
const span = ({ from, to }: { from: number; to: number }): string => `${iso(from)} +${Math.round((to - from) / 1000)} s`;
const iso = (t: number): string => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');

export function incidentExport(i: IncidentExportInput): Record<string, unknown> {
  const numbers = new Map<string, string>();
  /** the same number for the same thing in the whole export */
  const numbered = (kind: string, id: string): string => {
    const key = `${kind} ${id}`;
    if (!numbers.has(key)) numbers.set(key, `${kind}${[...numbers.keys()].filter((k) => k.startsWith(`${kind} `)).length + 1}`);
    return numbers.get(key)!;
  };
  const what = (card: number, r: Reason): Record<string, unknown> => {
    const values = Object.entries(r.values ?? {}).filter(([, v]) => typeof v === 'number');
    return {
      card: card + 1,
      code: r.code,
      ...(r.entity ? { entity: `${r.entity.split('.')[0]}.${numbered('e', r.entity)}` } : {}),
      ...(r.device ? { device: numbered('dev', r.device) } : {}),
      ...(values.length ? { values: Object.fromEntries(values) } : {}),
    };
  };
  const entry = (x: Incident): Record<string, unknown> => ({
    ...what(x.card, x.reason),
    severity: x.severity,
    ...(x.lasting ? { lasting: true } : {}),
    ...(x.gateway ? { gateway: numbered('dev', x.gateway) } : {}),
    ...(x.platform ? { platform: x.platform } : {}),
    ...(x.devices ? { devices: x.devices.map((d) => what(d.card, d.reason)) } : {}),
    active: Math.round(x.active / 1000),
    times: x.times.map(span),
  });
  const { view, max, text, dashboards, include, exclude } = i.model;
  return {
    meta: { name: 'incidents', ha: i.hass.config?.version, card: i.version, build: i.build, language: languageOf(i.hass), now: iso(i.time) },
    config: { view, max, text, dashboards: dashboards.length, include: include.length, exclude: exclude.length },
    cards: i.cards.map((c) => `${c.type.replace('custom:not-another-', '')} (${c.entities})`),
    issues: i.issues,
    diary: { written: i.diary.at ? iso(i.diary.at) : null, failed: i.diary.failed, without_history: i.diary.unrecorded.length },
    now: i.now.map(entry),
    days: i.days.map((d) => ({ from: iso(d.from), until: d.until > d.from ? iso(d.until) : null, ...(d.empty ? { empty: true } : {}), gaps: d.gaps.map(span), incidents: d.incidents.map(entry) })),
  };
}
