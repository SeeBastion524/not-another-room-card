// The incident card's configuration (#234): raw YAML in, a complete model out – problems are collected, never thrown.
import { FatalConfigError, type ConfigIssue } from './types.js';

export const INCIDENT_VIEWS = ['now', 'day', 'week'] as const;
export type IncidentView = (typeof INCIDENT_VIEWS)[number];

export interface IncidentModel {
  name?: string;
  view: IncidentView;
  /** dashboards whose cards are asked; empty = the one the card is on */
  dashboards: string[];
  /** badge: the sentence beside the house, in two lines like Home Assistant's badges */
  text: boolean;
  /** entries on the card, the rest in the detail window */
  max: number;
  include: string[];
  exclude: string[];
  issues: ConfigIssue[];
}

const MAX = 5;

/** the dashboard's name in an address: "/wall-panel/kitchen" → "wall-panel" */
const dashboardOf = (s: string): string => s.replace(/^https?:\/\/[^/]*/, '').replace(/^\//, '').split(/[/?#]/)[0];

export function normalizeIncidentConfig(input: unknown): IncidentModel {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new FatalConfigError('config.not_object', 'Invalid configuration');
  const raw = input as Record<string, unknown>;
  const issues: ConfigIssue[] = [];
  const oneOf = <T extends string>(path: string, allowed: readonly T[]): T => {
    const v = raw[path];
    if (v === undefined || allowed.includes(v as T)) return (v as T) ?? allowed[0];
    issues.push({ path, key: 'config.invalid_option', params: { value: String(v), allowed: allowed.join(', ') } });
    return allowed[0];
  };
  /** one name or a list of names */
  const names = (path: string): string[] => {
    const v = raw[path];
    if (v === undefined || v === null) return [];
    const list = Array.isArray(v) ? v : [v];
    if (list.some((x) => typeof x !== 'string' && typeof x !== 'number')) issues.push({ path, key: 'config.expected_text' });
    return list.filter((x) => typeof x === 'string' || typeof x === 'number').map((x) => String(x).trim()).filter(Boolean);
  };
  if (raw.name !== undefined && typeof raw.name !== 'string') issues.push({ path: 'name', key: 'config.expected_text' });
  if (raw.text !== undefined && typeof raw.text !== 'boolean') issues.push({ path: 'text', key: 'config.expected_bool' });
  const max = raw.max === undefined ? MAX : Number(raw.max);
  if (!(max >= 1)) issues.push({ path: 'max', key: 'config.expected_number' });
  return {
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : undefined,
    view: oneOf('view', INCIDENT_VIEWS),
    text: raw.text === true,
    dashboards: [...new Set(names('dashboard').map(dashboardOf))],
    max: max >= 1 ? Math.floor(max) : MAX,
    include: names('include'),
    exclude: names('exclude'),
    issues,
  };
}

// ---------- which cards ----------

/** how a card can be named in `include` and `exclude`: as it calls itself, or by its area */
export interface Named {
  title: string;
  area?: string;
}

const isCalled = (x: Named, wanted: string): boolean => x.title.toLowerCase() === wanted.toLowerCase() || (x.area !== undefined && x.area === wanted);
const covers = (list: string[], x: Named): boolean => list.some((w) => isCalled(x, w));

type Choice = Pick<IncidentModel, 'include' | 'exclude'>;

/** is this card asked? */
export const isChosen = (x: Named, c: Choice): boolean => (!c.include.length || covers(c.include, x)) && !covers(c.exclude, x);

/** names that fit none of the cards */
export const unknownNames = (cards: Named[], list: string[]): string[] => list.filter((w) => !cards.some((x) => isCalled(x, w)));

type Raw = Record<string, unknown>;

function withLists(config: Raw, c: Choice): Raw {
  const next = { ...config };
  for (const key of ['include', 'exclude'] as const) {
    if (c[key].length) next[key] = c[key];
    else delete next[key];
  }
  return next;
}

/**
 * The configuration after a tick was set or taken away. Not asked = a name in `exclude`, so that new cards are in by
 * themselves; whoever wrote `include` keeps that list. What the user wrote stays as long as it still says the truth.
 */
export function ticked(config: Raw, cards: Named[], title: string, on: boolean): Raw {
  const old = normalizeIncidentConfig(config);
  const wanted = (x: Named): boolean => (x.title.toLowerCase() === title.toLowerCase() ? on : isChosen(x, old));
  const titles = (some: Named[]): string[] => [...new Set(some.map((x) => x.title))];
  const exclude = old.exclude.filter((w) => !cards.some((x) => isCalled(x, w) && wanted(x)));
  if (old.include.length) {
    const include = old.include.filter((w) => !cards.some((x) => isCalled(x, w) && !wanted(x) && !covers(exclude, x)));
    include.push(...titles(cards.filter((x) => wanted(x) && !covers(include, x))));
    // an empty list would mean "all": then rather leave out each
    if (include.length) return withLists(config, { include, exclude });
  }
  exclude.push(...titles(cards.filter((x) => !wanted(x) && !covers(exclude, x))));
  return withLists(config, { include: [], exclude });
}

/** … after a name was taken out of the lists */
export function forgotten(config: Raw, name: string): Raw {
  const { include, exclude } = normalizeIncidentConfig(config);
  return withLists(config, { include: include.filter((w) => w !== name), exclude: exclude.filter((w) => w !== name) });
}
