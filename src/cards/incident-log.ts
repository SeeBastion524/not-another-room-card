// The diary of the incident card (#234): what our cards said in the last seven days. Every stretch of time is
// worked out once per device and kept in the browser – later only what came since. The most recent minutes are
// always worked out again, because the recorder and its 5-minute means lag behind.
import type { HomeAssistant } from '../core/types.js';
import type { CardConfig } from '../core/dashboard.js';
import { dayStart } from '../core/day.js';
import { continued, type Span } from '../core/replay.js';
import { incidentsOf, type Incident, type Restart } from '../core/incidents.js';
import { isPaused } from '../core/pause.js';
import { IncidentSource, complain, type Rest, type Stretch } from './incident-source.js';

/** a past day of which this much is known says well enough what was so all day long */
const MOST = 12 * 3600_000;

/** as many days as the week view shows */
export const DAYS = 7;

const MIN = 60_000;
/** the grid of the 5-minute means; what is younger than two of them is preliminary */
const GRID = 5 * MIN;

/** one day; everything but `tail` is kept in the browser */
interface DayRecord {
  from: number;
  /** final up to here */
  done: number;
  spans: Span[];
  restarts: Restart[];
  /** messages that had already held all through the day before */
  before?: string[];
  /** no history before this moment: Home Assistant keeps less */
  known?: number;
  /** the preliminary minutes after `done` – `before` as long as nothing of the day is final */
  tail?: Stretch & { to: number; before?: string[] };
}

export interface Day {
  from: number;
  /** the end of the day (ms, inclusive) */
  to: number;
  /** worked out up to here – `from` = nothing yet */
  until: number;
  incidents: Incident[];
  /** stretches without data: Home Assistant was off, or its history does not reach that far */
  gaps: Restart[];
  /** nothing is known about this day */
  empty: boolean;
}

const PREFIX = 'arc-incidents:';
/** another selection or version: its diary is thrown away after this time without use */
const STALE = 2 * 24 * 60 * MIN;

export class IncidentLog {
  private _days = new Map<number, DayRecord>();
  private _source?: IncidentSource;
  private _registry: unknown[] = [];
  /** entities Home Assistant keeps no history about */
  unrecorded: string[] = [];
  /** cards that could not be asked about some stretch */
  broken: string[] = [];
  /** the last attempt to load the history failed */
  failed = false;
  busy = false;
  /** when all days were brought up to date last (ms), successfully or not – 0 = never */
  at = 0;

  constructor(
    private _configs: CardConfig[],
    /** changes whenever another result is to be expected: version, cards, zone */
    private _key: string,
    private _changed: () => void = () => undefined,
    private _rest?: Rest,
  ) {
    this._restore();
  }

  /** brings all days up to date, today first */
  async update(hass: HomeAssistant, now = Date.now()): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const zone = hass.config?.time_zone;
      const source = await this._open(hass, now);
      const oldest = dayStart(now, zone, 1 - DAYS);
      for (const from of this._days.keys()) if (from < oldest) this._days.delete(from);
      const settled = Math.floor(now / GRID) * GRID - 2 * GRID;
      for (let d = 0; d < DAYS; d++) {
        const from = dayStart(now, zone, -d);
        await this._bring(source, from, d ? dayStart(now, zone, 1 - d) - 1 : now, settled);
        // further back there is nothing either
        if ((this._days.get(from)?.known ?? 0) > from) break;
      }
      this.unrecorded = source.data.unrecorded;
      this.broken = [...new Set([...this.broken, ...source.broken])];
      this.at = Date.now();
      this._save();
      source.trim(settled);
      this.failed = false;
    } catch (e) {
      complain('history', e);
      this.failed = true;
      this._source = undefined;
    } finally {
      this.busy = false;
      this.at = Date.now();
      this._changed();
    }
  }

  /** the cards of the past; new ones when devices or entities were renamed, added, paused … */
  private async _open(hass: HomeAssistant, now: number): Promise<IncidentSource> {
    const registry = [hass.entities, hass.devices];
    if (this._source && registry.every((x, i) => x === this._registry[i])) await this._source.advance(hass, now);
    else this._source = await IncidentSource.create(hass, this._configs, now, this._rest);
    this._registry = registry;
    return this._source;
  }

  /** one day up to `end`: final as far as possible, the rest preliminary */
  private async _bring(source: IncidentSource, from: number, end: number, settled: number): Promise<void> {
    let day = this._days.get(from) ?? { from, done: from, spans: [], restarts: [] };
    if (day.done >= end || (day.known ?? 0) > end) return;
    const final = Math.min(end, settled);
    if (final > day.done) {
      const part = await source.stretch(day.done, final, this._rest);
      const known = source.data.knownFrom();
      day = { from, done: final, ...joined(day, part), before: day.before ?? (final < end ? source.heldBefore(part.spans, from) : undefined), ...(known > from + MIN ? { known: Math.min(known, end + 1) } : {}) };
      this._days.set(from, day);
      this._save();
      this._changed();
    }
    if (final < end) {
      const tail = await source.stretch(day.done, end, this._rest);
      // the first minutes after midnight: what goes on from yesterday is no news right away
      const before = day.before ?? source.heldBefore(tail.spans, from);
      this._days.set(from, { ...day, tail: { ...tail, to: end, before } });
      this._changed();
    }
  }

  /** the list of a day: 0 = today, 1 = yesterday … */
  day(d: number, hass: HomeAssistant, now = Date.now()): Day {
    const zone = hass.config?.time_zone;
    const from = dayStart(now, zone, -d);
    const to = dayStart(now, zone, 1 - d) - 1;
    const rec = this._days.get(from);
    // the history begins here, days before it stay empty
    const known = Math.max(0, ...[...this._days.values()].map((r) => r.known ?? 0));
    if (!rec) return { from, to, until: from, incidents: [], gaps: [], empty: known > to };
    const { spans, restarts } = rec.tail ? joined(rec, rec.tail) : rec;
    const until = rec.tail?.to ?? rec.done;
    const { entities, devices } = hass;
    const incidents = incidentsOf(
      // paused by now: not a fault, not in the list
      spans.filter((s) => !s.reason.entity || !isPaused(s.reason.entity, entities, devices)),
      {
        restarts,
        platformOf: (id) => entities?.[id]?.platform,
        platformOfDevice: (dev) => Object.values(entities ?? {}).find((e) => e.device_id === dev)?.platform,
        period: { from, to: until },
        before: (key) => until >= to || (d > 0 && until - from >= MOST) || !!(rec.before ?? rec.tail?.before)?.includes(key),
      },
    );
    const gaps = restarts.filter((r) => r.to - r.from >= GRID);
    if (rec.known) gaps.unshift({ from, to: rec.known });
    return { from, to, until, incidents, gaps, empty: known > until };
  }

  private _restore(): void {
    try {
      const x = JSON.parse(localStorage.getItem(PREFIX + this._key) ?? 'null') as { at: number; days: DayRecord[]; unrecorded: string[]; broken?: string[] } | null;
      for (const d of x?.days ?? []) this._days.set(d.from, d);
      this.unrecorded = x?.unrecorded ?? [];
      this.broken = x?.broken ?? [];
      this.at = x?.at ?? 0;
    } catch {
      /* blocked or damaged storage: worked out again */
    }
  }

  private _save(): void {
    try {
      for (const k of Object.keys(localStorage)) {
        if (k.startsWith(PREFIX) && k !== PREFIX + this._key && !(Date.now() - (JSON.parse(localStorage.getItem(k)!) as { at: number }).at < STALE)) localStorage.removeItem(k);
      }
      const days = [...this._days.values()].map(({ tail: _t, ...d }) => d);
      localStorage.setItem(PREFIX + this._key, JSON.stringify({ at: this.at, days, unrecorded: this.unrecorded, broken: this.broken }));
    } catch {
      /* private mode, storage full: kept for this page view only */
    }
  }
}

/** a day and the stretch that follows */
function joined(day: Stretch, next: Stretch): Stretch {
  const known = new Set(day.restarts.map((r) => r.to));
  return { spans: continued(day.spans, next.spans), restarts: [...day.restarts, ...next.restarts.filter((r) => !known.has(r.to))] };
}
