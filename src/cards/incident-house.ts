// The house as the incident cards see it (#234): our cards of one or more dashboards, asked without a screen – what
// they say now, and their diary. Shared by all incident cards of a page with the same selection, and kept when Home
// Assistant builds a card anew after switching pages.
import type { AnotherRoomCard } from './room-card.js';
import type { HomeAssistant } from '../core/types.js';
import type { ConfigIssue } from '../core/config/types.js';
import { isChosen, unknownNames, type IncidentModel, type Named } from '../core/config/incident.js';
import type { Reason } from '../core/reason.js';
import { isGenerated, ourCards, urlPath, type CardConfig, type Placed } from '../core/dashboard.js';
import { TRIFLE, bySeverity, incidentsOf, type Incident } from '../core/incidents.js';
import { LINK_WINDOW_MS } from '../core/link-quality.js';
import { reasonKey, type Span } from '../core/replay.js';
import { watchedEntitiesChanged } from '../core/watch.js';
import { sameWords } from '../core/day.js';
import { complain, createCards, paced, type Rest } from './incident-source.js';
import { DAYS, IncidentLog, type Day } from './incident-log.js';

const MIN = 60_000;
/** rules turn by time as well (window open too long …): a card is asked again after this at the latest */
export const AGAIN = MIN;
/** right after opening: at most this long "one moment" for what the cards still load */
const PATIENCE = 10_000;

/** an incident card on the page */
export interface Watcher {
  changed: () => void;
  /** it shows a day or the week: someone is waiting for the diary */
  open: boolean;
  /** only looking: the dashboard is being edited, nothing is worked out for that */
  idle?: boolean;
}

const HOUSES = new Map<string, IncidentHouse>();

/** a short fingerprint of a text (53 bits) – tells whether kept results still fit */
export function fingerprint(s: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** the dashboards' configurations; what cannot be read is named */
async function dashboards(hass: HomeAssistant, model: Pick<IncidentModel, 'dashboards'>, issues: ConfigIssue[]): Promise<Placed[]> {
  const names = model.dashboards.length ? model.dashboards : [location.pathname];
  const boards: Array<{ board: string; config: unknown }> = [];
  let generated = false;
  for (const name of names) {
    try {
      const config = await hass.callWS<{ views?: unknown }>({ type: 'lovelace/config', url_path: urlPath(name), force: false });
      generated ||= isGenerated(config);
      boards.push({ board: urlPath(name) ?? 'lovelace', config });
    } catch {
      // the default dashboard as Home Assistant makes it has no configuration at all
      if (model.dashboards.length) issues.push({ path: 'dashboard', key: 'incident.dashboard_missing', params: { name } });
      else generated = true;
    }
  }
  const cards = ourCards(boards, hass.user?.id);
  if (!cards.length && !issues.some((i) => i.path === 'dashboard')) issues.push({ path: 'dashboard', key: generated ? 'incident.generated' : 'incident.no_cards' });
  return cards;
}

/** one of our cards by the name it gives itself; without `card` its configuration does not work */
export interface Found extends Placed, Named {
  card?: AnotherRoomCard;
}

/** our cards on the dashboards, created without a screen */
export async function findCards(hass: HomeAssistant, model: Pick<IncidentModel, 'dashboards'>, issues: ConfigIssue[]): Promise<Found[]> {
  const placed = await dashboards(hass, model, issues);
  const made = await createCards(hass, placed.map((p) => p.config));
  return placed.map((p, i) => {
    const c = p.config;
    const title = made[i]?.title ?? String(c.name ?? c.area ?? c.entity ?? c.device ?? c.type);
    if (!made[i]) issues.push({ path: 'dashboard', key: 'incident.broken', params: { name: title } });
    return { ...p, title, ...(typeof c.area === 'string' ? { area: c.area } : {}), card: made[i] };
  });
}

/** finds the cards and asks them for the first time – in small portions, the page stays usable */
export async function openHouse(hass: HomeAssistant, model: IncidentModel): Promise<{ house: IncidentHouse; issues: ConfigIssue[] }> {
  const issues: ConfigIssue[] = [];
  const all = (await findCards(hass, model, issues)).filter((x): x is Found & { card: AnotherRoomCard } => !!x.card);
  for (const path of ['include', 'exclude'] as const) {
    for (const name of unknownNames(all, model[path])) issues.push({ path, key: 'incident.unknown_card', params: { name, names: [...new Set(all.map((x) => x.title))].join(', ') } });
  }
  const chosen = all.filter((x) => isChosen(x, model));
  const key = fingerprint(JSON.stringify([typeof __BUILD__ === 'string' ? __BUILD__ : '', hass.config?.time_zone, hass.config?.unit_system?.temperature, chosen.map((x) => x.config)]));
  let house = HOUSES.get(key);
  if (!house) {
    // an older selection nobody looks at any more
    for (const [k, h] of HOUSES) if (h.left) HOUSES.delete(k);
    house = new IncidentHouse(chosen.map((x) => x.card), chosen.map((x) => x.config), key, hass);
    HOUSES.set(key, house);
  }
  await house.ready;
  return { house, issues };
}

export class IncidentHouse {
  readonly log: IncidentLog;
  /** every card was asked once */
  readonly ready: Promise<void>;
  /** per card: what it says, and when it was asked */
  private _said: Reason[][] = [];
  private _asked: number[] = [];
  private _settled: boolean[] = [];
  /** when a message was heard first, 0 = it was there from the start – for those the diary does not know yet */
  private _heard = new Map<string, number>();
  private _watchers = new Set<Watcher>();
  /** the lists as they were made last */
  private _days?: Day[];
  private _wake?: () => void;
  /** something new since the diary was written */
  private _news = false;
  private _soon?: number;

  constructor(
    readonly cards: AnotherRoomCard[],
    readonly configs: CardConfig[],
    key: string,
    private _hass: HomeAssistant,
  ) {
    this.log = new IncidentLog(configs, key, () => ((this._days = undefined), this._notify()), () => this._rest());
    cards.forEach((c, i) => (c.onLoaded = () => this._ask(i) && this._notify()));
    this.ready = this._first();
  }

  get watched(): boolean {
    return this._watchers.size > 0;
  }
  /** someone the diary is written for */
  private get _wanted(): boolean {
    return [...this._watchers].some((w) => !w.idle);
  }
  /** its cards are gone – they may come back */
  left = false;

  private async _first(): Promise<void> {
    const pause = paced();
    for (let i = 0; i < this.cards.length; i++) {
      this._ask(i);
      await pause();
    }
    for (const k of this._heard.keys()) this._heard.set(k, 0);
    // an answer that never comes must not keep everyone waiting
    window.setTimeout(() => {
      this._patient = false;
      this._notify();
    }, PATIENCE);
  }

  private _patient = true;
  /** the cards still load what some of their messages need ("unstable") – only right after opening */
  get settling(): boolean {
    return this._patient && this._settled.some((x) => !x);
  }

  watch(w: Watcher): () => void {
    this._watchers.add(w);
    this.left = false;
    this._wake?.();
    // the page's own cards first
    window.clearTimeout(this._soon);
    this._soon = window.setTimeout(() => this.write(), w.open ? 0 : 3000);
    return () => {
      this._watchers.delete(w);
      this.left = !this.watched;
      if (this.left) window.clearTimeout(this._soon);
    };
  }

  /** new states: asks the cards they concern */
  push(hass: HomeAssistant): void {
    const old = this._hass;
    // while Home Assistant starts, half of the house is "unavailable" – that says nothing
    if (hass === old || (hass.config?.state && hass.config.state !== 'RUNNING')) return;
    this._hass = hass;
    const anew = old.entities !== hass.entities || old.devices !== hass.devices || !sameWords(old, hass);
    const now = Date.now();
    let changed = anew;
    let late = 2; // of those waiting for their turn only a few at a time
    this.cards.forEach((c, i) => {
      if (anew) this._days = undefined;
      if (anew || watchedEntitiesChanged(old, hass, c.watchedIds) || (now - this._asked[i] > AGAIN && late-- > 0)) changed = this._ask(i, anew) || changed;
    });
    if (changed) {
      this._news = true;
      this._notify();
    }
    this.write();
  }

  /** cards that fail with what this house holds: named, and the others go on */
  private _broken = new Set<number>();
  /** … now or when they were asked about the past */
  get broken(): string[] {
    return [...new Set([...this._broken].map((i) => this.cards[i].title).concat(this.log.broken))];
  }

  /** asks one card – `anew`: devices or entities are others than before; did its answer change? */
  private _ask(i: number, anew = false): boolean {
    const card = this.cards[i];
    const was = this._broken.has(i);
    let said: Reason[] = [];
    try {
      if (anew) card.prepare(this._hass);
      card.hass = this._hass;
      said = card.incidents();
      // learning a device's usual silence calls `onLoaded` when it is done
      void card.learnSilence();
      this._broken.delete(i);
    } catch (e) {
      complain(card.title, e);
      this._broken.add(i);
    }
    this._asked[i] = Date.now();
    const settled = this._settled[i];
    this._settled[i] = settled || card.settled || this._broken.has(i);
    const same = JSON.stringify(said) === JSON.stringify(this._said[i]);
    this._said[i] = said;
    if (!same) {
      const keys = new Set(this._said.flatMap((list, k) => list.map((r) => reasonKey(r, k))));
      for (const k of this._heard.keys()) if (!keys.has(k)) this._heard.delete(k);
      for (const r of said) {
        const k = reasonKey(r, i);
        if (!this._heard.has(k)) this._heard.set(k, Date.now());
      }
    }
    return !same || settled !== this._settled[i] || was !== this._broken.has(i);
  }

  /** brings the diary up to date when it is time: soon after news while someone looks at it, else now and then */
  write(): void {
    const { log } = this;
    if (!this._wanted || log.busy) return;
    const open = [...this._watchers].some((w) => w.open);
    if (Date.now() - log.at < (open ? (this._news ? MIN : 5 * MIN) : 15 * MIN)) return;
    this._news = false;
    void log.update(this._hass);
  }

  /** a pause for the page: short while someone waits, longer in the background; nobody there: until someone is */
  private readonly _rest: Rest = async () => {
    const open = [...this._watchers].some((w) => w.open);
    await new Promise((res) => setTimeout(res, open ? 0 : 15));
    while (!this._wanted) await new Promise<void>((res) => (this._wake = res));
  };

  private _notify(): void {
    for (const w of this._watchers) w.changed();
  }

  /** the last days, today first */
  days(): Day[] {
    if (!this._days || this._days[0].to < Date.now()) this._days = Array.from({ length: DAYS }, (_, d) => this.log.day(d, this._hass));
    return this._days;
  }

  /** what needs attention now – `times[0].from` is since when; `days` as `days()` returned them */
  now(days: Day[]): Incident[] {
    const hass = this._hass;
    const now = Date.now();
    // today may not be in the diary yet (just opened, just after midnight): what was so all day long on the last day
    // it knows, and still is, will hardly be news
    const last = days.find(isTelling);
    const lasting = new Set(last?.incidents.filter((i) => i.lasting).map((i) => i.key));
    const spans: Span[] = this._said.flatMap((list, card) =>
      list.map((reason) => {
        const key = reasonKey(reason, card);
        // "unstable" looks back over a day, it did not begin at a certain moment
        if (reason.code === 'device.flaky') return { key, card, reason, from: now - LINK_WINDOW_MS, to: now };
        return { key, card, reason, from: Math.min(now, since(key, days) ?? reason.since ?? (this._heard.get(key) || now)), to: now };
      }),
    );
    const old = (s: Span): boolean => lasting.has(s.key) || !!s.reason.values?.lasting;
    const o = { now: true, platformOf: (id: string) => hass.entities?.[id]?.platform, platformOfDevice: (dev: string) => Object.values(hass.entities ?? {}).find((e) => e.device_id === dev)?.platform };
    return [
      ...incidentsOf(spans.filter((s) => !old(s)), o).map((i) => (lasting.has(i.key) ? { ...i, lasting: true } : i)),
      ...incidentsOf(spans.filter(old), { ...o, period: { from: now, to: now } }),
    ].sort(bySeverity);
  }
}

/** something of this day has been worked out */
export const isKnown = (d: Day): boolean => d.until > d.from;
/** … and enough of it: in the first minutes of a day everything is still too short to be listed */
const isTelling = (d: Day): boolean => d.until - d.from > TRIFLE;

/** since when a message goes on without a break, over midnight as well */
function since(key: string, days: Day[]): number | undefined {
  let from: number | undefined;
  for (const d of days) {
    if (from === undefined && !isTelling(d)) continue;
    const last = d.incidents.find((i) => i.key === key)?.times.slice(-1)[0];
    if (!last || last.to < d.until - 1000 || (from !== undefined && d.until < d.to)) return from;
    from = last.from;
    if (from > d.from) return from;
  }
  return from;
}
