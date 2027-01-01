// Detail sheet (concept §9.3): facets Control · History · Devices, shown only when they have content.
// Rendered as a native <dialog> in the top layer – independent of card containment and transforms;
// looks come from the theme's dialog variables (Frosted Glass: popup surface, blur, scrim).
// Layout v0.1.2 (design canvas "Raumklima v2"): header with room icon + status, icon tabs,
// dial + climate insight, history as cards with one shared reading line, devices with chips.
import { setpointScale } from '../core/setpoint.js';
import { colorToCss } from '../core/color.js';
import { colorVars, incidentStyles } from '../styles.js';
import { connectedClients } from '../core/clients.js';
import { LitElement, css, html, nothing, svg, type TemplateResult } from 'lit';
import type { HassEntity, HomeAssistant } from '../core/types.js';
import { formatNumber, formatState, isOffline, isUnavailable, tempUnit } from '../core/format.js';
import { fromCelsius, isPlausibleTemp, num, toCelsius } from '../core/channel.js';
import { shortName } from '../core/names.js';
import { stepTarget } from '../core/actions.js';
import {
  ON,
  despike,
  domain,
  linePath,
  decimate,
  parseAvailability,
  parseSeries,
  segments,
  stepAreaPath,
  stepPath,
  isCountSeries,
  tAt,
  tickHours,
  timeTicks,
  uptimeBins,
  valueAt,
  valueTicks,
  x,
  y,
  type Point,
  energyFromPower,
  fetchHistory,
  rangeStart,
  tileDecimals,
  TODAY,
  type Scale,
} from '../core/history.js';
import { absoluteHumidity, combineSeries } from '../core/humidity.js';
import { COMFORT_RH, climateInsight, coldReason, coldStorageKind, condenses, findOutdoor, humidityReason, mouldReason, type ClimateInsight, type ColdKind } from '../core/comfort.js';
import { coldLimits, isUpdate, reasonText, worstSeverity, type Reason } from '../core/reason.js';
import { reasonContext } from '../core/reason-context.js';
import { deviceName } from '../core/devices.js';
import { openDevicePage } from '../core/events.js';
import { deviceHealth, healthIndex, type DeviceHealth, type HealthIndex } from '../core/health.js';
import { entityIcon, HVAC_ICONS, presetIcon } from '../core/icons.js';
import { isPaused, pausedEntities } from '../core/pause.js';
import { limitLookup } from '../core/learn.js';
import { dateText, languageOf, timeText } from '../core/day.js';
import { localize } from '../i18n/index.js';
import type { ControlSpec, Facet, SeriesSpec, SheetRequest, SourceRef } from './types.js';

export const SHEET_TAG = 'arc-detail-sheet';
/** history states that are gaps, not modes */
const GAP_STATES = new Set(['unavailable', 'unknown']);
const HOUR = 3600 * 1000;
const W = 440; // chart viewBox width
// 7 days dropped (07.12.2026): unreadable at this width and the heaviest history request on wall panels;
// longer patterns are judged by the card itself (flaky links, setpoint not reached)
// "today" (since midnight, 11.12.2026): what energy apps count – yield, import, export of the day
const RANGES = [TODAY, 6, 24, 72];
const FACET_ICONS: Record<Facet, string> = { control: 'mdi:tune-variant', history: 'mdi:chart-line', messages: 'mdi:message-alert-outline' };
const SEVERITY_ICON: Record<string, string> = { crit: 'mdi:alert-circle', warn: 'mdi:alert', info: 'mdi:information-outline', paused: 'mdi:pause-circle-outline' };

/** what a detail window has to say (C1): its own reasons and those of the devices involved, the line on top */
interface Messages {
  own: Reason[];
  devices: Array<{ key: string; name: string; level: string; reasons: Reason[] }>;
  count: number;
  /** worst of all (crit / warn colour the tab's dot) */
  worst: string;
  /** the most important yellow/red one for the line on top */
  top?: { severity: string; text: string };
}

type RawHistory = Record<string, Array<{ s?: string; a?: Record<string, unknown>; lu?: number; lc?: number }>>;
/** what every history card shares: time range, x-scale, reading line and the chart wrapper */
interface Frame {
  t0: number;
  t1: number;
  base: Scale;
  cursor?: number;
  chart: (h: number, label: string, body: unknown) => TemplateResult;
  cursorLine: (h: number) => unknown;
  rangeLabel: (h: number) => string;
}

interface Series {
  spec: SeriesSpec;
  pts: Point[];
}

// Small cache: re-opening within a minute does not refetch (performance, concept §12).
const HISTORY_CACHE = new Map<string, { at: number; data: RawHistory }>();


export class ArcDetailSheet extends LitElement {
  static properties = {
    hass: { attribute: false },
    req: { attribute: false },
    _tab: { state: true },
    _hist: { state: true },
    _loading: { state: true },
    _hours: { state: true },
    _cursor: { state: true },
    _drag: { state: true },
    _unlocked: { state: true },
  };

  declare hass?: HomeAssistant;
  declare req?: SheetRequest;
  declare _tab: Facet;
  declare _hist?: RawHistory;
  declare _loading: boolean;
  declare _hours: number;
  declare _cursor?: number;
  /** target being set with plus/minus, not sent yet */
  declare _drag?: number;
  /** setpoint released by hand although a window is open – until the sheet closes or the window does (#236) */
  declare _unlocked: boolean;
  /** the range chosen by hand – a window that asks for another one does not change it */
  private _range = 24;
  private _raf = 0;
  /** debounce of the plus/minus taps (one command 1 s after the last tap) */
  private _commit = 0;
  private _draft?: { c: ControlSpec; v: number };
  /** last set value per entity until HA reports it (no jump back while the service call runs) */
  private _pending = new Map<string, { v: number; at: number }>();
  private _batteries?: { reg: unknown; idx: HealthIndex };
  private _dataCache?: { hist: RawHistory; hours: number; data: Series[] };

  constructor() {
    super();
    this._tab = 'control';
    this._loading = false;
    this._hours = 24;
    this._unlocked = false;
  }

  static show(hass: HomeAssistant, req: SheetRequest): ArcDetailSheet {
    let el = document.querySelector(SHEET_TAG) as ArcDetailSheet | null;
    if (!el) {
      el = document.createElement(SHEET_TAG) as ArcDetailSheet;
      document.body.appendChild(el);
    }
    el.hass = hass;
    // a waiting setpoint belongs to the element shown before – send it by that one's rules
    el._closed();
    el.req = req;
    el._hist = undefined;
    el._cursor = undefined;
    el._hours = req.hours ?? el._range;
    const facets = el._facets();
    el._tab = facets.includes(req.facet) ? req.facet : facets[0];
    void el.updateComplete.then(() => {
      const d = el!.renderRoot.querySelector('dialog');
      if (d && !d.open) d.showModal();
      // from a long list to one of its devices and back: always from the top
      d?.querySelector('.surface')?.scrollTo(0, 0);
      // load the history right away, so the history tab opens without waiting (cached for a minute)
      if (req.series.length) void el!._loadHistory();
    });
    return el;
  }

  get isOpen(): boolean {
    return !!this.renderRoot?.querySelector('dialog')?.open;
  }

  close(): void {
    this.renderRoot.querySelector('dialog')?.close();
  }

  private _t(key: string, params?: Record<string, string | number>): string {
    return localize(this._lang(), key, params);
  }

  /** the sentence for a reason – the same words as on the card (B2) */
  private _reasonText(r: Reason): string {
    return reasonText(r, reasonContext(this.hass!, (k, p) => this._t(k, p), { names: this.req?.names, windows: this.req?.windows }));
  }

  private _lang(): string | undefined {
    return languageOf(this.hass);
  }

  private _facets(msgs = this._messages()): Facet[] {
    const r = this.req;
    if (!r) return [];
    const f: Facet[] = [];
    if (r.controls.length) f.push('control');
    if (r.series.length) f.push('history');
    // a third tab only when there is something to say (C1)
    if (msgs.count) f.push('messages');
    return f;
  }

  /** the window's reasons (from the card) and the reasons of the devices involved – ok ones stay silent */
  private _messages(health = this._involved()): Messages {
    const r = this.req;
    const own = (r?.reasons ?? []).filter((x) => x.severity !== 'ok');
    const hass = this.hass;
    const devices = hass
      ? health
          .filter((d) => d.reasons.length)
          .map((d) => ({ key: d.device?.id ?? d.entities[0], name: deviceName(d.device) ?? shortName(hass, d.entities[0]), level: d.level, reasons: d.reasons }))
      : [];
    const all = [...own.map((x) => ({ x, who: '' })), ...devices.flatMap((d) => d.reasons.map((x) => ({ x, who: d.name })))];
    const loud = all.filter((a) => a.x.severity === 'crit' || a.x.severity === 'warn');
    // red before yellow; the window's own reasons before the devices'
    const first = loud.find((a) => a.x.severity === 'crit') ?? loud[0];
    return {
      own,
      devices,
      count: all.length,
      worst: worstSeverity(all.map((a) => a.x.severity)),
      top: first ? { severity: first.x.severity, text: `${first.who ? `${first.who}: ` : ''}${this._reasonText(first.x)}` } : undefined,
    };
  }

  /** device health of the entities shown here (footer, messages) */
  private _involved(): DeviceHealth[] {
    const r = this.req;
    return r && this.hass && r.entities.length && r.onDevice ? this._health(r.entities) : [];
  }

  private _select(f: Facet): void {
    this._tab = f;
    if (f === 'history') void this._loadHistory();
  }

  private _setRange(h: number): void {
    if (h === this._hours) return;
    this._hours = h;
    if (!this.req?.hours) this._range = h;
    this._hist = undefined;
    this._cursor = undefined;
    void this._loadHistory();
  }

  private _fmtTime(t: number, withDay: boolean): string {
    const time = timeText(t, this.hass!);
    return withDay ? `${dateText(t, this._lang(), undefined, { weekday: 'short', day: 'numeric', month: 'numeric' })} ${time}` : time;
  }

  /** "seit 08:02" today, otherwise with the day */
  private _since(iso: string | undefined): string {
    const t = iso ? Date.parse(iso) : NaN;
    if (Number.isNaN(t)) return '';
    const today = new Date().toDateString() === new Date(t).toDateString();
    return this._t('sheet.since', { time: this._fmtTime(t, !today) });
  }

  /** start of the chosen range – a fixed number of hours, or local midnight for "today" */
  private _t0(now: number): number {
    return rangeStart(this._hours, now);
  }

  private async _loadHistory(): Promise<void> {
    const hass = this.hass;
    const req = this.req;
    if (!hass || !req || this._hist || this._loading) return;
    const ids = [...new Set(req.series.flatMap((s) => (s.derive ? [s.derive.temp.entity, s.derive.rh.entity] : [s.entity])))];
    const hours = this._hours;
    const key = `${hours}|${ids.join(',')}`;
    const cached = HISTORY_CACHE.get(key);
    if (cached && Date.now() - cached.at < 60_000) {
      this._hist = cached.data;
      return;
    }
    this._loading = true;
    try {
      const end = new Date();
      const start = new Date(rangeStart(hours, end.getTime()));
      // busy measurements (traffic, power, temperatures …) only as plain lines: HA's 5-minute statistics instead
      // of every single state – a few hundred points instead of tens of thousands, loads fast on wall panels
      const statIds = [
        ...new Set(
          req.series
            // power lanes (PV inputs …) are measurements too; valve lanes (%) stay raw
            .filter((sp) => (sp.role === 'line' || sp.role === 'current' || (sp.role === 'tile' && sp.tileValue === 'energy') || (sp.role === 'lane' && !!sp.unit && sp.unit !== '%')) && !sp.attribute && !sp.derive && !sp.reach && !sp.temperature)
            .map((sp) => sp.entity)
            // counts without unit (clients …) change rarely and need whole numbers for their step area: plain history
            .filter((id) => !!hass.states[id]?.attributes.state_class && !!hass.states[id]?.attributes.unit_of_measurement)
            .filter((id) => !req.series.some((o) => o.entity === id && (o.role === 'uptime' || o.role === 'timeline' || (o.role === 'lane' && (!o.unit || o.unit === '%'))))),
        ),
      ];
      const rawIds = ids.filter((id) => !statIds.includes(id));
      const needAttrs = req.series.some((sp) => sp.attribute || sp.derive?.temp.attribute || sp.derive?.rh.attribute);
      const [raw, stats] = await Promise.all([
        rawIds.length
          ? // attributes over time (climate current temperature, valve openings) need the full response
            fetchHistory(hass, rawIds, start, end, { attributes: needAttrs })
          : Promise.resolve({} as RawHistory),
        statIds.length ? this._loadStats(statIds, start, end).catch(() => undefined) : Promise.resolve(undefined),
      ]);
      const data: RawHistory = { ...raw, ...(stats ?? {}) };
      // statistics missing (entity not recorded as statistic): fall back to its plain history
      const missing = statIds.filter((id) => !data[id]?.length);
      if (missing.length) {
        Object.assign(
          data,
          await fetchHistory(hass, missing, start, end),
        );
      }
      HISTORY_CACHE.set(key, { at: Date.now(), data });
      if (this.req === req && this._hours === hours) this._hist = data;
    } catch {
      if (this.req === req) this._hist = {};
    } finally {
      this._loading = false;
    }
  }

  /** 5-minute mean statistics as history entries (value per period start), plus the current state at the end */
  private async _loadStats(ids: string[], start: Date, end: Date): Promise<RawHistory> {
    const hass = this.hass!;
    const res = await hass.callWS<Record<string, Array<{ start: number | string; mean?: number | null }>>>({
      type: 'recorder/statistics_during_period',
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      statistic_ids: ids,
      period: '5minute',
      types: ['mean'],
    });
    const out: RawHistory = {};
    for (const id of ids) {
      const rows = res[id] ?? [];
      if (!rows.length) continue;
      const entries = rows
        .filter((r) => r.mean !== null && r.mean !== undefined)
        .map((r) => ({ s: String(r.mean), lu: (typeof r.start === 'number' ? r.start : Date.parse(r.start)) / 1000 }));
      const now = hass.states[id];
      if (now) entries.push({ s: now.state, lu: end.getTime() / 1000 });
      out[id] = entries;
    }
    return out;
  }

  /** did the current press start on the backdrop? */
  private _downOnBackdrop = false;

  private _onDialogDown(ev: PointerEvent): void {
    this._downOnBackdrop = ev.target === ev.currentTarget;
  }

  private _onDialogClick(ev: MouseEvent): void {
    // a press that starts and ends on the backdrop (outside the surface) closes. On touch screens the card opens the
    // sheet on pointerup and the browser's follow-up click lands on the fresh backdrop – that click had no pointerdown
    // here, so it is ignored (it used to close the sheet right away: "flickers, does not open")
    const close = ev.target === ev.currentTarget && this._downOnBackdrop;
    this._downOnBackdrop = false;
    if (close) this.close();
  }

  // ---------- values ----------

  private _read(ref: SourceRef): number | undefined {
    const s = this.hass?.states[ref.entity];
    if (!s || isUnavailable(s)) return undefined;
    return num(ref.attribute ? s.attributes[ref.attribute] : s.state);
  }

  /** unit of a temperature source: the sensor's own, a thermostat attribute the system's (#202) */
  private _tempUnitOf(ref: SourceRef): string {
    const u = this.hass?.states[ref.entity]?.attributes.unit_of_measurement;
    return !ref.attribute && typeof u === 'string' ? u : tempUnit(this.hass!);
  }

  /** a temperature in °C – humidity physics and limits are °C */
  private _readC(ref: SourceRef): number | undefined {
    const v = this._read(ref);
    return v === undefined ? undefined : toCelsius(v, this._tempUnitOf(ref));
  }

  /** a °C value as the user reads it: "12,3 °F" */
  private _showC(c: number, digits = 1): string {
    const u = tempUnit(this.hass!);
    return `${formatNumber(this.hass!, fromCelsius(c, u), digits)} ${u}`;
  }

  /** the main line's entity is unavailable right now: the chart head says so instead of "– / –" (#158) */
  protected _offline(spec: SeriesSpec | undefined): boolean {
    if (!spec || spec.derive) return false;
    const s = this.hass?.states[spec.entity];
    return !s || isUnavailable(s);
  }

  /** current value of a series from the live state (history card headers) */
  private _now(spec: SeriesSpec): number | undefined {
    if (spec.derive) {
      const t = this._readC(spec.derive.temp);
      const h = this._read(spec.derive.rh);
      return t !== undefined && h !== undefined ? absoluteHumidity(t, h) : undefined;
    }
    const v = this._read(spec);
    if (v !== undefined && spec.temperature && !isPlausibleTemp(v)) return undefined;
    return v !== undefined && spec.factor ? v * spec.factor : v;
  }

  private _unitOf(spec: SeriesSpec): string {
    if (spec.unit !== undefined) return spec.unit;
    if (spec.temperature) return '°';
    if (spec.role === 'lane') return '%';
    // the entity's own unit (W, kWh, ms, Mbit/s …); signal strength attributes are dBm
    if (spec.attribute) return /rssi/i.test(spec.attribute) ? 'dBm' : '';
    const u = this.hass?.states[spec.entity]?.attributes.unit_of_measurement;
    return typeof u === 'string' ? u : '';
  }

  /** unit for legends, in brackets: "[kW]", "[°C]" – so nobody compares apples with pears */
  private _unitTag(spec: SeriesSpec): string {
    const u = this._unitOf(spec);
    if (!u) return '';
    const shown = u === '°' ? (this.hass?.config?.unit_system?.temperature ?? '°C') : u;
    return ` [${shown}]`;
  }

  private _fmt(spec: SeriesSpec, v: number | undefined): string {
    if (v === undefined || Number.isNaN(v)) return '–';
    const hass = this.hass!;
    const unit = this._unitOf(spec);
    if (unit === '°') return `${formatNumber(hass, v, 1)}°`;
    if (unit === '%') return `${formatNumber(hass, v, 0)} %`;
    return `${formatNumber(hass, v, 1)}${unit ? ` ${unit}` : ''}`;
  }

  /** parsed history per series, memoised per load */
  private _data(): Series[] | undefined {
    const hist = this._hist;
    const req = this.req;
    if (!hist || !req) return undefined;
    if (this._dataCache?.hist === hist && this._dataCache.hours === this._hours) return this._dataCache.data;
    const t1 = Date.now();
    const t0 = this._t0(t1);
    const data = req.series.map((spec) => {
      let pts: Point[];
      if (spec.derive) {
        const u = this._tempUnitOf(spec.derive.temp);
        const tp = despike(parseSeries(hist[spec.derive.temp.entity], spec.derive.temp.attribute, isPlausibleTemp), 4).map((p) => ({ t: p.t, v: toCelsius(p.v, u) }));
        const rh = parseSeries(hist[spec.derive.rh.entity], spec.derive.rh.attribute);
        pts = combineSeries(tp, rh, absoluteHumidity);
      } else if (spec.reach) {
        pts = parseAvailability(hist[spec.entity]);
      } else {
        pts = parseSeries(hist[spec.entity], spec.attribute, spec.temperature ? isPlausibleTemp : undefined);
        if (spec.temperature) pts = despike(pts, 4);
        const f = spec.factor;
        if (f) pts = pts.map((p) => ({ t: p.t, v: p.v * f }));
      }
      // clamp the start to t0 so lines begin at the left edge
      pts = pts.filter((p) => p.t <= t1).map((p) => (p.t < t0 ? { t: t0, v: p.v } : p));
      // busy lines (traffic, power): min/max per pixel column – same picture, a fraction of the SVG work
      if (spec.role === 'line' || spec.role === 'current' || spec.role === 'target') pts = decimate(pts, t0, t1, W);
      return { spec, pts };
    });
    this._dataCache = { hist, hours: this._hours, data };
    return data;
  }

  // ---------- render ----------

  protected render(): TemplateResult | typeof nothing {
    const r = this.req;
    if (!r || !this.hass) return html`<dialog></dialog>`;
    const health = this._involved();
    const msgs = this._messages(health);
    const facets = this._facets(msgs);
    const close = html`<button class="icon-btn" aria-label=${this._t('sheet.close')} @click=${() => this.close()}><ha-icon icon="mdi:close"></ha-icon></button>`;
    return html`<dialog aria-label=${r.title} @close=${() => this._closed(true)} @pointerdown=${this._onDialogDown} @click=${this._onDialogClick}>
      <div class="surface ${r.content ? 'own' : ''}">${r.content
        ? html`${r.content}<div class="corner">${close}</div>`
        : html`<header>
          ${r.back
            ? html`<button class="icon-btn" aria-label=${this._t('sheet.back')} title=${this._t('sheet.back')} @click=${r.back}><ha-icon icon="mdi:chevron-left"></ha-icon></button>`
            : nothing}
          ${r.icon ? html`<span class="room"><ha-icon .icon=${r.icon}></ha-icon></span>` : nothing}
          <div class="titles">
            <div class="title">${r.title}</div>
            ${r.subtitle ? html`<div class="subtitle">${r.subtitle}</div>` : nothing}
          </div>
          ${r.status
            ? html`<span class="status ${r.status.tone}"><ha-icon .icon=${r.status.icon}></ha-icon>${r.status.text}</span>`
            : nothing}
          ${close}
        </header>
        ${msgs.top && this._tab !== 'messages' // the messages tab says it in full – the line would only repeat it
          ? html`<button class="why ${msgs.top.severity}" title=${msgs.top.text} @click=${() => this._select('messages')}>
              <ha-icon .icon=${SEVERITY_ICON[msgs.top.severity]}></ha-icon><span class="why-t">${msgs.top.text}</span>${msgs.count > 1
                ? html`<span class="why-n">+${msgs.count - 1}</span>`
                : nothing}<ha-icon class="why-go" icon="mdi:chevron-right"></ha-icon>
            </button>`
          : nothing}
        ${facets.length > 1
          ? html`<div class="tabs" role="tablist">
              ${facets.map(
                (f) => html`<button role="tab" aria-selected=${f === this._tab} class=${f === this._tab ? 'sel' : ''} @click=${() => this._select(f)}>
                  <ha-icon .icon=${FACET_ICONS[f]}></ha-icon><span>${this._t(`sheet.${f}`)}</span>${f === 'messages'
                    ? html`<span class="tdot ${msgs.worst}"></span>`
                    : nothing}
                </button>`,
              )}
            </div>`
          : nothing}
        <div class="body">
          ${r.list?.() ?? nothing}
          ${this._tab === 'control' ? this._renderControlTab(r, msgs) : nothing}
          ${this._tab === 'history'
            ? // no control tab (unheated cellar, plain sensors): the humidity / mould assessment sits above the history
              html`${!r.controls.length && r.climate && !this._climateInMessages(msgs) ? this._renderInsight(r.climate) : nothing}${this._renderHistory()}`
            : nothing}
          ${this._tab === 'messages' ? this._renderMessages(msgs) : nothing}
        </div>
        ${this._renderDeviceFooter(r, health)}`}
      </div>
    </dialog>`;
  }

  protected willUpdate(): void {
    // all windows closed: the next opening locks again
    if (this._unlocked && !this._windowOpen()) this._unlocked = false;
  }

  // ---------- control ----------

  private _call(domain: string, service: string, data: Record<string, unknown>): void {
    void this.hass!.callService(domain, service, data);
  }

  /**
   * The humidity / mould box with a warning goes to the messages tab, in place of its one-line reason – there it is
   * the explanation of that message; on "Steuerung" or above the history only while all is fine (test round 0.9.6).
   */
  private _climateInMessages(m: Messages): boolean {
    const c = this.req?.climate;
    return !!c && m.count > 0 && this._insightTone(c) !== 'ok';
  }

  private _renderControlTab(r: SheetRequest, msgs: Messages): TemplateResult {
    // the dial is for the room's heating; fridges, freezers and other setpoints get compact rows
    const main = r.dial ? r.controls.find((c) => c.kind === 'climate') : undefined;
    const hass = this.hass!;
    // `when`: a setting that only applies in one mode (load preset in manual mode)
    const rest = r.controls.filter((c) => c !== main && (!c.when || c.when.states.includes(hass.states[c.when.entity]?.state ?? '')));
    const cold = rest.filter((c) => c.kind === 'climate' && this._coldKind(c));
    // one note for the room, however many thermostats it has
    const lock = this._windowOpen() && r.controls.some((c) => this._isRoomSetpoint(c)) ? this._renderLock() : nothing;
    return html`
      ${main ? this._renderDial(main) : nothing}
      ${lock}
      ${main ? this._renderModes(main) : nothing}
      ${r.regulation && (r.regulation.tone === 'ok' || !r.reasons)
        ? html`<div class="insight ${r.regulation.tone}"><ha-icon icon=${r.regulation.tone === 'ok' ? 'mdi:thermometer-check' : 'mdi:thermometer-alert'}></ha-icon><div>${r.regulation.text}</div></div>`
        : nothing}
      ${r.climate && !this._climateInMessages(msgs) ? this._renderInsight(r.climate) : nothing}
      ${rest.length ? html`<div class="rows ${main ? '' : 'first'}">${rest.map((c) => this._renderRow(c))}</div>` : nothing}
      ${cold.length ? this._renderColdAdvice(cold) : nothing}
    `;
  }

  private _coldKind(c: ControlSpec): ColdKind | undefined {
    const s = this.hass?.states[c.entity];
    return s ? coldStorageKind(s.attributes, tempUnit(this.hass!)) : undefined;
  }

  /** fridge / freezer recommendation (BfR: max. 7 °C, better below 5 °C; freezer −18 °C) */
  private _renderColdAdvice(controls: ControlSpec[]): TemplateResult | typeof nothing {
    const hass = this.hass!;
    const items = controls.flatMap((c) => {
      const kind = this._coldKind(c)!;
      const a = hass.states[c.entity]?.attributes;
      const cur = num(a?.current_temperature);
      if (cur === undefined || !isPlausibleTemp(cur)) return [];
      // against its own setpoint (#186): set warmer on purpose is no fault, not holding it is
      const target = num(a?.temperature);
      return [coldReason(kind, cur, c.entity, c.label, target !== undefined && isPlausibleTemp(target) ? target : undefined, tempUnit(hass))];
    });
    if (!items.length) return nothing;
    // too warm: amber · colder than needed: only a note (costs power, spoils nothing)
    const tone = worstSeverity(items.map((r) => r.severity)) === 'warn' ? 'warn' : 'ok';
    const limits = coldLimits({ num: (n, d = 0) => formatNumber(hass, n, d), tempUnit: tempUnit(hass) });
    const why = this._t('cold.explain', limits);
    return html`<div class="insight ${tone}" title=${why}>
      <ha-icon .icon=${tone === 'ok' ? 'mdi:check-circle-outline' : 'mdi:alert-circle-outline'}></ha-icon>
      <div>
        ${items.map((r) => html`<div>${this._reasonText(r)}</div>`)}
        <div class="ins-sub">${this._t('cold.recommendation', limits)}</div>
      </div>
    </div>`;
  }

  private _target(entity: string, stateValue: number | undefined): number | undefined {
    const p = this._pending.get(entity);
    if (p && Date.now() - p.at < 6000 && p.v !== stateValue) return p.v;
    this._pending.delete(entity);
    return stateValue;
  }

  /** send the plus/minus target now (timer, or the sheet switches to another element) */
  private _flush(): void {
    clearTimeout(this._commit);
    const d = this._draft;
    this._draft = undefined;
    this._drag = undefined;
    if (d) this._setTarget(d.c, d.v);
  }

  /** closed or switched to another element: send what waits, then the lock is back */
  private _closed(byUser = false): void {
    this._flush();
    this._unlocked = false;
    // a card in a closed window would go on working – unless another request has taken its place meanwhile
    if (byUser && this.req?.content && !this.isOpen) this.req = undefined;
  }

  // ---------- setpoint lock (#236) ----------
  // With a window open some systems show a temporary setpoint (Homematic IP: 12 °C); a tap on plus/minus would make it
  // the permanent one, unnoticed for days. One rule for every system and season: window open → locked, with a way out.

  /** is a window of the room open? A contact that does not answer never locks (an empty battery must not block the heating) */
  private _windowOpen(): boolean {
    return (this.req?.windowIds ?? []).some((id) => this.hass?.states[id]?.state === 'on');
  }

  /** the room's setpoint: its thermostat – no fridge or freezer – or the channel's own setpoint number */
  private _isRoomSetpoint(c: ControlSpec): boolean {
    return c.setpoint === true || (c.kind === 'climate' && !this._coldKind(c));
  }

  private _locked(c: ControlSpec): boolean {
    return !this._unlocked && this._isRoomSetpoint(c) && this._windowOpen();
  }

  private _renderLock(): TemplateResult {
    return html`<div class="lock" role="status">
      <ha-icon icon=${this._unlocked ? 'mdi:lock-open-variant-outline' : 'mdi:window-open-variant'}></ha-icon>
      <span>${this._t(this._unlocked ? 'sheet.unlocked' : 'sheet.window_lock')}</span>
      ${this._unlocked ? nothing : html`<button aria-label=${this._t('sheet.unlock')} title=${this._t('sheet.unlock')} @click=${() => (this._unlocked = true)}><ha-icon icon="mdi:lock-outline"></ha-icon></button>`}
    </div>`;
  }

  private _setTarget(c: ControlSpec, v: number): void {
    // the last word is here: also a window opened within the second the taps are collected
    if (this._locked(c)) return;
    this._pending.set(c.entity, { v, at: Date.now() });
    if (c.kind === 'climate') this._call('climate', 'set_temperature', { entity_id: c.entity, temperature: v });
    else this._call(c.entity.split('.')[0], 'set_value', { entity_id: c.entity, value: v });
    this.requestUpdate();
  }

  private _limits(c: ControlSpec, s: HassEntity): { min: number; max: number; step: number; value?: number } {
    const a = s.attributes;
    const climate = c.kind === 'climate';
    const step = num(climate ? a.target_temp_step : a.step) ?? (climate ? 0.5 : 1);
    const min = num(climate ? a.min_temp : a.min) ?? (climate ? 7 : 0);
    const max = num(climate ? a.max_temp : a.max) ?? (climate ? 35 : 100);
    const value = this._target(c.entity, num(climate ? a.temperature : s.state));
    return { min, max, step, value };
  }

  /**
   * Target temperature: plus/minus and a display-only bar (green comfort range, soft amber outside, a line for
   * the target, a dot for the actual value). No drag – scrolling the sheet on a phone used to move the ring.
   * Taps are collected and sent 1 s after the last one, so three taps are one command to the heating.
   */
  private _renderDial(c: ControlSpec): TemplateResult {
    const hass = this.hass!;
    const s = hass.states[c.entity];
    if (!s) return html`<p class="muted">${c.entity}?</p>`;
    // controls lock only when HA cannot reach it – `unknown` (curtain after a stop) still obeys (#218)
    const off = isOffline(s);
    const { min, max, step, value } = this._limits(c, s);
    const shown = this._drag ?? value;
    const cur = num(s.attributes.current_temperature);
    const current = cur !== undefined && isPlausibleTemp(cur) ? cur : undefined;
    const dec = step < 1 ? 1 : 0;
    // the comfort range is configured in °C – on a °F scale it is drawn and named in °F (#202)
    const unit = tempUnit(hass);
    const comfortC = this.req?.comfortTemp ?? [20, 24];
    const comfort: [number, number] = [fromCelsius(comfortC[0], unit), fromCelsius(comfortC[1], unit)];
    const comfortText = this._t('sheet.comfort_temp', { lo: formatNumber(hass, comfort[0], 0), hi: `${formatNumber(hass, comfort[1], 0)} ${unit}` });
    const sc = setpointScale(min, max, comfort, [shown, current]);
    const cool = s.state === 'cool';
    const locked = this._locked(c);
    const nudge = (delta: number): void => {
      if (off || locked || shown === undefined) return;
      const v = stepTarget(shown, delta, min, max, step);
      this._drag = v;
      clearTimeout(this._commit);
      this._draft = v === value ? undefined : { c, v };
      this._commit = window.setTimeout(() => this._flush(), 1000);
    };
    const f0 = (v: number): string => `${formatNumber(hass, v, 0)}°`;
    const label = c.label ?? shortName(hass, c.entity);
    const inComfort = shown !== undefined && shown >= comfort[0] && shown <= comfort[1];
    return html`<section class="sp ${off ? 'off' : ''}">
      ${(this.req?.controls.filter((x) => x.kind === 'climate').length ?? 0) > 1 ? html`<div class="ctl-label">${label}</div>` : nothing}
      <div class="sp-head">
        <span class="d-label">${this._t('ui.target')}</span>
        <span class="sp-big ${this._drag !== undefined ? 'pending' : ''}" aria-live="polite">${shown === undefined ? '–' : `${formatNumber(hass, shown, dec)}°`}</span>
        ${current !== undefined ? html`<span class="d-sub">${this._t('sheet.current')} ${formatNumber(hass, current, 1)}°</span>` : nothing}
      </div>
      <div class="sp-row">
        <button class="round" ?disabled=${off || locked || shown === undefined || shown <= min} aria-label=${this._t('sheet.lower')} @click=${() => nudge(-1)}><ha-icon icon="mdi:minus"></ha-icon></button>
        <div class="sp-scale" role="img" aria-label=${`${this._t('ui.target')} ${shown ?? '–'}°, ${comfortText}`}>
          <div class="sp-bar" style=${`background:${sc.gradient('var(--okc)', 'var(--warnc)')}`}></div>
          ${current !== undefined ? html`<span class="sp-ist" style=${`left:${sc.pos(current)}%`} title=${`${this._t('sheet.current')} ${formatNumber(hass, current, 1)}°`}></span>` : nothing}
          ${shown !== undefined ? html`<span class="sp-mark ${cool ? 'cool' : ''}" style=${`left:${sc.pos(shown)}%`}></span>` : nothing}
          <div class="sp-lims">
            <span>${f0(sc.lo)}</span>
            <span class="sp-cl ${inComfort ? 'in' : ''}">${comfortText}</span>
            <span>${f0(sc.hi)}</span>
          </div>
        </div>
        <button class="round" ?disabled=${off || locked || shown === undefined || shown >= max} aria-label=${this._t('sheet.raise')} @click=${() => nudge(1)}><ha-icon icon="mdi:plus"></ha-icon></button>
      </div>
    </section>`;
  }

  private _insight(ctx: NonNullable<SheetRequest['climate']>): ClimateInsight | undefined {
    const t = this._readC(ctx.temp);
    const h = this._read(ctx.rh);
    if (t === undefined || h === undefined || !isPlausibleTemp(t)) return undefined;
    const outdoor = ctx.outdoor === false ? undefined : findOutdoor(this.hass!.states, ctx.outdoor);
    return climateInsight(t, h, outdoor, ctx.surfaceFactor);
  }

  /** the box's reasons and colour: mould risk and the humidity sentence (the card's humidity icon says the same) */
  private _climateReasons(ctx: NonNullable<SheetRequest['climate']>, ins: ClimateInsight): { mould: Reason; humidity?: Reason; tone: 'ok' | 'warn' | 'crit' } {
    // unheated rooms: at most amber – nothing is broken, there are just things that help
    const mould = mouldReason(ins.risk, ctx.unheated);
    const rh = this._read(ctx.rh);
    const humidity = rh !== undefined ? humidityReason(ctx.rh.entity, rh, ins.risk.level) : undefined;
    const w = worstSeverity([mould.severity, ...(humidity ? [humidity.severity] : [])]);
    return { mould, humidity, tone: w === 'crit' ? 'crit' : w === 'warn' ? 'warn' : 'ok' };
  }

  private _insightTone(ctx: NonNullable<SheetRequest['climate']>): 'ok' | 'warn' | 'crit' {
    const ins = this._insight(ctx);
    return ins ? this._climateReasons(ctx, ins).tone : 'ok';
  }

  /**
   * The airing tip in numbers (#205): the outside air at room temperature next to the room's humidity – relative
   * humidity only compares at one temperature – and the amount of water behind it. None when both round alike.
   */
  private _airingCompare(ins: ClimateInsight): string | undefined {
    const hass = this.hass!;
    const here = ins.outsideHere;
    if (here === undefined || ins.outdoor?.rh === undefined || Math.round(here) === Math.round(ins.rh)) return undefined;
    const key = condenses(here) ? 'condense' : here > ins.rh ? 'more' : 'less';
    const sentence = this._t(`climate.airing_${key}`, {
      temp: this._showC(ins.outdoor.temp),
      out_rh: formatNumber(hass, ins.outdoor.rh, 0),
      room: this._showC(ins.indoor),
      here: formatNumber(hass, here, 0),
      rh: formatNumber(hass, ins.rh, 0),
    });
    const water = ins.insideAh !== undefined && ins.outsideAh !== undefined
      ? ` ${this._t('climate.airing_water', { out: formatNumber(hass, ins.outsideAh, 1), in: formatNumber(hass, ins.insideAh, 1) })}`
      : '';
    return sentence + water;
  }

  private _renderInsight(ctx: NonNullable<SheetRequest['climate']>): TemplateResult | typeof nothing {
    const ins = this._insight(ctx);
    if (!ins) return nothing;
    const hass = this.hass!;
    const risky = ins.risk.level !== 'low';
    const { mould, humidity, tone } = this._climateReasons(ctx, ins);
    // the same words as the humidity icon on the card (#186)
    const head = humidity ? this._reasonText(humidity) : '';
    const parts: string[] = [];
    if (ins.risk.dewPoint !== undefined) parts.push(this._t('climate.dew_point', { value: this._showC(ins.risk.dewPoint) }));
    parts.push(this._reasonText(mould));
    if (ins.risk.surfaceRh !== undefined) parts.push(this._t('climate.at_walls', { value: formatNumber(hass, ins.risk.surfaceRh, 0) }));
    // outside not colder than the room (cellar, mild days): no cold walls to estimate – say so instead of leaving it out
    else if (ins.outdoor) parts.push(this._t('climate.walls_not_colder'));
    if (ctx.unheated) parts.push(this._t('climate.unheated'));
    const airing = ins.airing ? this._t(`climate.airing_${ctx.windowOpen ? (ins.airing === 'helps' ? 'open' : 'close') : ins.airing}`) : undefined;
    const compare = airing ? this._airingCompare(ins) : undefined;
    const why = ins.outdoor && ins.risk.surfaceRh !== undefined
      ? this._t('climate.explain_outdoor', { temp: this._showC(ins.outdoor.temp), source: shortName(hass, ins.outdoor.entity), factor: formatNumber(hass, ctx.surfaceFactor ?? 0.7, 2) })
      : this._t('climate.explain_room');
    return html`<div class="insight ${tone}" title=${why}>
      <ha-icon .icon=${tone === 'ok' ? 'mdi:water-check-outline' : 'mdi:water-alert-outline'}></ha-icon>
      <div>
        <div>${head}</div>
        <div class="ins-sub">${parts.join(' · ')}</div>
        ${airing ? html`<div class="ins-air"><ha-icon icon="mdi:window-open-variant"></ha-icon>${airing}</div>` : nothing}
        ${compare ? html`<div class="ins-sub ins-why">${compare}</div>` : nothing}
        ${ctx.airing ? html`<div class="ins-air"><ha-icon icon="mdi:weather-night"></ha-icon>${ctx.airing}</div>` : nothing}
        ${ctx.unheated && risky ? html`<div class="ins-air"><ha-icon icon="mdi:lightbulb-on-outline"></ha-icon>${this._t('climate.unheated_tips')}</div>` : nothing}
      </div>
    </div>`;
  }

  private _renderModes(c: ControlSpec): TemplateResult | typeof nothing {
    const hass = this.hass!;
    const s = hass.states[c.entity];
    if (!s) return nothing;
    const a = s.attributes;
    // controls lock only when HA cannot reach it – `unknown` (curtain after a stop) still obeys (#218)
    const off = isOffline(s);
    const modes = Array.isArray(a.hvac_modes) && a.hvac_modes.length > 1 ? (a.hvac_modes as string[]) : [];
    const presets = Array.isArray(a.preset_modes) && a.preset_modes.length > 1 ? (a.preset_modes as string[]) : [];
    if (!modes.length && !presets.length) return nothing;
    return html`<div class="modes">
      ${modes.length
        ? html`<div class="row-label">${this._t('sheet.mode')}</div>
            <div class="seg">
              ${modes.map(
                (m) => html`<button class="sb ${s.state === m ? 'sel' : ''}" aria-pressed=${s.state === m} ?disabled=${off}
                  @click=${() => this._call('climate', 'set_hvac_mode', { entity_id: c.entity, hvac_mode: m })}>
                  <ha-icon .icon=${HVAC_ICONS[m] ?? 'mdi:thermostat'}></ha-icon>${hass.formatEntityState ? hass.formatEntityState(s, m) : m}
                </button>`,
              )}
            </div>`
        : nothing}
      ${presets.length
        ? html`<div class="row-label">${this._t('sheet.preset')}</div>
            <div class="seg">
              ${presets.map(
                (p) => html`<button class="sb ${a.preset_mode === p ? 'sel' : ''}" aria-pressed=${a.preset_mode === p} ?disabled=${off}
                  @click=${() => this._call('climate', 'set_preset_mode', { entity_id: c.entity, preset_mode: p })}>
                  <ha-icon .icon=${presetIcon(p)}></ha-icon>${hass.formatEntityAttributeValue ? hass.formatEntityAttributeValue(s, 'preset_mode', p) : p}
                </button>`,
              )}
            </div>`
        : nothing}
    </div>`;
  }

  /** one compact row per further control: cover, switch, second setpoint, number */
  private _renderRow(c: ControlSpec): TemplateResult {
    const hass = this.hass!;
    const s = hass.states[c.entity];
    const label = c.label ?? shortName(hass, c.entity);
    const icon = entityIcon(hass, c.entity);
    if (!s) return html`<div class="crow"><span class="ci"><ha-icon .icon=${icon}></ha-icon></span><div class="cn">${label}<div class="cs">${c.entity}?</div></div></div>`;
    // controls lock only when HA cannot reach it – `unknown` (curtain after a stop) still obeys (#218)
    const off = isOffline(s);
    const head = (sub: string): TemplateResult => html`<span class="ci"><ha-icon .icon=${icon}></ha-icon></span>
      <div class="cn">${label}<div class="cs">${sub}</div></div>`;
    if (c.kind === 'cover') {
      const pos = num(s.attributes.current_position);
      const horizontal = ['curtain', 'awning', 'gate'].includes(String(s.attributes.device_class ?? ''));
      const sub = `${formatState(hass, s)}${pos !== undefined && pos > 0 && pos < 100 ? ` · ${formatNumber(hass, pos, 0)} %` : ''} · ${this._since(s.last_changed)}`;
      return html`<div class="crow">${head(sub)}
        <button class="ib" ?disabled=${off} aria-label=${this._t('sheet.open')} title=${this._t('sheet.open')}
          @click=${() => this._call('cover', 'open_cover', { entity_id: c.entity })}><ha-icon .icon=${horizontal ? 'mdi:arrow-split-vertical' : 'mdi:arrow-up'}></ha-icon></button>
        <button class="ib" ?disabled=${off} aria-label=${this._t('sheet.stop')} title=${this._t('sheet.stop')}
          @click=${() => this._call('cover', 'stop_cover', { entity_id: c.entity })}><ha-icon icon="mdi:stop"></ha-icon></button>
        <button class="ib" ?disabled=${off} aria-label=${this._t('sheet.close_cover')} title=${this._t('sheet.close_cover')}
          @click=${() => this._call('cover', 'close_cover', { entity_id: c.entity })}><ha-icon .icon=${horizontal ? 'mdi:arrow-collapse-horizontal' : 'mdi:arrow-down'}></ha-icon></button>
      </div>`;
    }
    if (c.kind === 'image') {
      // a picture to look at or scan (guest WLAN QR code): big, on white, live from HA
      const src = s.attributes.entity_picture;
      return html`<div class="img-ctl">
        ${off || typeof src !== 'string'
          ? html`<p class="muted">${this._t('sheet.image_unavailable')}</p>`
          : html`<img src=${src} alt=${label} />`}
        <div class="img-cap">${label}</div>
      </div>`;
    }
    if (c.kind === 'select') {
      // a few options (usage mode): one button each, translated like everywhere in HA
      const opts = Array.isArray(s.attributes.options) ? (s.attributes.options as unknown[]).map(String) : [];
      return html`<div class="crow sel-row">${head(`${formatState(hass, s)} · ${this._since(s.last_changed)}`)}
        <div class="seg">${opts.map(
          (o) => html`<button class="sb ${s.state === o ? 'sel' : ''}" aria-pressed=${s.state === o} ?disabled=${off}
            @click=${() => s.state !== o && this._call(c.entity.split('.')[0], 'select_option', { entity_id: c.entity, option: o })}>${hass.formatEntityState ? hass.formatEntityState(s, o) : o}</button>`,
        )}</div>
      </div>`;
    }
    if (c.kind === 'climate' || c.kind === 'number') {
      const { min, max, step, value } = this._limits(c, s);
      const dec = step < 1 ? 1 : 0;
      const unit = c.kind === 'climate' ? '°' : String(s.attributes.unit_of_measurement ?? '');
      const cur = c.kind === 'climate' ? num(s.attributes.current_temperature) : undefined;
      const no = off || value === undefined || this._locked(c);
      const sub = cur !== undefined && isPlausibleTemp(cur) ? `${this._t('sheet.current')} ${formatNumber(hass, cur, 1)}°` : `${formatNumber(hass, min, 0)} … ${formatNumber(hass, max, 0)}${unit}`;
      return html`<div class="crow">${head(sub)}
        <button class="ib" ?disabled=${no} aria-label=${this._t('sheet.lower')}
          @click=${() => value !== undefined && this._setTarget(c, stepTarget(value, -1, min, max, step))}><ha-icon icon="mdi:minus"></ha-icon></button>
        <span class="cval"><span class="cval-l">${c.kind === 'climate' ? this._t('ui.target') : ''}</span>${value === undefined ? '–' : `${formatNumber(hass, value, dec)}${unit === '°' ? '°' : ` ${unit}`}`}</span>
        <button class="ib" ?disabled=${no} aria-label=${this._t('sheet.raise')}
          @click=${() => value !== undefined && this._setTarget(c, stepTarget(value, 1, min, max, step))}><ha-icon icon="mdi:plus"></ha-icon></button>
      </div>`;
    }
    const on = s.state === 'on';
    return html`<div class="crow">${head(`${formatState(hass, s)} · ${this._since(s.last_changed)}`)}
      <button class="sw ${on ? 'on' : ''}" role="switch" aria-checked=${on} aria-label=${label} ?disabled=${off}
        @click=${() => this._call('homeassistant', 'toggle', { entity_id: c.entity })}><span></span></button>
    </div>`;
  }

  // ---------- history ----------

  /** network device tracked by the router: connected / disconnected instead of home / away */
  private _isLink(entity: string): boolean {
    const s = this.hass!.states[entity];
    return entity.startsWith('device_tracker.') && s?.attributes.source_type === 'router';
  }

  /** state text of a non-numeric entity at time t (timelines) */
  private _stateAt(entity: string, t: number | undefined): string {
    const hass = this.hass!;
    const s = hass.states[entity];
    if (this._isLink(entity)) {
      const raw = t === undefined ? s?.state : this._rawAt(entity, t);
      return raw === undefined ? '–' : this._t(raw === 'home' ? 'ui.connected' : 'ui.disconnected');
    }
    if (t === undefined) return s ? formatState(hass, s) : '–';
    let raw: string | undefined;
    for (const e of this._hist?.[entity] ?? []) {
      const et = (e.lu ?? e.lc ?? 0) * 1000;
      if (et > t) break;
      if (e.s !== undefined) raw = e.s;
    }
    if (raw === undefined) return '–';
    return s && hass.formatEntityState ? hass.formatEntityState(s, raw) : raw;
  }

  private _rawAt(entity: string, t: number): string | undefined {
    let raw: string | undefined;
    for (const e of this._hist?.[entity] ?? []) {
      if ((e.lu ?? e.lc ?? 0) * 1000 > t) break;
      if (e.s !== undefined) raw = e.s;
    }
    return raw;
  }

  /** small legend under a chart card: line style + label */
  /** a chart card's head: icon, title (full name as tooltip) and the value on the right */
  private _head(icon: string | undefined, label: string, title?: string, value?: unknown): TemplateResult {
    return html`<div class="ch">${icon ? html`<ha-icon .icon=${icon}></ha-icon>` : nothing}<span class="ct" title=${title ?? label}>${label}</span>${
      value === undefined ? nothing : html`<span class="cv">${value}</span>`
    }</div>`;
  }

  private _legend(items: Array<{ cls: string; label: string; title?: string; color?: string }>): TemplateResult | typeof nothing {
    if (!items.length) return nothing;
    return html`<div class="legend">${items.map(
      (i) => html`<span class="lg ${i.cls}" style=${i.color ? `--lg-color:${i.color}` : ''} title=${i.title ?? i.label}>${i.label}</span>`,
    )}</div>`;
  }

  private _renderHistory(): TemplateResult {
    const hass = this.hass!;
    const rangeLabel = (h: number): string => (h === TODAY ? this._t('sheet.today') : h < 48 ? `${h} h` : `${h / 24} ${this._t('sheet.days_short')}`);
    const multiDay = this._hours > 24;
    const cursor = this._cursor;
    const picker = html`<div class="range-row">
      <div class="seg-mini" role="group" aria-label=${this._t('sheet.range')}>
        ${RANGES.map(
          (h) => html`<button class=${h === this._hours ? 'sel' : ''} aria-pressed=${h === this._hours} @click=${() => this._setRange(h)}>${rangeLabel(h)}</button>`,
        )}
      </div>
      <span class="r-time">${cursor !== undefined ? this._fmtTime(cursor, multiDay) : this._t('sheet.reading_hint')}</span>
    </div>`;
    const data = this._data();
    const clients = this._clientsCard();
    if (!data) return html`${picker}<p class="muted">${this._t('sheet.loading')}</p>${clients}`;
    if (data.every((d) => !d.pts.length)) return html`${picker}<p class="muted">${this._t('sheet.no_data')}</p>${clients}`;
    const t1 = Date.now();
    const t0 = this._t0(t1);

    const isMain = (r: SeriesSpec['role']): boolean => r === 'current' || r === 'target' || r === 'line';
    const groups = [...new Set(data.filter((d) => isMain(d.spec.role)).map((d) => d.spec.group ?? 0))];
    const lanes = data.filter((d) => d.spec.role === 'lane');
    const timelines = data.filter((d) => d.spec.role === 'timeline');
    const tiles = data.filter((d) => d.spec.role === 'tile');
    const uptimes = data.filter((d) => d.spec.role === 'uptime');
    const hasRight = data.some((d) => d.spec.secondary && d.pts.length);
    // the same x-scale for every card – one reading line through all of them
    const base: Scale = { t0, t1, x0: 40, x1: W - (hasRight ? 30 : 6), vMin: 0, vMax: 1, y0: 0, y1: 0 };
    const H = groups.length > 1 ? 104 : 140;
    const cx = cursor !== undefined ? x(base, cursor) : undefined;
    const ticksT = timeTicks(t0, t1, tickHours((t1 - t0) / HOUR));

    const move = (ev: PointerEvent): void => {
      const el = ev.currentTarget as SVGSVGElement;
      const r = el.getBoundingClientRect();
      const px = ((ev.clientX - r.left) / r.width) * W;
      cancelAnimationFrame(this._raf);
      this._raf = requestAnimationFrame(() => {
        this._cursor = px < base.x0 - 4 || px > base.x1 + 4 ? undefined : tAt(base, Math.max(base.x0, Math.min(base.x1, px)));
      });
    };
    const leave = (ev: PointerEvent): void => {
      if (ev.pointerType === 'mouse') this._cursor = undefined;
    };
    const tickTxt = (v: number, dec: number, unit: string): string =>
      // the axis stays narrow: only ° and % at the ticks, every other unit stands in the legend
      `${formatNumber(hass, v, dec)}${unit === '°' ? '°' : unit === '%' ? ' %' : ''}`;
    const gridX = (h: number) => ticksT.map((t) => svg`<line x1=${x(base, t)} x2=${x(base, t)} y1="2" y2=${h - 2} class="grid faint"></line>`);
    const cursorLine = (h: number) => (cx !== undefined ? svg`<line x1=${cx} x2=${cx} y1="0" y2=${h} class="cursor"></line>` : nothing);
    const chart = (h: number, label: string, body: unknown) => html`<svg class="chart" viewBox="0 0 ${W} ${h}" role="img" aria-label=${label}
      @pointermove=${move} @pointerdown=${move} @pointerleave=${leave}>${body}</svg>`;

    // heating periods: at least one valve open → copper veil behind temperature
    const heat: Array<{ from: number; to: number }> = [];
    if (lanes.length && !lanes.some((l) => l.spec.part)) {
      const open = lanes.flatMap((l) => segments(l.pts, t1).filter((s) => s.v > 0));
      open.sort((a, b) => a.from - b.from);
      for (const s of open) {
        const last = heat[heat.length - 1];
        if (last && s.from <= last.to) last.to = Math.max(last.to, s.to);
        else heat.push({ from: s.from, to: s.to });
      }
    }

    const cards = groups.map((g) => {
      const inGroup = data.filter((d) => isMain(d.spec.role) && (d.spec.group ?? 0) === g);
      const left = inGroup.filter((d) => !d.spec.secondary);
      const right = inGroup.filter((d) => d.spec.secondary && d.pts.length);
      const lead = left.find((d) => d.spec.role !== 'target') ?? inGroup[0];
      const target = left.find((d) => d.spec.role === 'target');
      const comfort = left.some((d) => d.spec.comfort);
      const band = comfort
        ? { lo: COMFORT_RH[0], hi: COMFORT_RH[1], label: this._t('climate.comfort_band', { lo: COMFORT_RH[0], hi: COMFORT_RH[1] }) }
        : left.find((d) => d.spec.band)?.spec.band;
      const lim = left.find((d) => d.spec.limits)?.spec.limits;
      const hint = inGroup.find((d) => d.spec.hint)?.spec.hint;
      // a count (clients …): steps with a soft area, whole-number axis from 0
      const count = left.length === 1 && !right.length && left[0].spec.role === 'line' && isCountSeries(left[0].pts, this._unitOf(left[0].spec));
      const axis = (list: Series[]) => {
        const dom = domain(list.map((d) => d.pts));
        let { vMin, vMax } = dom;
        if (comfort && list === left) {
          // always show the lower comfort edge, the upper one when values come near
          vMin = Math.min(vMin, COMFORT_RH[0] - 2);
          vMax = Math.max(vMax, COMFORT_RH[0] + 2);
          if (vMax > COMFORT_RH[1] - 6) vMax = Math.max(vMax, COMFORT_RH[1] + 2);
        } else if (band && list === left) {
          // small bands (fridge 4–7 °C): always fully visible
          vMin = Math.min(vMin, band.lo - 1);
          vMax = Math.max(vMax, band.hi + 1);
        }
        if (count && list === left) {
          vMin = 0;
          vMax = Math.max(2, Math.ceil(vMax));
        }
        if (lim && list === left) {
          // a budget: always 0 … stop, so the headroom is visible at a glance
          vMin = Math.min(vMin, 0);
          vMax = Math.max(vMax, lim.stop + 5);
        }
        const ms: Scale = { ...base, vMin, vMax, y0: 8, y1: H - 6 };
        const ticks = count && list === left ? valueTicks(vMin, vMax).filter((v) => Number.isInteger(v)) : valueTicks(vMin, vMax);
        return { ms, ticks, dec: ticks.some((v) => !Number.isInteger(v)) ? 1 : 0, unit: list.length ? this._unitOf(list[0].spec) : '' };
      };
      const L = axis(left.length ? left : right);
      const R = right.length && left.length ? axis(right) : undefined;
      const ms = L.ms;
      const scaleOf = (d: Series): Scale => (R && d.spec.secondary ? R.ms : ms);
      const temp = !!lead?.spec.temperature;
      const vAt = (d: Series | undefined): number | undefined =>
        d ? (cursor !== undefined ? valueAt(d.pts, cursor) : this._now(d.spec)) : undefined;
      const sec = right[0];
      const leadV = lead ? vAt(lead) : undefined;
      const value = cursor === undefined && this._offline(lead?.spec)
        ? html`<span class="muted">${this._t('health.unavailable')}</span>`
        : html`${lead ? (count && leadV !== undefined && !Number.isNaN(leadV) ? formatNumber(hass, leadV, 0) : this._fmt(lead.spec, leadV)) : ''}${target
        ? html` <span class="muted">/ ${this._fmt(target.spec, vAt(target))}</span>`
        : nothing}${sec ? html` <span class="muted">· ${this._fmt(sec.spec, vAt(sec))}</span>` : nothing}`;
      const title = lead?.spec.title ?? lead?.spec.label ?? '';
      const yLo = band ? y(ms, Math.min(ms.vMax, band.hi)) : 0;
      const yHi = band ? y(ms, Math.max(ms.vMin, band.lo)) : 0;
      return html`<div class="card">
        ${this._head(lead?.spec.icon, title, lead?.spec.fullName, value)}
        ${chart(
          H,
          title,
          svg`
          ${temp ? heat.map((h) => svg`<rect x=${x(base, h.from)} y="2" width=${Math.max(2, x(base, h.to) - x(base, h.from))} height=${H - 4} rx="3" class="heatveil"></rect>`) : nothing}
          ${band && yHi > yLo
            ? svg`<rect x=${base.x0} y=${yLo} width=${base.x1 - base.x0} height=${yHi - yLo} class="comfort"></rect>
                ${yHi - yLo > 14 ? svg`<text x=${base.x1 - 4} y=${yLo + 11} class="axis comfort-l">${band.label}</text>` : nothing}`
            : nothing}
          ${lim
            ? svg`<rect x=${base.x0} y=${y(ms, lim.stop)} width=${base.x1 - base.x0} height=${Math.max(0, y(ms, lim.warn) - y(ms, lim.stop))} class="warnband"></rect>
                <line x1=${base.x0} x2=${base.x1} y1=${y(ms, lim.stop)} y2=${y(ms, lim.stop)} class="stopline"></line>`
            : nothing}
          ${gridX(H)}
          ${L.ticks.map(
            (v) => svg`<line x1=${base.x0} x2=${base.x1} y1=${y(ms, v)} y2=${y(ms, v)} class="grid"></line>
              <text x=${base.x0 - 5} y=${y(ms, v) + 3.5} class="axis tick">${tickTxt(v, L.dec, L.unit)}</text>`,
          )}
          ${R ? R.ticks.map((v) => svg`<text x=${base.x1 + 5} y=${y(R.ms, v) + 3.5} class="axis tick-r">${formatNumber(hass, v, R.dec)}</text>`) : nothing}
          ${inGroup.map((d) =>
            count
              ? svg`<path d=${stepAreaPath(ms, d.pts)} class="count-area"></path><path d=${stepPath(ms, d.pts)} class="current"><title>${d.spec.fullName ?? d.spec.label}</title></path>`
              : d.spec.role === 'target'
              ? svg`<path d=${stepPath(ms, d.pts)} class="target"><title>${d.spec.fullName ?? d.spec.label}</title></path>`
              : svg`<path d=${linePath(scaleOf(d), d.pts)} class=${d.spec.secondary ? 'derived' : 'current'} style=${d.spec.color ? `stroke:${d.spec.color}` : ''}><title>${d.spec.fullName ?? d.spec.label}</title></path>`,
          )}
          ${cursorLine(H)}
          ${cx !== undefined
            ? inGroup
                .filter((d) => d.spec.role !== 'target')
                .map((d) => {
                  const v = valueAt(d.pts, cursor!);
                  return v === undefined || Number.isNaN(v) ? nothing : svg`<circle cx=${cx} cy=${y(scaleOf(d), v)} r="3.5" class="dot-c"></circle>`;
                })
            : nothing}`,
        )}
        ${this._legend([
          ...inGroup.map((d) => ({
            cls: d.spec.role === 'target' ? 'lg-target' : d.spec.secondary ? 'lg-derived' : 'lg-current',
            color: d.spec.color,
            label:
              (d.spec.role === 'target'
                ? this._t('ui.target')
                : d.spec.role === 'current' && target
                  ? this._t('sheet.current')
                  : d.spec.comfort
                    ? this._t('sheet.rel_humidity')
                    : d.spec.label) + this._unitTag(d.spec),
            title: d.spec.fullName,
          })),
          ...(temp && heat.length ? [{ cls: 'lg-veil', label: this._t('sheet.legend_heating') }] : []),
          ...(band ? [{ cls: 'lg-comfort', label: band.label }] : []),
          ...(lim ? [{ cls: 'lg-warnband', label: lim.warnLabel }, { cls: 'lg-stop', label: lim.stopLabel }] : []),
        ])}
        ${hint ? html`<div class="c-hint">${hint}</div>` : nothing}
      </div>`;
    });




    const axisRow = html`<svg class="chart axis-row" viewBox="0 0 ${W} 16" aria-hidden="true">
      ${ticksT.map(
        (t) => svg`<text x=${x(base, t)} y="12" class="axis mid">${
          multiDay ? new Date(t).toLocaleDateString(this._lang(), { weekday: 'short' }) : this._fmtTime(t, false)
        }</text>`,
      )}
    </svg>`;


    const f: Frame = { t0, t1, base, cursor, chart, cursorLine, rangeLabel };
    return html`${picker}${this._tileRow(tiles, f)}${cards}${this._laneCard(lanes, f)}${this._timelineCards(timelines, f)}${this._reachSection(uptimes, f)}${axisRow}${clients}`;
  }

  /** bands: valve openings, or a value's parts (`lanes`) with one scale per unit */
  private _laneCard(lanes: Series[], f: Frame): TemplateResult | typeof nothing {
    const hass = this.hass!;
    const { t0, t1, base, cursor, chart, cursorLine } = f;
    const ROW = 16;
    // valves: opening 0 … 100 %; parts (PV inputs, battery, house …): one scale per unit – W against the largest W in view
    const parts = lanes.some((l) => l.spec.part);
    const lMax = new Map<string, number>();
    for (const l of lanes) {
      const u = this._unitOf(l.spec);
      const m = u === '%' ? 100 : Math.max(0, ...l.pts.filter((p) => p.t >= t0).map((p) => p.v).filter((v) => Number.isFinite(v)));
      lMax.set(u, Math.max(lMax.get(u) ?? 0, m));
    }
    const lUnits = [...lMax.keys()];
    const valve = !parts && lUnits.length === 1 && lUnits[0] === '%';
    // few lanes of one unit: values in the header; otherwise each row shows its own value
    const inHead = lUnits.length === 1 && lanes.length <= 4;
    const lDec = (u: string): number => (u !== '%' && (lMax.get(u) ?? 0) < 10 ? 1 : 0);
    const lVal = (l: Series): number | undefined => (cursor !== undefined ? valueAt(l.pts, cursor) : this._now(l.spec));
    const lText = (l: Series, unit: boolean): string => {
      const v = lVal(l);
      const u = this._unitOf(l.spec);
      return v === undefined || Number.isNaN(v) ? '–' : `${formatNumber(hass, v, lDec(u))}${unit ? ` ${u}` : ''}`;
    };
    // legend shade per unit: the bands' own colour if they share one, neutral grey for mixed colours, else the warm default
    const fillOf = (l: Series): string | undefined => l.spec.color ?? (parts && this._unitOf(l.spec) === '%' ? 'var(--cold)' : undefined);
    const lColor = (u: string): string | undefined => {
      const fills = new Set(lanes.filter((l) => this._unitOf(l.spec) === u).map(fillOf));
      return fills.size > 1 ? 'var(--secondary-text-color)' : [...fills][0];
    };
    const lTitle = lanes[0]?.spec.title ?? this._t(valve ? 'ui.actuators' : 'ui.parts');
    return lanes.length
      ? html`<div class="card">
          ${this._head(valve ? 'mdi:pipe-valve' : 'mdi:chart-timeline-variant', lTitle, undefined, inHead ? `${lanes.map((l) => lText(l, false)).join(' · ')} ${lUnits[0]}` : undefined)}
          ${chart(
            lanes.length * (ROW + 6) + 2,
            lTitle,
            svg`${lanes.map((l, i) => {
              const top = 2 + i * (ROW + 6);
              const lbl = l.spec.label.length > 6 ? `${l.spec.label.slice(0, 5)}…` : l.spec.label;
              const u = this._unitOf(l.spec);
              const max = lMax.get(u) ?? 0;
              // own colour, battery-like blue for a percentage part, else the warm band
              const fill = fillOf(l);
              return svg`<rect x=${base.x0} y=${top} width=${base.x1 - base.x0} height=${ROW} rx="5" class="row-bg"></rect>
                ${segments(l.pts, t1).map((sg) => {
                  const v = max > 0 ? Math.max(0, Math.min(1, sg.v / max)) : 0;
                  return v > 0
                    ? svg`<rect x=${x(base, sg.from)} y=${top} width=${Math.max(0.5, x(base, sg.to) - x(base, sg.from))} height=${ROW} class="heat" style=${fill ? `fill:${fill}` : ''} fill-opacity=${0.15 + v * 0.85}></rect>`
                    : nothing;
                })}
                <text x=${base.x0 - 5} y=${top + ROW - 4} class="axis tick">${lbl}<title>${l.spec.fullName ?? l.spec.label}</title></text>
                ${inHead ? nothing : svg`<text x=${(base.x0 + base.x1) / 2} y=${top + ROW - 4} class="lane-v">${lText(l, true)}</text>`}`;
            })}
            ${cursorLine(lanes.length * (ROW + 6) + 2)}`,
          )}
          ${this._legend(
            lUnits.map((u) => ({
              cls: 'lg-heat',
              label: valve ? `${this._t('sheet.legend_opening')} [%]` : `0 … ${formatNumber(hass, lMax.get(u) ?? 0, lDec(u))} ${u}`,
              color: lColor(u),
            })),
          )}
        </div>`
      : nothing;
  }

  /** timelines: on/off and mode entities, one stretch per state */
  private _timelineCards(timelines: Series[], f: Frame): TemplateResult[] {
    const hass = this.hass!;
    const { t0, t1, base, cursor, chart, cursorLine } = f;
    // timelines – one kind for all: each state a stretch in its colour; on/off entities (door, motion …) only draw
    // their "on" stretches, mode entities (operating state …) all of them, with the states in the legend
    const PALETTE = ['var(--primary-color, rgb(122, 162, 190))', 'var(--warm)', 'rgb(242, 194, 48)', 'rgb(150, 120, 200)', 'rgb(110, 180, 160)'];
    const SHADES = [0.6, 0.3, 0.85, 0.45];
    return timelines.map((d) => {
      const st = hass.states[d.spec.entity];
      const mode = Array.isArray(st?.attributes.options);
      const drawn = (v: string): boolean => !GAP_STATES.has(v) && (mode || !!d.spec.states?.[v] || ON.has(v));
      const runs: Array<{ from: number; to: number; s: string }> = [];
      for (const e of this._hist?.[d.spec.entity] ?? []) {
        if (e.s === undefined) continue;
        const t = Math.max(t0, (e.lu ?? e.lc ?? 0) * 1000);
        const last = runs[runs.length - 1];
        if (last) last.to = t;
        if (last && last.s === e.s) continue;
        runs.push({ from: t, to: t1, s: e.s });
      }
      const shown = [...new Set(runs.filter((r) => drawn(r.s)).map((r) => r.s))];
      const baseColor = (v: string): string => {
        const own = d.spec.states?.[v];
        return own?.color ? colorToCss(own.color) : PALETTE[shown.indexOf(v) % PALETTE.length];
      };
      // states sharing a colour (standby / resting both neutral) step through lighter shades, so they stay apart
      const look = (v: string): { color: string; name: string; alpha: number } => {
        const color = baseColor(v);
        const twins = shown.filter((o) => baseColor(o) === color);
        const alpha = SHADES[Math.max(0, twins.indexOf(v)) % SHADES.length];
        return { color, alpha, name: d.spec.states?.[v]?.name ?? (st && hass.formatEntityState ? hass.formatEntityState(st, v) : v) };
      };
      const raw = cursor !== undefined ? this._rawAt(d.spec.entity, cursor) : st?.state;
      const now = raw !== undefined && d.spec.states?.[raw]?.name ? d.spec.states[raw].name! : this._stateAt(d.spec.entity, cursor);
      return html`<div class="card">
        ${this._head(d.spec.icon, d.spec.label, d.spec.fullName, now)}
        ${chart(
          18,
          d.spec.label,
          svg`<rect x=${base.x0} y="3" width=${base.x1 - base.x0} height="12" rx="4" class="row-bg"></rect>
            ${runs
              .filter((r) => drawn(r.s) && r.to > r.from)
              .map((r) => svg`<rect x=${x(base, r.from)} y="3" width=${Math.max(2, x(base, r.to) - x(base, r.from))} height="12" rx="4" fill=${look(r.s).color} opacity=${look(r.s).alpha}><title>${look(r.s).name}</title></rect>`)}
            ${cursorLine(18)}`,
        )}
        ${this._legend(
          (shown.length ? shown : st && !mode ? [st.state] : []).slice(0, 8).map((v) => ({
            cls: 'lg-st',
            label: look(v).name,
            color: `color-mix(in srgb, ${look(v).color} ${Math.round(look(v).alpha * 100)}%, transparent)`,
          })),
        )}
      </div>`;
    });
  }

  /** running totals as tiles: value now and the increase in the range */
  private _tileRow(tiles: Series[], f: Frame): TemplateResult | typeof nothing {
    const hass = this.hass!;
    const { rangeLabel } = f;
    // "today" reads better as "since 0:00" under a number than as the button's "Today"
    const tileRange = this._hours === TODAY ? this._t('sheet.since_midnight') : rangeLabel(this._hours);
    // running totals: value now, and what came in during the range (only for counters that only grow)
    return tiles.length
      ? html`<div class="tiles">${tiles.map((d) => {
          const now = this._now(d.spec);
          const unit = this._unitOf(d.spec);
          const vals = d.pts.map((p) => p.v).filter((v) => Number.isFinite(v));
          if (now !== undefined) vals.push(now);
          // a counter: everything that came in during the range – sum of the steps up, so a reset (meter swap,
          // `total` sensors that restart) does not wipe it out
          const ups = vals.slice(1).map((v, i) => v - vals[i]);
          const counter = vals.length > 1 && ups.filter((u) => u < -1e-9).length <= Math.max(1, ups.length * 0.02);
          const inc = counter ? ups.reduce((a, u) => a + (u > 0 ? u : 0), 0) : undefined;
          // the entity's own display precision (HA entity settings) wins; else by size. An increase in the range
          // never needs more than 2 decimals (meters often report 3: 0.123 kWh)
          const own = hass.entities?.[d.spec.entity]?.display_precision;
          const u = unit ? ` ${unit}` : '';
          const fmt = (v: number | undefined, max?: number): string => (v === undefined ? '–' : formatNumber(hass, v, tileDecimals(v, own, max)));
          let big: unknown;
          let sub: unknown;
          if (d.spec.tileValue === 'energy') {
            // a power sensor: energy in the range, integrated from the (5-minute) values – W → kWh, kW → kWh
            const kwh = energyFromPower(d.pts, this._t0(Date.now()), Date.now()) / (/^kw$/i.test(unit ?? '') ? 1 : 1000);
            big = html`${formatNumber(hass, kwh, kwh < 10 ? 2 : 1)}<span class="tu"> kWh</span>`;
            sub = tileRange;
          } else if (d.spec.tileValue === 'range') {
            big = html`${fmt(inc, 2)}<span class="tu">${u}</span>`;
            sub = `${tileRange}${d.spec.tileTotal && now !== undefined ? ` · ${this._t('sheet.tile_total')} ${fmt(now)}${u}` : ''}`;
          } else {
            big = html`${fmt(now)}<span class="tu">${u}</span>`;
            sub = inc !== undefined && inc > 0 ? `+${fmt(inc, 2)}${u} · ${tileRange}` : undefined;
          }
          return html`<div class="tile" title=${d.spec.fullName ?? d.spec.label}>
            <div class="tl">${d.spec.icon ? html`<ha-icon .icon=${d.spec.icon}></ha-icon>` : nothing}${d.spec.label}</div>
            <div class="tv">${big}</div>
            ${sub === undefined ? nothing : html`<div class="td">${sub}</div>`}
          </div>`;
        })}</div>`
      : nothing;
  }

  /** reachability as its own part at the end of the history (C1b): the uptime bars with their figures (C2) */
  private _reachSection(uptimes: Series[], f: Frame): TemplateResult | typeof nothing {
    if (!uptimes.length) return nothing;
    return html`<div class="sec"><ha-icon icon="mdi:lan-connect"></ha-icon>${this._t('sheet.reach_section')}</div>${this._uptimeCards(uptimes, f)}`;
  }

  /** uptime plots (status-page style): one bar per slice */
  private _uptimeCards(uptimes: Series[], f: Frame): TemplateResult[] {
    const hass = this.hass!;
    const { t0, t1, base, chart } = f;
    // uptime plot (status-page style): one bar per slice – green held, yellow short outage, red mostly gone
    const BINS = 60;
    return uptimes.map((d) => {
      const { bins, ratio, outages, downMs, longestMs } = uptimeBins(d.pts, t0, t1, BINS, { pausedNow: d.spec.paused });
      const slot = (base.x1 - base.x0) / BINS;
      const bw = Math.max(1.5, slot * 0.62);
      const pct = (r: number): string => `${formatNumber(hass, r * 100, r >= 0.9995 ? 0 : 2)} %`;
      // the whole visible range, not the bar under the finger: availability · outages (total time)
      const span = (ms: number): string => {
        const mins = Math.round(ms / 60_000);
        return mins < 90 ? `${mins} min` : `${formatNumber(hass, mins / 60, 1)} h`;
      };
      const dur = span(downMs);
      const right =
        ratio === undefined
          ? '–'
          : html`${this._t('sheet.uptime_avail', { value: pct(ratio) })}${outages
              ? html` <span class="muted">· ${this._t(outages === 1 ? 'sheet.uptime_outage' : 'sheet.uptime_outages', { n: outages, dur })}${
                  outages > 1 ? ` · ${this._t('sheet.uptime_longest', { dur: span(longestMs) })}` : ''
                }</span>`
              : nothing}`;
      const levels = new Set(bins.map((b) => b.level));
      return html`<div class="card">
        ${this._head(d.spec.icon, d.spec.label, d.spec.fullName, right)}
        ${chart(
          30,
          d.spec.label,
          svg`${bins.map(
            (b, i) => svg`<rect x=${base.x0 + i * slot + (slot - bw) / 2} y="3" width=${bw} height="24" rx=${Math.min(3, bw / 2)} class="up-${b.level}"><title>${
              b.level === 'none' ? '–' : pct(b.up)
            }</title></rect>`,
          )}`,
        )}
        ${this._legend([
          { cls: 'lg-up', label: d.spec.upLabel ?? this._t(d.spec.reach ? 'sheet.reach_up' : 'sheet.uptime_up') },
          ...(levels.has('dip') ? [{ cls: 'lg-dip', label: this._t('sheet.uptime_dip') }] : []),
          ...(levels.has('down') ? [{ cls: 'lg-down', label: this._t('sheet.uptime_down') }] : []),
          ...(levels.has('paused') ? [{ cls: 'lg-paused', label: this._t('sheet.uptime_paused') }] : []),
        ])}
      </div>`;
    });
  }

  /** who is connected right now (live from HA): name and since when */
  private _clientsCard(): TemplateResult | typeof nothing {
    const c = this.req?.clients;
    if (!c || !this.hass) return nothing;
    const rows = connectedClients(this.hass.states, c.attribute, c.value);
    return html`<div class="card cl-card">
      ${this._head('mdi:account-multiple', this._t('sheet.clients', { n: rows.length }))}
      ${rows.length
        ? html`<ul class="cl">${rows.map((r) => html`<li title=${r.entity}><span class="cl-n">${r.name}</span><span class="cl-s">${r.since ? this._since(new Date(r.since).toISOString()) : ''}</span></li>`)}</ul>`
        : html`<p class="muted">${this._t('sheet.clients_none')}</p>`}
    </div>`;
  }

  // ---------- devices: one place is the card's back side (dog-ear); here only a quick way there ----------

  private _health(entities: string[]): DeviceHealth[] {
    const hass = this.hass!;
    // the card knows more (connection, learned limits, unstable, switched-off network): its verdict
    if (this.req?.health) return this.req.health(entities);
    if (this._batteries?.reg !== hass.entities) this._batteries = { reg: hass.entities, idx: healthIndex(hass.entities, hass.states) };
    return deviceHealth(entities, hass.states, hass.entities, hass.devices, this._batteries!.idx, {
      paused: pausedEntities(entities, hass.entities, hass.devices),
      staleHours: this.req?.staleHours,
      limitFor: limitLookup(),
    });
  }

  /** footer: the devices involved, as status dots – a tap flips the card to its back side with that device open */
  /** messages tab: the window's own reasons, then per device – a tap on a device flips the card to it (C1) */
  private _renderMessages(m: Messages): TemplateResult {
    const r = this.req!;
    const row = (x: Reason): TemplateResult =>
      html`<div class="mrow ${x.severity} ${isUpdate(x) ? 'upd' : ''}"><ha-icon .icon=${SEVERITY_ICON[x.severity] ?? 'mdi:information-outline'}></ha-icon><span>${this._reasonText(x)}</span></div>`;
    // the same sentence twice (several entities of one device) once
    const once = (list: Reason[]): Reason[] => {
      const seen = new Set<string>();
      return list.filter((x) => {
        const t = this._reasonText(x);
        return !seen.has(t) && !!seen.add(t);
      });
    };
    // a humidity / mould warning: the full box (dew point, walls, what helps) in place of its one-line message –
    // frost, comfort range and windows keep their own lines (#193), red ones above a yellow box
    const box = this._climateInMessages(m) ? this._renderInsight(r.climate!) : nothing;
    const own = once(box === nothing ? m.own : m.own.filter((x) => !/^climate\.(humidity|mould)_/.test(x.code)));
    const above = box === nothing || this._insightTone(r.climate!) === 'crit' ? [] : own.filter((x) => x.severity === 'crit');
    const rows = (list: Reason[]): TemplateResult | typeof nothing => (list.length ? html`<div class="mgroup">${list.map(row)}</div>` : nothing);
    return html`<div class="msgs">
      ${rows(above)}
      ${box !== nothing ? html`<div class="mbox">${box}</div>` : nothing}
      ${rows(own.filter((x) => !above.includes(x)))}
      ${m.devices.map(
        (d) => html`<div class="mgroup">
          <button class="mdev lvl-${d.level}" title=${this._deviceTip(r)} ?disabled=${d.key === r.page} @click=${() => {
            this.close();
            r.onDevice?.(d.key);
          }}><span class="dot"></span><span class="mdn">${d.name}</span>${d.key === r.page ? nothing : html`<ha-icon icon="mdi:chevron-right"></ha-icon>`}</button>
          ${once(d.reasons).map(row)}
        </div>`,
      )}
    </div>`;
  }

  private _renderDeviceFooter(r: SheetRequest, list: DeviceHealth[]): TemplateResult | typeof nothing {
    if (!r.entities.length || !r.onDevice) return nothing;
    const hass = this.hass!;
    if (!list.length) return nothing;
    return html`<div class="devfoot">
      <ha-icon icon="mdi:devices"></ha-icon>
      ${list.map((d) => {
        const key = d.device?.id ?? d.entities[0];
        const name = deviceName(d.device) ?? shortName(hass, d.entities[0]);
        const paused = d.entities.some((id) => isPaused(id, hass.entities, hass.devices));
        // the device at a glance (C1b): battery when known, the gateway when it is the cause
        const b = d.battery;
        const gw = d.reasons.find((x) => x.values?.gateway !== undefined)?.values?.gateway;
        const via = gw !== undefined ? this._t('sheet.via_gateway', { name: String(gw) }) : '';
        const tip = [paused ? this._t('health.paused_manual') : '', via, this._deviceTip(r)].filter(Boolean).join(' · ');
        return html`<button class="dv lvl-${d.level} ${paused ? 'paused' : d.quiet ? 'quiet' : ''}" title=${tip} ?disabled=${key === r.page}
          @click=${() => {
            this.close();
            r.onDevice!(key);
          }}><span class="dot"></span>${name}${b && (b.value !== undefined || b.low)
            ? html`<span class="dvb ${b.low ? 'low' : ''}"><ha-icon icon=${b.low ? 'mdi:battery-low' : 'mdi:battery-outline'}></ha-icon>${b.value !== undefined ? `${formatNumber(hass, b.value, 0)} %` : ''}</span>`
            : nothing}${via ? html`<span class="dvx">${via}</span>` : nothing}</button>`;
      })}
      ${r.page && hass.user?.is_admin
        ? html`<button class="dv" @click=${() => {
            this.close();
            openDevicePage(r.page!);
          }}>${this._t('sheet.device_page')} ↗</button>`
        : nothing}
    </div>`;
  }

  /** what a tap on a device does: its window (from the incident card) or the card's back side */
  private _deviceTip(r: SheetRequest): string {
    return this._t(r.ownWindows ? 'sheet.open_device' : 'sheet.show_device');
  }

  static styles = [incidentStyles, css`
    dialog {
      width: min(480px, 94vw);
      max-height: 92vh;
      padding: 0;
      border: none;
      background: transparent;
      color: var(--primary-text-color);
      font-family: var(--ha-font-family-body, inherit);
      overflow: visible;
      --warm: var(--arc-warm-color, rgb(214, 140, 96));
      --cold: var(--arc-cold-color, rgb(122, 162, 206));
      --okc: var(--success-color, rgb(118, 214, 152));
      --warnc: var(--warning-color, rgb(255, 219, 117));
      --critc: var(--error-color, rgb(234, 114, 135));
      --soft: var(--arc-chip-bg, rgba(255, 255, 255, 0.07));
      /* the card's colour names (rules, state looks) – the sheet lives outside the card */
      ${colorVars}
    }
    /* more room on tablets and desktops – the history gets wider, the phone keeps its full width */
    @media (min-width: 720px) { dialog { width: min(560px, 80vw); } }
    @media (min-width: 1100px) { dialog { width: 640px; } }
    dialog::backdrop { background: var(--mdc-dialog-scrim-color, rgba(0, 0, 0, 0.5)); }
    ha-icon { --mdc-icon-size: 18px; display: inline-flex; }
    .surface {
      max-height: 92vh;
      overflow: auto;
      box-sizing: border-box;
      padding: 18px 18px 20px;
      border-radius: var(--ha-dialog-border-radius, 28px);
      background: var(--ha-dialog-surface-background, var(--card-background-color, #1c1c1c));
      backdrop-filter: var(--ha-dialog-surface-backdrop-filter, none);
      -webkit-backdrop-filter: var(--ha-dialog-surface-backdrop-filter, none);
      border: var(--ha-card-border, none);
      box-shadow: var(--dialog-box-shadow, 0 24px 64px rgba(0, 0, 0, 0.48));
      overscroll-behavior: contain;
    }
    button { font: inherit; color: inherit; border: none; cursor: pointer; background: none; -webkit-tap-highlight-color: transparent; }
    button:disabled { opacity: 0.4; cursor: default; }
    header { display: flex; align-items: center; gap: 12px; }
    .room { width: 40px; height: 40px; border-radius: 13px; flex: none; display: flex; align-items: center; justify-content: center;
      background: color-mix(in srgb, var(--warm) 18%, transparent); color: var(--warm); --mdc-icon-size: 22px; }
    .titles { flex: 1; min-width: 0; }
    .title { font-size: 18px; font-weight: 500; }
    .subtitle { font-size: 12px; color: var(--secondary-text-color); }
    .status { display: inline-flex; align-items: center; gap: 5px; height: 28px; padding: 0 10px; border-radius: 14px; font-size: 12px; white-space: nowrap; --mdc-icon-size: 15px;
      background: var(--soft); color: var(--secondary-text-color); }
    .status.warm { background: color-mix(in srgb, var(--warm) 18%, transparent); color: var(--warm); }
    .status.cold { background: color-mix(in srgb, var(--cold) 18%, transparent); color: var(--cold); }
    .icon-btn { width: 36px; height: 36px; border-radius: 12px; background: var(--soft); display: flex; align-items: center; justify-content: center; flex: none; }
    .tabs { display: flex; gap: 4px; margin: 14px 0 16px; padding: 4px; border-radius: 16px; background: rgba(0, 0, 0, 0.22); }
    .tabs button { flex: 1; height: 38px; border-radius: 12px; color: var(--secondary-text-color); display: flex; align-items: center; justify-content: center; gap: 7px; font-size: 13px; }
    .tabs button.sel { background: color-mix(in srgb, var(--primary-color) 28%, transparent); color: var(--primary-text-color); }
    .muted { color: var(--secondary-text-color); }
    .row-label, .ctl-label { font-size: 12px; color: var(--secondary-text-color); margin: 16px 0 8px; }
    .ctl-label { margin-top: 0; }

    /* setpoint: plus/minus + display-only comfort bar */
    .sp { padding: 4px 0 2px; }
    .sp.off { opacity: 0.5; pointer-events: none; }
    .sp-head { display: flex; flex-direction: column; align-items: center; gap: 2px; }
    .d-label { font-size: 12px; color: var(--secondary-text-color); }
    .d-sub { font-size: 13px; color: var(--secondary-text-color); }
    .sp-big { font-size: 48px; line-height: 1.05; font-weight: 500; font-variant-numeric: tabular-nums; transition: opacity 0.2s; }
    .sp-big.pending { opacity: 0.7; }
    .sp-row { display: flex; align-items: center; gap: 12px; margin-top: 12px; }
    .sp-row .round { flex: none; }
    .sp-scale { position: relative; flex: 1; min-width: 0; padding-top: 6px; }
    .sp-bar { height: 10px; border-radius: 5px; opacity: 0.75; }
    .sp-mark { position: absolute; top: 0; width: 4px; height: 22px; margin-left: -2px; border-radius: 2px; background: var(--warm);
      box-shadow: 0 0 0 2px var(--ha-dialog-surface-background, #111); }
    .sp-mark.cool { background: var(--cold); }
    .sp-ist { position: absolute; top: 6px; width: 10px; height: 10px; margin-left: -5px; border-radius: 50%; box-sizing: border-box;
      background: var(--arc-actual-color, rgb(52, 56, 64)); border: 1.5px solid rgba(255, 255, 255, 0.55); }
    .sp-lims { display: flex; justify-content: space-between; gap: 6px; margin-top: 8px; font-size: 11px; color: var(--secondary-text-color); }
    .sp-cl { color: var(--okc); opacity: 0.8; text-align: center; }
    .sp-cl.in { opacity: 1; }
    /* #236: window open – setpoint locked */
    .lock { display: flex; align-items: center; gap: 10px; margin-top: 12px; padding: 8px 8px 8px 12px; min-height: 44px; box-sizing: border-box; border-radius: 14px;
      background: var(--soft); font-size: 13px; line-height: 1.35; }
    .lock > ha-icon { flex: none; color: var(--secondary-text-color); }
    .lock > span { flex: 1; min-width: 0; }
    .lock > button { flex: none; width: 44px; height: 44px; border-radius: 12px; display: flex; align-items: center; justify-content: center; background: color-mix(in srgb, var(--primary-color) 28%, transparent); }
    .round { width: 44px; height: 44px; border-radius: 22px; background: var(--soft); display: flex; align-items: center; justify-content: center; }


    /* insight */
    .insight { display: flex; gap: 10px; align-items: flex-start; margin-top: 12px; padding: 10px 12px; border-radius: 14px; font-size: 13px; line-height: 1.4;
      background: color-mix(in srgb, var(--okc) 10%, transparent); }
    .insight > ha-icon { color: var(--okc); margin-top: 1px; }
    .insight.warn { background: color-mix(in srgb, var(--warnc) 11%, transparent); }
    .insight.warn > ha-icon { color: var(--warnc); }
    .insight.crit { background: color-mix(in srgb, var(--critc) 12%, transparent); }
    .insight.crit > ha-icon { color: var(--critc); }
    /* C1: the one line on top – the most important yellow/red reason, a tap opens the messages */
    .why { display: flex; align-items: center; gap: 8px; width: 100%; margin-top: 12px; padding: 8px 10px 8px 12px; border: none; border-radius: 14px;
      font: inherit; font-size: 13px; text-align: left; color: var(--primary-text-color); cursor: pointer; }
    .why.warn { background: color-mix(in srgb, var(--warnc) 13%, transparent); }
    .why.warn > ha-icon:first-child { color: var(--warnc); }
    .why.crit { background: color-mix(in srgb, var(--critc) 14%, transparent); }
    .why.crit > ha-icon:first-child { color: var(--critc); }
    .why-t { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .why-n { flex: none; font-size: 12px; color: var(--secondary-text-color); }
    .why-go { flex: none; color: var(--secondary-text-color); }
    .tdot { width: 7px; height: 7px; border-radius: 50%; flex: none; background: var(--secondary-text-color); opacity: 0.6; }
    .tdot.warn { background: var(--warnc); opacity: 1; }
    .tdot.crit { background: var(--critc); opacity: 1; }
    .msgs { display: flex; flex-direction: column; gap: 10px; }
    .mbox .insight { margin-top: 0; }
    .mgroup { display: flex; flex-direction: column; gap: 4px; padding: 8px 10px; border-radius: 14px; background: var(--soft); }
    .mrow { display: flex; gap: 8px; align-items: flex-start; font-size: 13px; line-height: 1.4; }
    .mrow > ha-icon { flex: none; margin-top: 1px; color: var(--secondary-text-color); }
    .mrow.warn > ha-icon { color: var(--warnc); }
    .mrow.upd, .mrow.upd > ha-icon { color: color-mix(in srgb, var(--arc-info-color, var(--info-color, var(--primary-color))) 72%, var(--primary-text-color)); }
    .mrow.crit > ha-icon { color: var(--critc); }
    .mdev { display: flex; align-items: center; gap: 8px; padding: 2px 0 4px; border: none; background: none; font: inherit; font-size: 13px;
      font-weight: 500; color: var(--primary-text-color); cursor: pointer; text-align: left; }
    .mdev .mdn { flex: 1; }
    .lvl-warn { --lvl: var(--warnc); }
    .lvl-crit { --lvl: var(--critc); }
    .mdev .dot, .dv .dot { width: 7px; height: 7px; border-radius: 50%; flex: none; background: var(--lvl, var(--okc)); }
    .mdev > ha-icon { color: var(--secondary-text-color); }
    .ins-sub { font-size: 12px; color: var(--secondary-text-color); }
    .ins-air { display: flex; align-items: center; gap: 6px; margin-top: 4px; font-size: 12px; --mdc-icon-size: 15px; }
    .ins-why { margin: 2px 0 0 21px; }

    /* modes */
    .seg { display: flex; flex-wrap: wrap; gap: 6px; }
    .modes { text-align: center; }
    .modes .seg { justify-content: center; }
    .sb { height: 44px; padding: 0 14px; border-radius: 14px; background: var(--soft); display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--secondary-text-color); }
    .sb.sel { background: color-mix(in srgb, var(--warm) 22%, transparent); color: var(--primary-text-color); }
    .sb.sel ha-icon { color: var(--warm); }

    /* further controls */
    .rows { margin-top: 16px; }
    .crow { display: flex; align-items: center; gap: 10px; padding: 12px 0 0; border-top: 0.5px solid var(--divider-color, rgba(255, 255, 255, 0.12)); margin-top: 12px; }
    .rows .crow:first-child { margin-top: 0; }
    .ci { width: 44px; height: 44px; border-radius: 14px; background: var(--soft); display: flex; align-items: center; justify-content: center; flex: none; --mdc-icon-size: 20px; }
    .cn { flex: 1; min-width: 0; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cs { font-size: 12px; color: var(--secondary-text-color); overflow: hidden; text-overflow: ellipsis; }
    .ib { width: 44px; height: 44px; border-radius: 14px; background: var(--soft); display: flex; align-items: center; justify-content: center; flex: none; }
    .cval { min-width: 60px; text-align: center; font-size: 18px; font-weight: 500; font-variant-numeric: tabular-nums; display: flex; flex-direction: column; line-height: 1.15; }
    .cval-l { font-size: 11px; font-weight: 400; color: var(--secondary-text-color); }
    .rows.first .crow:first-child { border-top: none; padding-top: 0; }
    .sw { width: 52px; height: 30px; border-radius: 15px; background: var(--soft); position: relative; flex: none; }
    .sw span { position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 12px; background: var(--secondary-text-color); transition: transform 150ms ease; }
    .sw.on { background: color-mix(in srgb, var(--primary-color) 45%, transparent); }
    .sw.on span { transform: translateX(22px); background: var(--primary-text-color); }

    /* history */
    .range-row { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
    .seg-mini { display: flex; gap: 2px; padding: 3px; border-radius: 12px; background: rgba(0, 0, 0, 0.22); }
    .seg-mini button { height: 30px; padding: 0 12px; border-radius: 9px; font-size: 13px; color: var(--secondary-text-color); }
    .seg-mini button.sel { background: color-mix(in srgb, var(--primary-color) 28%, transparent); color: var(--primary-text-color); }
    .r-time { margin-left: auto; font-size: 12px; color: var(--secondary-text-color); text-align: right; }
    .card { border-radius: 18px; padding: 10px 12px 6px; background: rgba(255, 255, 255, 0.045); margin-bottom: 8px; }
    .ch { display: flex; align-items: center; gap: 7px; font-size: 13px; margin-bottom: 4px; --mdc-icon-size: 16px; }
    .ch > ha-icon { color: var(--secondary-text-color); }
    .ct { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cv { margin-left: auto; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .chart { width: 100%; height: auto; display: block; touch-action: pan-y; cursor: crosshair; }
    .axis-row { cursor: default; margin-top: -2px; }
    .axis { fill: var(--secondary-text-color); font-size: 10.5px; }
    .axis.mid { text-anchor: middle; }
    .axis.tick { text-anchor: end; }
    .axis.tick-r { text-anchor: start; }
    .comfort-l { text-anchor: end; fill: var(--okc); opacity: 0.85; font-size: 9.5px; }
    .grid { stroke: var(--divider-color, rgba(255, 255, 255, 0.15)); stroke-width: 0.5; }
    .grid.faint { stroke-dasharray: 2 3; opacity: 0.6; }
    .current { fill: none; stroke: var(--cold); stroke-width: 2; stroke-linejoin: round; }
    .count-area { fill: var(--cold); opacity: 0.14; stroke: none; }
    .derived { fill: none; stroke: var(--cold); stroke-width: 1.5; stroke-dasharray: 6 3; opacity: 0.75; }
    .target { fill: none; stroke: var(--secondary-text-color); stroke-width: 1.3; stroke-dasharray: 4 4; }
    .heatveil { fill: var(--warm); opacity: 0.13; }
    .comfort { fill: var(--okc); opacity: 0.08; }
    .heat { fill: var(--warm); }
    .row-bg { fill: rgba(255, 255, 255, 0.05); }
    .cursor { stroke: var(--primary-text-color); stroke-width: 1; opacity: 0.55; }
    .dot-c { fill: var(--cold); stroke: var(--ha-dialog-surface-background, #111); stroke-width: 1.5; }
    .legend { display: flex; flex-wrap: wrap; gap: 4px 14px; padding: 4px 0 2px 40px; font-size: 11.5px; color: var(--secondary-text-color); }
    .lg { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
    .lg::before { content: ''; display: inline-block; width: 16px; height: 0; border-top: 2px solid var(--cold); }
    .lg-current::before { border-top-color: var(--lg-color, var(--cold)); }
    .lg-target::before { border-top: 1.5px dashed var(--secondary-text-color); }
    .lg-derived::before { border-top: 1.5px dashed var(--cold); opacity: 0.8; }
    .lg-veil::before, .lg-comfort::before, .lg-heat::before { height: 10px; width: 14px; border: none; border-radius: 3px; }
    .lg-veil::before { background: color-mix(in srgb, var(--warm) 28%, transparent); }
    .lg-comfort::before { background: color-mix(in srgb, var(--okc) 22%, transparent); }
    .cl { list-style: none; margin: 4px 0 6px; padding: 0; max-height: 260px; overflow-y: auto; }
    .cl li { display: flex; justify-content: space-between; gap: 12px; padding: 5px 2px; border-top: 1px solid rgba(255, 255, 255, 0.06); font-size: 13px; }
    .cl li:first-child { border-top: none; }
    .cl-n { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cl-s { flex: none; color: var(--secondary-text-color); font-size: 12px; }
    .img-ctl { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 8px 0; }
    .img-ctl img { width: min(320px, 80vw); aspect-ratio: 1; object-fit: contain; background: #fff; border-radius: 16px; padding: 12px; box-sizing: border-box; }
    .img-cap { font-size: 13px; color: var(--secondary-text-color); }
    .warnband { fill: var(--warnc); opacity: 0.12; }
    .stopline { stroke: var(--critc); stroke-width: 1.5; stroke-dasharray: 4 3; }
    .lg-warnband::before { height: 10px; width: 14px; border: none; border-radius: 3px; background: color-mix(in srgb, var(--warnc) 30%, transparent); }
    .lg-stop::before { border-top: 2px dashed var(--critc); }
    .c-hint { margin-top: 6px; font-size: 12px; line-height: 1.4; color: var(--secondary-text-color); }
    .sec { display: flex; align-items: center; gap: 6px; margin: 14px 2px 6px; font-size: 12px; letter-spacing: 0.02em; color: var(--secondary-text-color); --mdc-icon-size: 15px; }
    .dvb { display: inline-flex; align-items: center; gap: 1px; font-size: 11px; color: var(--secondary-text-color); --mdc-icon-size: 13px; }
    .dvb.low { color: var(--warnc); }
    .dv.lvl-crit .dvb.low { color: var(--critc); }
    .dvx { font-size: 11px; color: var(--secondary-text-color); }
    .lg-heat::before { width: 22px; background: linear-gradient(90deg, color-mix(in srgb, var(--lg-color, var(--warm)) 15%, transparent), var(--lg-color, var(--warm))); }
    .lane-v { font-size: 10px; text-anchor: middle; fill: var(--primary-text-color); paint-order: stroke;
      stroke: var(--ha-dialog-surface-background, var(--card-background-color, #1c1c1c)); stroke-width: 3px; stroke-opacity: 0.6; stroke-linejoin: round; }
    .lg-st::before { height: 10px; width: 14px; border: none; border-radius: 3px; background: var(--lg-color); }
    .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px; margin-bottom: 10px; }
    .tile { padding: 10px 12px; border-radius: 12px; background: var(--soft); min-width: 0; }
    .tl { display: flex; align-items: center; gap: 4px; font-size: 12px; color: var(--secondary-text-color); --mdc-icon-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tv { font-size: 20px; font-weight: 400; margin-top: 2px; }
    .tu { font-size: 12px; color: var(--secondary-text-color); }
    .td { font-size: 11px; color: var(--secondary-text-color); }
    .seg { display: flex; flex-wrap: wrap; gap: 4px; justify-content: flex-end; }
    /* uptime bars and their legend share one colour per level */
    .up-up, .lg-up { --up: var(--okc); }
    .up-dip, .lg-dip { --up: var(--warnc); }
    .up-down, .lg-down { --up: var(--critc); }
    .up-paused, .lg-paused { --up: var(--secondary-text-color); }
    [class^='up-'] { fill: var(--up); }
    .up-none { fill: rgba(255, 255, 255, 0.08); }
    .up-paused, .lg-paused::before { opacity: 0.45; }
    .lg-up::before, .lg-dip::before, .lg-down::before, .lg-paused::before { height: 10px; width: 6px; border: none; border-radius: 2px; background: var(--up); }

    /* device footer → card back side */
    .devfoot { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; margin-top: 14px; padding-top: 10px;
      border-top: 0.5px solid var(--divider-color, rgba(255, 255, 255, 0.12)); --mdc-icon-size: 16px; }
    .devfoot > ha-icon { color: var(--secondary-text-color); margin-right: 2px; }
    .dv { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border-radius: 15px; background: var(--soft);
      font-size: 12px; color: var(--secondary-text-color); max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .dv.lvl-crit { color: var(--critc); }
    .dv.paused .dot, .dv.quiet .dot { background: var(--secondary-text-color); }
    .dv.paused::after { content: '⏸'; font-size: 10px; opacity: 0.7; }
    .dv:disabled, .mdev:disabled { opacity: 1; }
    /* neither a message nor tabs between them */
    header + .body { margin-top: 16px; }
    .own { position: relative; }
    .corner { position: absolute; top: 18px; right: 18px; }
    @media (prefers-reduced-motion: reduce) { .sw span { transition: none; } }
  `];
}

if (!customElements.get(SHEET_TAG)) customElements.define(SHEET_TAG, ArcDetailSheet);
