// Incident card (#234): what is yellow or red in the house – now, on a day, in the last seven days. It asks our cards
// on the dashboard (IncidentHouse) and has no rules of its own.
import { css, html, nothing, type TemplateResult } from 'lit';
import type { ConfigIssue } from '../core/config/types.js';
import { INCIDENT_VIEWS, type IncidentView } from '../core/config/incident.js';
import type { Reason } from '../core/reason.js';
import { dateText, dayShare, dayStart, timeText } from '../core/day.js';
import { deviceName } from '../core/devices.js';
import { LEVELS, UNSTABLE, levelOf, mostFrequent, type Incident } from '../core/incidents.js';
import { ArcDetailSheet } from '../sheet/detail-sheet.js';
import type { SheetRequest } from '../sheet/types.js';
import { NotAnotherIncidentEditor } from '../editor/incident-editor.js';
import { colorVars, incidentStyles } from '../styles.js';
import { IncidentElement, news } from './incident-base.js';
import { DAYS, type Day } from './incident-log.js';
import { isKnown, type IncidentHouse } from './incident-house.js';

export const INCIDENT_CARD_TAG = 'not-another-incident-card';

const MIN = 60_000;
/** untouched for this long: back to the start view */
const BACK_AFTER = 2 * MIN;
/** a message this often in the week is worth a line of its own */
const OFTEN = 3;

/** sentences for the wait, and how long each stays (ms) */
const JOKES = 7;
const JOKE = 4000;

const pct = (x: number): string => `${(x * 100).toFixed(2)}%`;

export class NotAnotherIncidentCard extends IncidentElement {
  static properties = { _view: { state: true }, _day: { state: true }, _joke: { state: true } };
  declare _view: IncidentView;
  /** the day shown: 0 = today, 1 = yesterday … */
  declare _day: number;
  /** which sentence shortens the wait */
  declare _joke: number;

  private _backTimer?: number;
  private _jokeTimer?: number;
  /** in the badge's window: shows this card there again */
  private _home?: () => void;

  static getConfigElement(): Promise<HTMLElement> {
    return NotAnotherIncidentEditor.create('card');
  }

  constructor() {
    super();
    this._view = 'now';
    this._day = 0;
    this._joke = Math.floor(Math.random() * JOKES);
  }

  setConfig(config: unknown): void {
    super.setConfig(config);
    this._view = this._model!.view;
    this._day = 0;
    this._watcher.open = this._view !== 'now';
  }

  /** the card in the badge's window; `home` shows it again, the house is the badge's if that has one already */
  inWindow(home: () => void, house: IncidentHouse | undefined, issues: ConfigIssue[]): void {
    this._home = home;
    this._house = house;
    this._issues = issues;
  }

  getCardSize(): number {
    return this._model?.view === 'now' ? 4 : 8;
  }

  getGridOptions(): Record<string, unknown> {
    return { columns: 12, min_columns: 4, rows: 'auto' };
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    window.clearTimeout(this._backTimer);
    window.clearTimeout(this._jokeTimer);
    this._jokeTimer = undefined;
    // coming back to the page: the start view – but from a device's window to the list one came from
    if (this._model && !this._home) this._show(this._model.view);
  }

  protected _refresh(): void {
    super._refresh();
    if (this._sheet?.isOpen && this._sheet.req?.list) this._sheet.requestUpdate();
  }

  /** the next sentence if it takes longer */
  protected updated(): void {
    const waits = !!this.renderRoot?.querySelector('.joke');
    if (waits && !this._jokeTimer) {
      this._jokeTimer = window.setTimeout(() => {
        this._jokeTimer = undefined;
        this._joke = (this._joke + 1) % JOKES;
      }, JOKE);
    } else if (!waits) {
      window.clearTimeout(this._jokeTimer);
      this._jokeTimer = undefined;
    }
  }

  // ---------- views ----------

  private _show(view: IncidentView, day = 0): void {
    this._view = view;
    this._day = day;
    this._watcher.open = view !== 'now';
    if (this._unwatch) this._house!.write();
  }

  /** a wall panel nobody touches goes back to the start view – not while a detail window is open over the card */
  private _touched(): void {
    window.clearTimeout(this._backTimer);
    const start = this._model!.view;
    if (this._view === start && !this._day) return;
    this._backTimer = window.setTimeout(() => {
      if (this._sheet?.isOpen && !this._home) return this._touched();
      this._show(start);
    }, BACK_AFTER);
  }

  private _tap(view: IncidentView, day = 0): void {
    this._show(view, day);
    this._touched();
  }

  // ---------- words ----------

  private _date(t: number, o: Intl.DateTimeFormatOptions, to?: number): string {
    return dateText(t, this._lang, this.hass?.config?.time_zone, o, to);
  }

  private _time(t: number): string {
    return timeText(t, this.hass!, this.hass!.config?.time_zone);
  }

  /** "3 min", "1 h 7 min" */
  private _length(ms: number): string {
    const min = Math.max(1, Math.round(ms / MIN));
    return [min >= 60 ? `${Math.floor(min / 60)} h` : '', min % 60 || min < 60 ? `${min % 60} min` : ''].filter(Boolean).join(' ');
  }

  /** "seit 14:05", "seit gestern", "seit Montag", "seit 24. Dez." – empty as long as nobody knows */
  private _since(from: number): string {
    const now = Date.now();
    if (now - from < 1000) return '';
    const zone = this.hass?.config?.time_zone;
    const days = Math.round((dayStart(now, zone) - dayStart(from, zone)) / (24 * 60 * MIN));
    const time = days < 1 ? this._time(from) : days === 1 ? this._t('incident.since_yesterday') : days < DAYS - 1 ? this._date(from, { weekday: 'long' }) : this._date(from, { day: 'numeric', month: 'short' });
    return this._t('sheet.since', { time });
  }

  /** "Heute", "Gestern", "Vorgestern", then the weekday */
  private _dayName(d: number, from: number): string {
    const near = ['sheet.today', 'incident.yesterday', 'incident.day_before'][d];
    return near ? this._t(near) : this._date(from, { weekday: 'long' });
  }

  /** what an entry says, where, and its icon */
  private _words(i: Incident): { text: string; place: string; icon: string } {
    const n = i.devices?.length ?? 0;
    const affected = this._n('incident.affected', n);
    if (i.gateway) return { text: this._t('incident.gateway', { name: deviceName(this.hass?.devices?.[i.gateway]) ?? 'Gateway' }), place: affected, icon: 'mdi:router-wireless-off' };
    // the integration's name as Home Assistant writes it in the registry: "miele" → "Miele"
    if (i.platform) return { text: this._t('incident.device.unavailable', { name: i.platform.charAt(0).toUpperCase() + i.platform.slice(1).replace(/_/g, ' ') }), place: affected, icon: 'mdi:cloud-off-outline' };
    if (i.key === UNSTABLE) return { text: this._t('incident.unstable', { n }), place: this._t('incident.unstable_why'), icon: 'mdi:wifi-strength-alert-outline' };
    if (i.devices) return { text: this._t('incident.together', { n }), place: '', icon: 'mdi:lan-disconnect' };
    return this._reasonWords(i.card, i.reason);
  }

  private _reasonWords(card: number, r: Reason): { text: string; place: string; icon: string } {
    const c = this._house!.cards[card];
    return { text: c.incidentText(r), place: c.place, icon: c.incidentIcon(r) };
  }

  // ---------- detail window ----------

  private _openSheet(req: SheetRequest): void {
    this._sheet = ArcDetailSheet.show(this.hass!, { ...req, back: req.back ?? this._home });
    this._touched();
  }

  /** a list instead of charts: all entries of a day, the devices behind one cause */
  private _openList(title: string, subtitle: string, icon: string, list: () => TemplateResult, back?: () => void): void {
    this._openSheet({ title, subtitle, icon, facet: 'messages', controls: [], series: [], entities: [], list, back });
  }

  /** a tap on an entry: the device's or the room's window – "messages" for now, the history for the past */
  private _openIncident(i: Incident, day: number | undefined, back?: () => void): void {
    if (!i.devices) return this._openReason(i.card, i.reason, day, back);
    const { text, place, icon } = this._words(i);
    const again = (): void => this._openIncident(i, day, back);
    this._openList(text, place, icon, () => html`${i.devices!.map(({ card, reason }) => this._row(this._reasonWords(card, reason), reason.severity, () => this._openReason(card, reason, day, again)))}`, back);
  }

  private _openReason(card: number, r: Reason, day: number | undefined, back?: () => void): void {
    const c = this._house!.cards[card];
    const show = (reason: Reason, from?: () => void): void => {
      const req = c.incidentSheet(reason);
      const page = reason.code.startsWith('device.') ? reason.device : undefined;
      this._openSheet({
        ...req,
        facet: day === undefined ? 'messages' : 'history',
        ...(day ? { hours: 72 } : {}),
        ownWindows: true,
        page,
        back: from,
        // a device named in the window (or an entity without one): its own window, and back again
        onDevice: (key) => show({ code: 'device.unavailable', severity: 'info', ...(this.hass!.devices?.[key] ? { device: key } : { entity: key }) }, () => show(reason, from)),
      });
    };
    show(r, back);
  }

  /** all entries of a view, by severity – what does not fit on the card */
  private _openAll(day: number | undefined): void {
    const d = day === undefined ? undefined : this._days[day];
    const title = d ? this._date(d.from, { weekday: 'long', day: 'numeric', month: 'long' }) : this._t('incident.now');
    const again = (): void => this._openAll(day);
    const list = (): TemplateResult => {
      // as it is by now – the window stays open while things change
      const all = day === undefined ? this._now : this._days[day].incidents;
      return html`${LEVELS.map((level) => {
        const some = news(all).filter((i) => levelOf(i) === level);
        return some.length ? html`<div class="i-sec">${this._t(`incident.level.${level}`)} · ${some.length}</div>${some.map((i) => this._entry(i, day, again))}` : nothing;
      })}${day === undefined ? nothing : this._axis()}${this._lasting(all, day, again)}`;
    };
    this._openList(title, this._count(news(d?.incidents ?? this._now).length), d ? 'mdi:calendar-today' : 'mdi:home-alert-outline', list);
  }

  // ---------- parts ----------

  private _row(w: { text: string; place: string; icon: string }, severity: string, open: () => void, right: unknown[] = [], lane: unknown = nothing): TemplateResult {
    const flat = !w.place && !right[1];
    return html`<button class="inc ${severity} ${flat ? 'flat' : ''}" @click=${open}>
      <ha-icon .icon=${w.icon}></ha-icon>
      <span class="i-t">${w.text}</span><span class="i-w">${right[0] ?? nothing}</span>
      ${flat ? nothing : html`<span class="i-p">${w.place}</span><span class="i-w">${right[1] ?? nothing}</span>`}
      ${lane}
    </button>`;
  }

  /** one entry: now with "since", on a day with beginning, duration and its own lane */
  private _entry(i: Incident, day: number | undefined, back?: () => void): TemplateResult {
    const w = this._words(i);
    const open = (): void => this._openIncident(i, day, back);
    if (day === undefined) return this._row(w, i.severity, open, [i.reason.code === 'device.flaky' ? '' : this._since(i.times[0].from)]);
    const times = i.times.length > 1 ? this._t('incident.times', { n: i.times.length }) : '';
    return this._row({ ...w, place: [w.place, times].filter(Boolean).join(' · ') }, i.severity, open, [this._time(i.times[0].from), this._length(i.active)], this._lane(this._days[day], [i]));
  }

  /** the day from 0 to 24 with the strokes of these entries – red on top of yellow */
  private _lane(d: Day, list: Incident[]): TemplateResult {
    const zone = this.hass?.config?.time_zone;
    const at = (t: number): number => (t >= d.to ? 1 : t <= d.from ? 0 : dayShare(t, zone));
    const strokes = list.flatMap((i) => i.times.map((t) => ({ ...t, severity: i.severity }))).sort((a, b) => Number(a.severity === 'crit') - Number(b.severity === 'crit'));
    const tip = strokes.map((s) => `${this._time(s.from)}–${this._time(s.to)}`).join(', ');
    return html`<span class="lane" title=${list.length === 1 ? tip : ''}>${d.gaps.map((g) => html`<b style="left:${pct(at(g.from))};width:${pct(at(g.to) - at(g.from))}" title=${this._t('incident.gap')}></b>`)}${strokes.map(
      (s) => html`<i class=${s.severity} style="left:${pct(at(s.from))};width:${pct(at(s.to) - at(s.from))}"></i>`,
    )}${d.until < d.to ? html`<u style="left:${pct(at(d.until))}"></u>` : nothing}</span>`;
  }

  private _axis(): TemplateResult {
    return html`<div class="axis-h" aria-hidden="true">${[0, 6, 12, 18, 24].map((h) => html`<span style="left:${pct(h / 24)}">${h}</span>`)}</div>`;
  }

  /** "Dauerhaft: Schimmelrisiko hoch · Keller, Garage" – what has been so for more than a day is no news */
  private _lasting(all: Incident[], day: number | undefined, back?: () => void): TemplateResult | typeof nothing {
    const by = new Map<string, Incident[]>();
    for (const i of all) if (i.lasting) by.set(this._words(i).text, [...(by.get(this._words(i).text) ?? []), i]);
    if (!by.size) return nothing;
    return html`<div class="i-last">${this._t('incident.lasting')}${[...by].map(
      ([text, list]) => html`<div><span class="dot ${list[0].severity}-c"></span><span>${list.some((i) => this._words(i).place)
        ? html`${text} · ${list.map((i, k) => html`${k ? ', ' : ''}<button @click=${() => this._openIncident(i, day, back)}>${this._words(i).place || '–'}</button>`)}`
        : html`<button @click=${() => this._openIncident(list[0], day, back)}>${text}</button>`}</span></div>`,
    )}</div>`;
  }

  /** the entries of a view: the most severe ones, the rest behind "+n" in the colour of the most severe hidden one */
  private _list(all: Incident[], day: number | undefined): TemplateResult {
    const list = news(all);
    const shown = list.slice(0, this._model!.max);
    const rest = list.length - shown.length;
    return html`${shown.map((i) => this._entry(i, day))}
      ${day !== undefined && shown.length ? this._axis() : nothing}
      ${rest
        ? html`<button class="more" @click=${() => this._openAll(day)}><span class="dot ${list[shown.length].severity}-c"></span>${this._n('incident.more', rest)}<ha-icon icon="mdi:chevron-right"></ha-icon></button>`
        : nothing}
      ${this._lasting(all, day)}`;
  }

  private _head(icon: string, tone: string, title: string, sub: unknown, nav: unknown = nothing): TemplateResult {
    return html`<div class="head"><ha-icon class=${tone} .icon=${icon}></ha-icon><div class="h-t">${title}</div><div class="h-s">${sub}</div>${nav}</div>`;
  }

  private _tabs(): TemplateResult {
    // what is going on now must not get lost behind the other views
    const { list } = this._situation();
    return html`<div class="tabs" role="tablist">${INCIDENT_VIEWS.map(
      (v) => html`<button role="tab" aria-selected=${v === this._view} class=${v === this._view ? 'sel' : ''} @click=${() => this._tap(v)}>${this._t(`incident.${v}`)}${v === 'now' && v !== this._view && list.length
        ? html`<span class="dot ${list[0].severity}-c" title=${this._n('incident.need', list.length)}></span>`
        : nothing}</button>`,
    )}</div>`;
  }

  /** "Einen Moment …" – with a sentence that says it is still at it; in the preview nobody is */
  private _wait(): TemplateResult {
    if (this.preview) return html`<span>${this._t('incident.preview_note')}</span>`;
    return html`<span class="joke">${this._t(`incident.wait.${this._joke + 1}`)}</span>`;
  }

  /** a day not worked out: soon – in the preview not at all */
  private get _pending(): string {
    return this.preview ? 'incident.preview' : 'incident.wait';
  }
  private get _pulse(): string {
    return this.preview ? '' : 'wait';
  }

  private _renderNow(): TemplateResult {
    const { name } = this._model!;
    const { icon, tone, title, list, waits } = this._situation();
    // without a name the count is always there, the line would be empty
    // the preview cannot know what has been so for days: it says that it goes without
    const soFar = this.preview && !this._days.some(isKnown) ? this._t('incident.preview_now') : !name || !list.length ? this._soFar() : '';
    const sub = [name, soFar].filter(Boolean).join(' · ');
    return html`${this._head(icon, tone && `${tone}-c`, title, waits && !list.length ? this._wait() : sub)}${this._tabs()}${this._list(waits ? list : this._now, undefined)}`;
  }

  private _renderDay(): TemplateResult {
    const k = this._day;
    const d = this._days[k];
    const older = this._days[k + 1];
    const step = (to: number, icon: string, key: string, off: boolean): TemplateResult =>
      html`<button class="step ${key}" ?disabled=${off} aria-label=${this._t(`incident.${key}`)} title=${this._t(`incident.${key}`)} @click=${() => this._tap('day', to)}><ha-icon icon=${icon}></ha-icon></button>`;
    const nav = html`<div class="nav">${step(k + 1, 'mdi:chevron-left', 'prev', !older || older.empty)}${step(k - 1, 'mdi:chevron-right', 'next', !k)}<span>${this._dayName(k, d.from)}</span></div>`;
    const ready = isKnown(d);
    const { failed } = this._house!.log;
    const title = ready && !d.empty ? this._count(news(d.incidents).length) : this._t(d.empty || failed ? 'incident.no_data' : this._pending);
    return html`${this._head('mdi:calendar-today', '', title, this._date(d.from, { day: 'numeric', month: 'long' }), nav)}${this._tabs()}
      ${ready ? this._list(d.incidents, k) : failed ? nothing : html`<div class=${this._pulse}>${this._lane(d, [])}</div><div class="note">${this._wait()}</div>`}
      ${this._footnotes(d)}`;
  }

  private _renderWeek(): TemplateResult {
    const days = this._days.filter((d) => !d.empty);
    const ready = days.filter(isKnown);
    const total = ready.reduce((n, d) => n + news(d.incidents).length, 0);
    const first = days[days.length - 1].from;
    const range = this._date(first, { day: 'numeric', month: 'long' }, days[0].from);
    const often = mostFrequent(ready, OFTEN, 3);
    return html`${this._head('mdi:calendar-week', '', ready.length ? this._count(total) : this._t(this._house!.log.failed ? 'incident.no_data' : this._pending), ready.length < days.length && !this.preview ? `${range} · ${this._t('incident.days_ready', { n: ready.length, total: days.length })}` : range)}${this._tabs()}
      ${days.map((d, k) => this._weekRow(d, k))}
      <div class="wx">${this._axis()}</div>
      <div class="note">${this.preview && ready.length < days.length ? this._wait() : this._t('incident.tap_day')}</div>
      ${often.length
        ? html`<div class="often"><div class="i-sec">${this._t('incident.frequent')}</div>${often.map(({ incident: i, count }) => {
            const w = this._words(i);
            return html`<button class="fr" @click=${() => this._openIncident(i, DAYS)}><ha-icon class="${i.severity}-c" .icon=${w.icon}></ha-icon><span>${w.text}${w.place ? html`<span class="i-p"> · ${w.place}</span>` : nothing}</span><span>${this._t('incident.times', { n: count })}</span></button>`;
          })}</div>`
        : nothing}
      ${this._footnotes(days[days.length - 1])}`;
  }

  private _weekRow(d: Day, k: number): TemplateResult {
    const ready = isKnown(d);
    const list = news(d.incidents);
    const crit = list.filter((i) => i.severity === 'crit').length;
    const warn = list.length - crit;
    const name = k ? this._date(d.from, { weekday: 'long' }) : this._t('sheet.today');
    const label = [name, !ready ? this._t('incident.loading') : list.length ? '' : this._t('incident.quiet_day'), crit ? `${this._t('incident.level.crit')} ${crit}` : '', warn ? `${this._t('incident.level.warn')} ${warn}` : ''].filter(Boolean).join(', ');
    const mark = (n: number, tone: string): unknown => (n ? html`<span class="wn ${tone}-c"><span class="dot"></span>${n}</span>` : nothing);
    return html`<button class="wd" aria-label=${label} @click=${() => this._tap('day', k)}>
      <span class="wl">${name}</span><span class="ws">${k ? this._date(d.from, { weekday: 'short' }) : name}</span>
      <span class=${ready ? '' : this._pulse}>${this._lane(d, list)}</span>
      <span class="wc">${!ready ? html`<span class="i-p">…</span>` : list.length ? html`${mark(crit, 'crit')}${mark(warn, 'warn')}` : html`<span class="i-p">${this._t('incident.quiet_day')}</span>`}</span>
    </button>`;
  }

  /** what the list cannot know: "no history" must never look like "quiet" */
  private _footnotes(d: Day): TemplateResult | typeof nothing {
    const { log } = this._house!;
    const known = d.gaps[0]?.from === d.from ? d.gaps[0].to : undefined;
    const notes = [
      log.failed ? [this._t('incident.failed')] : [],
      known && !d.empty ? [this._t('incident.known_from', { time: `${this._date(known, { day: 'numeric', month: 'short' })}, ${this._time(known)}` })] : [],
      log.unrecorded.length ? [this._n('incident.unrecorded', log.unrecorded.length), log.unrecorded.join('\n')] : [],
    ].filter((x) => x.length);
    return notes.length ? html`${notes.map(([text, tip]) => html`<div class="note" title=${tip ?? ''}>${text}</div>`)}` : nothing;
  }

  private _renderIssues(): TemplateResult | typeof nothing {
    const broken = (this._house?.broken ?? []).map((name) => ({ path: name, key: 'incident.failing', params: { name } }));
    const issues: ConfigIssue[] = [...this._model!.issues, ...this._issues, ...broken];
    if (!issues.length) return nothing;
    return html`<details class="issues" ?open=${!this._house?.cards.length}>
      <summary>${this._t('ui.config_issues')} (${issues.length})</summary>
      <ul>${issues.map((i) => html`<li><code>${i.path}</code> ${this._t(i.key, i.params)}</li>`)}</ul>
    </details>`;
  }

  protected render(): TemplateResult | typeof nothing {
    const m = this._model;
    if (!m || !this.hass) return nothing;
    const { name } = m;
    const body = !this._house || !this._days.length
      ? this._renderNow()
      : !this._house.cards.length
        ? this._head('mdi:home-off-outline', '', this._t('incident.nothing_to_ask'), name ?? '')
        : this._view === 'now'
          ? this._renderNow()
          : this._view === 'day'
            ? this._renderDay()
            : this._renderWeek();
    const inner = html`<div class="wrap">${body}${this._renderIssues()}</div>`;
    const touched = (): void => this._touched();
    // in the badge's window no `ha-card`: glass themes draw a layer and a frame on every one – a card within the card
    return this._home ? html`<div class="box win" @pointerdown=${touched}>${inner}</div>` : html`<ha-card class="box" @pointerdown=${touched}>${inner}</ha-card>`;
  }

  static styles = [
    incidentStyles,
    css`
      :host { ${colorVars} display: block; }
      .box { height: 100%; box-sizing: border-box; padding: 16px 18px; container-type: inline-size; overflow: hidden; color: var(--primary-text-color); }
      /* the badge's window: it has the surface and, in the corner, the button to close it */
      .win { padding: 0; }
      .win .head { padding-right: 46px; }
      button { font: inherit; color: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
      button:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
      .ok-c { color: var(--arc-color-ok); }
      .head { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; grid-template-areas: 'icon title nav' 'icon sub nav'; align-items: center; min-height: 46px; }
      .head > ha-icon { grid-area: icon; margin-right: 13px; --mdc-icon-size: 34px; color: var(--secondary-text-color); }
      .head > ha-icon.ok-c { color: var(--arc-color-ok); }
      .head > ha-icon.warn-c { color: var(--arc-color-warn); }
      .head > ha-icon.crit-c { color: var(--arc-color-crit); }
      .h-t { grid-area: title; font-size: 20px; line-height: 1.25; }
      .h-s { grid-area: sub; min-height: 18px; font-size: 13px; line-height: 1.35; color: var(--secondary-text-color); }
      /* opened with a diary at hand it is over at once – no sentence flashing up for that */
      .joke { animation: i-joke 0.3s 0.5s both; }
      @keyframes i-joke { from { opacity: 0; } }
      /* like the energy dashboard's: flat and small, the area to tap is larger; the day below */
      .nav { grid-area: nav; display: grid; grid-template-columns: 34px 34px; justify-content: center; justify-items: center; min-width: 76px; margin-right: -6px; }
      .nav span { grid-column: 1 / 3; font-size: 12px; line-height: 1.35; white-space: nowrap; color: var(--secondary-text-color); }
      .step { position: relative; width: 34px; height: 26px; padding: 0; border: none; background: none; display: flex; align-items: center; justify-content: center; --mdc-icon-size: 18px; }
      .step::after { content: ''; position: absolute; inset: -10px 0 -8px; }
      .step:disabled { opacity: 0.28; cursor: default; }
      .tabs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin: 14px 0 6px; padding: 4px; border-radius: 14px; background: color-mix(in srgb, var(--primary-text-color) 8%, transparent); }
      .tabs button { display: flex; align-items: center; justify-content: center; gap: 7px; min-height: 36px; padding: 0 4px; border: none; border-radius: 10px; background: none; font-size: 14px; color: var(--secondary-text-color); }
      .tabs .sel { background: color-mix(in srgb, var(--primary-color) 28%, transparent); color: var(--primary-text-color); }
      .tabs .dot { width: 8px; height: 8px; }
      .more, .fr { display: flex; align-items: center; gap: 10px; width: 100%; padding: 0; border: none; background: none; text-align: left; font-size: 14px; }
      .more { min-height: 44px; border-top: 1px solid var(--divider-color, rgba(255, 255, 255, 0.12)); }
      .more ha-icon { margin-left: auto; --mdc-icon-size: 18px; color: var(--secondary-text-color); }
      .wd, .wx { display: grid; grid-template-columns: 88px minmax(0, 1fr) 76px; gap: 10px; }
      .wd { align-items: center; width: 100%; min-height: 40px; padding: 0; border: none; border-top: 1px solid var(--divider-color, rgba(255, 255, 255, 0.12)); background: none; text-align: left; font-size: 14px; }
      .wx .axis-h { grid-column: 2; margin: 4px 0 0; }
      .ws { display: none; }
      .wc { display: flex; justify-content: flex-end; gap: 10px; font-variant-numeric: tabular-nums; }
      .wn { display: inline-flex; align-items: center; gap: 5px; }
      .often { margin-top: 10px; border-top: 1px solid var(--divider-color, rgba(255, 255, 255, 0.12)); padding-top: 10px; }
      .fr { min-height: 32px; padding: 2px 0; }
      .fr ha-icon { flex: none; --mdc-icon-size: 19px; }
      .fr > span:last-child { flex: none; margin-left: auto; font-variant-numeric: tabular-nums; }
      .note { margin-top: 8px; font-size: 12px; line-height: 1.4; color: var(--secondary-text-color); }
      .wait { display: block; animation: i-wait 1.6s ease-in-out infinite; }
      div.wait { padding: 16px 0; }
      @keyframes i-wait { 50% { opacity: 0.35; } }
      .issues { margin-top: 10px; font-size: 12px; color: var(--secondary-text-color); }
      .issues ul { margin: 6px 0 0; padding-left: 18px; }
      /* a narrow card: no symbol */
      @container (max-width: 290px) {
        .head { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: 'title nav' 'sub nav'; }
        .head > ha-icon { display: none; }
        .h-t { font-size: 18px; }
        .wd, .wx { grid-template-columns: 42px minmax(0, 1fr) 68px; gap: 8px; }
        .wd { font-size: 13px; }
        .wc { gap: 7px; }
        .wn { gap: 3px; }
        .wx .axis-h span:nth-child(even) { display: none; }
        .wl { display: none; }
        .ws { display: inline; }
        .inc { column-gap: 9px; }
        .axis-h { margin-left: 33px; }
      }
      /* four columns on a phone: the arrows get a line of their own, the week its numbers only */
      @container (max-width: 190px) {
        .head { grid-template-columns: minmax(0, 1fr); grid-template-areas: 'title' 'sub' 'nav'; }
        .h-t { font-size: 16px; }
        .nav { grid-template-columns: 34px minmax(0, 1fr) 34px; margin: 4px -8px 0; align-items: center; }
        .nav span { grid-area: 1 / 2; }
        .nav .next { grid-area: 1 / 3; }
        .wrap { margin: 0 -8px; }
        .tabs { display: flex; padding: 3px; }
        .tabs button { position: relative; flex: 1 1 auto; font-size: 12px; padding: 0 2px; }
        .tabs .dot { position: absolute; top: 3px; right: 3px; width: 6px; height: 6px; }
        .wd { grid-template-columns: 38px minmax(0, 1fr) auto; gap: 0; }
        .fr { gap: 7px; }
        .axis-h span:nth-child(even) { display: none; }
        .wd .lane, .wx, .inc > ha-icon, .i-w { display: none; }
        .inc { grid-template-columns: minmax(0, 1fr); }
        .inc .lane { grid-column: 1; }
        .axis-h { margin-left: 0; }
      }
      @media (prefers-reduced-motion: reduce) { .wait, .joke { animation: none; } .wait { opacity: 0.6; } }
    `,
  ];
}
