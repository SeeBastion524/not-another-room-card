// What the incident card and its badge have in common (#234): the house they ask, and the state it is in.
import { LitElement, type PropertyDeclarations, type PropertyValues } from 'lit';
import type { HomeAssistant } from '../core/types.js';
import type { ConfigIssue } from '../core/config/types.js';
import { normalizeIncidentConfig, type IncidentModel } from '../core/config/incident.js';
import { levelOf, type Incident } from '../core/incidents.js';
import type { ArcDetailSheet } from '../sheet/detail-sheet.js';
import { languageOf, sameWords } from '../core/day.js';
import { localize } from '../i18n/index.js';
import type { Day } from './incident-log.js';
import { AGAIN, isKnown, openHouse, type IncidentHouse, type Watcher } from './incident-house.js';
import { complain } from './incident-source.js';

/** so for days: listed apart, not counted */
export const news = (list: Incident[]): Incident[] => list.filter((i) => !i.lasting);

/** the state of the house in a symbol, a colour and a sentence */
export interface Situation {
  icon: string;
  tone: string;
  title: string;
  /** what needs attention now, the most severe first – as far as that is known (`waits`) */
  list: Incident[];
  /** nobody knows yet what of it has been so for days */
  waits?: boolean;
}

export abstract class IncidentElement extends LitElement {
  static properties: PropertyDeclarations = { hass: { attribute: false }, preview: { type: Boolean }, _model: { state: true }, _round: { state: true } };
  declare hass?: HomeAssistant;
  /** set by Home Assistant while the dashboard is edited: what is so now, but no history is worked out for it */
  declare preview?: boolean;
  declare _model?: IncidentModel;
  /** something new from the house → render */
  declare _round: number;

  protected _house?: IncidentHouse;
  protected _issues: ConfigIssue[] = [];
  /** what the house says, worked out once per change */
  protected _days: Day[] = [];
  protected _now: Incident[] = [];
  protected _sheet?: ArcDetailSheet;
  protected _unwatch?: () => void;
  protected readonly _watcher: Watcher = { open: false, changed: () => this._refresh() };
  private _opening = false;

  constructor() {
    super();
    this._round = 0;
  }

  static getStubConfig(): Record<string, unknown> {
    return {};
  }

  setConfig(config: unknown): void {
    this._model = normalizeIncidentConfig(config);
    this._leave();
    this._house = undefined;
  }

  connectedCallback(): void {
    super.connectedCallback();
    this._enter();
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this._leave();
  }

  protected _enter(): void {
    if (!this._house || !this.isConnected || this._unwatch) return;
    this._watcher.idle = !!this.preview;
    this._unwatch = this._house.watch(this._watcher);
    this._house.push(this.hass!);
    this._refresh();
  }

  protected _leave(): void {
    this._unwatch?.();
    this._unwatch = undefined;
  }

  /** looks for the cards – once per configuration */
  protected async _open(): Promise<void> {
    const model = this._model!;
    this._opening = true;
    try {
      const { house, issues } = await openHouse(this.hass!, model);
      if (model !== this._model) return;
      this._house = house;
      this._issues = issues;
      this._enter();
    } catch (e) {
      complain('house', e);
      // not again at once: that would ask Home Assistant without end
      await new Promise<void>((res) => window.setTimeout(res, AGAIN));
    } finally {
      this._opening = false;
      this._round++;
    }
  }

  protected shouldUpdate(changed: PropertyValues): boolean {
    const hass = this.hass;
    if (hass && this._model && !this._house && !this._opening) void this._open();
    if (changed.has('preview') && this._unwatch) {
      this._leave();
      this._enter();
    }
    if (changed.has('hass') && hass) {
      if (this._sheet?.isOpen) this._sheet.hass = hass;
      const old = changed.get('hass') as HomeAssistant | undefined;
      if (this._unwatch) this._house!.push(hass);
      // new states come back as `_round` when they say something new
      if (changed.size === 1 && old && sameWords(old, hass)) return false;
    }
    return true;
  }

  protected _refresh(): void {
    if (!this._house) return;
    this._days = this._house.days();
    this._now = this._house.now(this._days);
    this._round++;
  }

  protected _situation(): Situation {
    const house = this._house;
    if (!house || !this._days.length) return { icon: 'mdi:home-outline', tone: '', title: this._t('incident.wait'), list: [], waits: true };
    if (!house.cards.length) return { icon: 'mdi:home-off-outline', tone: '', title: this._t('incident.nothing_to_ask'), list: [] };
    const all = news(this._now);
    // no day in the diary yet: these could all have been so for weeks – only a safety alarm does not wait for that
    const unsure = !house.log.failed && !this._days.some((d) => isKnown(d) || d.empty) && all.some((i) => levelOf(i) !== 'safety');
    const waits = !this.preview && (unsure || house.settling);
    const list = waits ? all.filter((i) => levelOf(i) === 'safety') : all;
    if (list.length) return { icon: 'mdi:home-alert-outline', tone: list[0].severity, title: this._n('incident.need', list.length), list, waits };
    if (waits) return { icon: 'mdi:home-outline', tone: '', title: this._t('incident.wait'), list, waits };
    if (this._now.length) return { icon: 'mdi:home-outline', tone: '', title: this._t('incident.no_news'), list };
    return { icon: 'mdi:home-heart', tone: 'ok', title: this._t('incident.quiet'), list };
  }

  protected _count(n: number): string {
    return n ? this._n('incident.count', n) : this._t('incident.count_none');
  }

  /** "heute 3 Meldungen" – empty as long as today is not in the diary */
  protected _soFar(): string {
    const today = this._days[0];
    if (!today || !isKnown(today)) return '';
    const n = news(today.incidents).length;
    return this._t(n ? 'incident.so_far' : 'incident.so_far_none', { count: this._count(n) });
  }

  protected _t(key: string, params?: Record<string, string | number>): string {
    return localize(this._lang, key, params);
  }

  protected get _lang(): string | undefined {
    return languageOf(this.hass);
  }

  /** "1 …" or "{n} …" */
  protected _n(key: string, n: number, params: Record<string, string | number> = {}): string {
    return this._t(n === 1 ? `${key}_one` : key, { n, ...params });
  }
}
