import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import type { HassEntity, HomeAssistant } from '../core/types.js';
import { isOutdoorValue } from './room-card-base.js';
import { formatAttribute, formatNumber, formatState, formatTemp, isOffline, isUnavailable, tempUnit } from '../core/format.js';
import { pollenLevel, pollenTop, stripAffixes } from '../core/pollen.js';
import { openDevicePage, openMoreInfo } from '../core/events.js';
import { PAUSE_BADGE, badgeMap } from '../core/badges.js';
import { batteryOf, worst, type DeviceHealth } from '../core/health.js';
import { deviceIp, deviceLine, deviceName, isConnection, isRouterTracker } from '../core/devices.js';
import { activity, aggregate, deviation, isActiveState, num, type Activity, type Deviation } from '../core/channel.js';
import { colorToCss, isDutyCycle } from '../core/color.js';
import { domainOf, primaryAction } from '../core/actions.js';
import { shortName } from '../core/names.js';
import { entityIcon } from '../core/icons.js';
import { climateInsight, comfortTempReason, condenses, findOutdoor, frostReason, humidityReason, mouldReason, type RiskLevel } from '../core/comfort.js';
import { HEAT_CRIT, HEAT_LIMIT, heatTips } from '../core/regulation.js';
import { officialWarnings, weatherReasons, type WeatherNow } from '../core/weather.js';
import { hourlyForecast } from '../core/forecast.js';
import { clock } from '../core/clock.js';
import { isRestless } from '../core/past-data.js';
import { ARC_COMFORT, ARC_MAX, RADIAL_COMFORT, RADIAL_NARROW, arcStage, radialSlots, radialSplit, ringSlots, xlStage } from '../core/radial.js';
import { airReason, airingMinutes, isCo2 } from '../core/air.js';
import { mediaInfo } from '../core/media.js';
import { SAFETY_ICONS, activeAlarms, occupied, safetyReason } from '../core/safety.js';
import { incidentLine, isUpdate, worstSeverity, type LineItems, type Reason, type Severity } from '../core/reason.js';
import { reasonContext } from '../core/reason-context.js';
import type { SheetRequest } from '../sheet/types.js';
import { diagnosticExport, type DiagnosticExport } from '../core/diagnose.js';
import { flakyLevel, linksPending, linkStats } from '../core/link-quality.js';
import { handOver } from '../core/clipboard.js';
import type {
  Actuators,
  ChannelsElement,
  ElementModel,
  HeaderItem,
  HeaderChannel,
  HeaderValue,
  Hint,
  MemberRef,
  RoomCardModel,
  ValueElement,
} from '../core/config/types.js';
import { WORKING_DOMAINS, WORKING_STATES, splitUnit, STATE_TEXT_DOMAINS, type Outage, type Status } from './room-card-util.js';
import { RoomCardSheet } from './room-card-sheet.js';
import { EDITOR_TAG } from '../editor/editor.js';
import { ensureHaForm } from '../editor/shared.js';
import { languageOf } from '../core/day.js';
export { ROOM_CARD_TAG } from './room-card-util.js';

/** header icon colour per severity – info and paused stay neutral (advice only) */
const TONE: Record<Severity, string | undefined> = { ok: 'tone-ok', info: undefined, paused: undefined, warn: 'tone-warn', crit: 'tone-crit' };
/** hint line colour per severity */
const RISK_CLASS: Record<Severity, string> = { ok: 'low', info: 'low', paused: 'low', warn: 'raised', crit: 'high' };

/** messages about the room, not about one device or value */
const ROOM_CODE = /^(regulation|climate|air|weather)\./;

/** icons of messages in a list – all others have the icon of their circle (#234) */
const INCIDENT_ICONS: ReadonlyArray<[string, string]> = [
  ...Object.entries(SAFETY_ICONS).map(([k, icon]): [string, string] => [`safety.${k}`, icon]),
  ['climate.mould', 'mdi:water-percent-alert'],
  ['climate.humidity', 'mdi:water-percent-alert'],
  ['climate.window', 'mdi:window-open-variant'],
  ['climate.frost', 'mdi:snowflake-alert'],
  ['climate.temp', 'mdi:thermometer-alert'],
  ['regulation.window', 'mdi:window-open-variant'],
  ['regulation.', 'mdi:thermometer-alert'],
  ['air.', 'mdi:molecule-co2'],
  ['weather.', 'mdi:weather-lightning-rainy'],
  ['device.battery', 'mdi:battery-alert-variant-outline'],
];

/** each reason once (the same rule can be reached from header and circle) */
function unique(list: Reason[]): Reason[] {
  const seen = new Set<string>();
  return list.filter((r) => {
    const k = JSON.stringify([r.code, r.entity, r.device, r.values]);
    return !seen.has(k) && !!seen.add(k);
  });
}

export class AnotherRoomCard extends RoomCardSheet {
  /** GUI editor: HA's form with the card's defaults (lists stay YAML for now) */
  static async getConfigElement(): Promise<HTMLElement> {
    await ensureHaForm();
    return document.createElement(EDITOR_TAG);
  }

  /** a new card starts with the first area – a suggestion, nothing more (explicit before automatic) */
  static getStubConfig(hass?: HomeAssistant): Record<string, unknown> {
    const area = Object.keys(hass?.areas ?? {})[0];
    return area ? { area } : { name: 'Raum' };
  }

  getCardSize(): number {
    return 2 + Math.ceil((this._model?.elements.length ?? 0) / 4);
  }

  getGridOptions(): Record<string, unknown> {
    // Full section width by default (like most room cards); users resize via the card's Layout tab / grid_options.
    return { columns: 12, min_columns: 4, rows: 'auto' };
  }

  protected render(): TemplateResult | typeof nothing {
    const m = this._model;
    const hass = this.hass;
    if (!m || !hass) return nothing;
    const area = m.area ? hass.areas?.[m.area] : undefined;
    const name = (m.name ?? area?.name ?? m.area ?? '').trim();
    const icon = m.icon ?? area?.icon ?? undefined;
    const health = this._health();
    this._badges = badgeMap(health, hass.states);
    // paused while still online: no health reason yet, but the pause should show too
    const pauseTitle = this._t('health.paused_manual');
    for (const id of this._paused()) {
      const b = this._badges.get(id);
      if (!b) this._badges.set(id, { ...PAUSE_BADGE, title: pauseTitle });
      else if (b.icon === PAUSE_BADGE.icon) this._badges.set(id, { ...b, title: pauseTitle });
    }
    const level = worst(health.map((d) => d.level));
    // safety events outrank everything: banner on top, the whole card in alarm
    this._alarms = activeAlarms(this._watched, hass.states);
    // someone in the room: a quiet person mark at the room icon (presence / motion sensors)
    const occ = m.occupancy === false ? undefined : occupied(m.occupancy, this._cardIds, hass.states);
    this._occupied = occ?.on ? occ.entity : undefined;
    const back = this._view === 'devices';
    const flipTip = this._t(back ? 'ui.show_values' : 'ui.show_devices');
    const ear = html`<button class="ear lvl-${level}" aria-pressed=${back} aria-label=${flipTip} title=${flipTip} @click=${() => void this._flip()}></button>`;
    // halo: no card corner to fold – the flip trigger sits above the room icon and glows in the alert colour
    const flipBtn = html`<button class="flip lvl-${level}" aria-pressed=${back} aria-label=${flipTip} title=${flipTip}
      @click=${(e: Event) => { e.stopPropagation(); void this._flip(); }}><ha-icon icon="mdi:swap-horizontal"></ha-icon></button>`;
    const watermark = icon ? html`<ha-icon class="watermark" .icon=${icon} aria-hidden="true"></ha-icon>` : nothing;
    const head = !m.showName && !back ? nothing : html`<div class="head">
      ${icon ? html`<ha-icon .icon=${icon}></ha-icon>` : nothing}
      <span class="name">${name}</span>${back ? nothing : this._occMark()}
      ${back ? html`<span class="head-sub">${this._t('ui.devices')}</span>` : nothing}
    </div>`;
    if (back) {
      return html`<ha-card class="surface-${this._surface} size-${this._model!.size} back" style=${`${this._scaleStyle()};${this._lockHeight ? `height:${this._lockHeight}px` : ''}`}>
        ${watermark}${head}${ear}
        <div class="devlist">${this._renderDeviceList(health)}${this._exportButton()}</div>
      </ha-card>`;
    }

    return this._renderRadial(m, name, icon, m.shape === 'halo' ? flipBtn : ear);
  }

  // ---------- radial layout (concept §6.2, design "Radial v2") ----------

  /**
   * Room icon (or image) in the middle, elements as circles on the upper half circle, most important on
   * top. Wide cards: values left, circle right; narrow cards: circle above, values below (container query).
   */
  private _renderRadial(m: RoomCardModel, name: string, icon: string | undefined, trigger: TemplateResult): TemplateResult {
    const hass = this.hass!;
    // problem: the value needs attention (sorts to the front); attention: a device warning on its badge (mini mode only)
    type Item = { tpl: TemplateResult; problem: boolean; attention: boolean; tone?: 'warn' | 'crit'; rank: number; priority: number };
    const items: Item[] = [];
    for (const h of m.header) {
      if (h.kind !== 'channel') continue;
      const r = this._readChannel(h.channel);
      const act = activity(hass.states, h.channel, r, h.tolerance);
      // the glow around the room icon stays neutral – reserved for later ideas (heating shows in the valve colours)
      if (!h.channel.actuators) continue;
      const owner = h.channel.name ?? shortName(hass, h.channel.climate ?? h.channel.current ?? '');
      const g = aggregate(hass.states, h.channel.actuators.members, 'max');
      const ids = h.channel.actuators.members.map((mm) => mm.entity);
      items.push({ tpl: this._renderActuators(h.channel.actuators, act, owner), problem: g.unavailableCount > 0, attention: this._attention(ids), rank: 1, priority: 5 });
    }
    for (const el of m.elements) {
      if (!this._visible(el)) continue;
      const st = this._status(el);
      items.push({ tpl: this._renderElement(el), problem: st.problem && !st.still, attention: st.problem || this._attention(this._badgeIds(el)), tone: st.tone, rank: 2, priority: el.priority });
    }
    // problems first, then valves, then by priority (stable)
    // arrange: sequence keeps the configured order (left to right), priority puts problems and important items on top
    const seq = m.arrange === 'sequence';
    const all = seq
      ? items
      : items
          .map((it, i) => ({ it, i }))
          .sort((a, b) => Number(b.it.problem) - Number(a.it.problem) || a.it.rank - b.it.rank || b.it.priority - a.it.priority || a.i - b.i)
          .map((x) => x.it);
    // mini mode: only what needs attention – a quiet card really means "all fine". Device warnings count here,
    // but they do not move circles in full mode (moving circles is unrest, the badge already shows it)
    const overview = !!this._overview;
    const sorted = overview ? all.filter((it) => it.problem || it.attention) : all;
    const hidden = all.length - sorted.length;
    const n = sorted.length;
    // XL: the card takes the room it needs – every element on the arc (or on a full ring), no "+n"
    const xl = m.size === 'xl';
    const arc = m.arc;
    const halo = m.shape === 'halo';
    const wide = xl ? { shown: n, more: 0 } : radialSplit(n, ARC_MAX[arc]);
    // the stage keeps the size of the details: the room icon never moves when switching
    const full = xl ? { shown: all.length, more: 0 } : radialSplit(all.length, ARC_MAX[arc]);
    const stage = xl ? xlStage(all.length, arc) : arcStage(arc, full.shown + (full.more ? 1 : 0));
    const narrow = xl ? { shown: n, more: 0 } : radialSplit(n, RADIAL_NARROW + 1);
    const slotsW = stage.ring ? ringSlots(n, stage) : radialSlots(wide.shown + (wide.more ? 1 : 0), arc, stage, seq);
    const slotsN = xl ? slotsW : radialSlots(narrow.shown + (narrow.more ? 1 : 0), 180, stage, seq);
    const dense = !stage.ring && wide.shown + (wide.more ? 1 : 0) > ARC_COMFORT[arc];
    // in between (a phone, #235): more than five circles would cover labels and the name – the upper half, the rest as "+n"
    const mid = xl ? wide : radialSplit(n, RADIAL_COMFORT);
    const few = mid.more > 0;
    const slotsM = few ? radialSlots(mid.shown + 1, arc, stage, seq) : slotsW;
    // 360° (and a 270° ring): the header values move into the core; otherwise they sit below the circles
    const inner: 'core' | undefined = arc === 360 || (arc === 270 && stage.ring) ? 'core' : undefined;
    const stageStyle = `--below:${(1 - stage.cy / stage.h).toFixed(3)};--stage-px:${stage.w + 20}px;--stage-ratio:${stage.w} / ${stage.h};--core-top:${((stage.cy / stage.h) * 100).toFixed(2)}%;--core-w:${((150 / stage.w) * 100).toFixed(2)}%`;
    const pos = (w: { x: number; y: number } | undefined, nn: { x: number; y: number } | undefined): string =>
      `--x:${(w ?? nn ?? { x: 50 }).x.toFixed(2)}%;--y:${(w ?? nn ?? { y: 50 }).y.toFixed(2)}%;--xs:${(nn ?? w ?? { x: 50 }).x.toFixed(2)}%;--ys:${(nn ?? w ?? { y: 50 }).y.toFixed(2)}%`;
    // a yellow or red circle behind "+n" shows in its colour – a warning never disappears on a small card (#240)
    const more = (count: number, slot: { x: number; y: number }, cls: string) => {
      const tones = sorted.slice(n - count).map((it) => it.tone);
      const tone = tones.includes('crit') ? 'crit' : tones.includes('warn') ? 'warn' : '';
      return html`<div class="orb ${cls}" style=${pos(slot, slot)}>
        <button class="chip more" aria-expanded=${this._more} aria-label=${this._t('ui.more', { n: count })} @click=${() => (this._more = !this._more)}>
          <span class="more-c ${tone}">${this._more ? '−' : `+${count}`}</span>
        </button>
      </div>`;
    };
    const orbs = sorted.map((it, i) => {
      const onW = i < wide.shown;
      const onN = i < narrow.shown;
      if (!onW && !onN) return nothing;
      const m = few ? slotsM[i] : undefined;
      const at = `${pos(onW ? slotsW[i] : undefined, onN ? slotsN[i] : undefined)}${m && i < mid.shown ? `;--xm:${m.x.toFixed(2)}%;--ym:${m.y.toFixed(2)}%` : ''}`;
      return html`<div class="orb ${onW ? '' : 'w-hide'} ${i < mid.shown ? '' : 'm-hide'} ${onN ? '' : 'n-hide'}" style=${at}>${it.tpl}</div>`;
    });
    // overflow list: in wide view the items beyond the arc, in narrow view beyond the narrow arc
    const overflow = this._more
      ? sorted.map((it, i) => (i < narrow.shown ? nothing : html`<span class="ov ${i < wide.shown ? 'n-only' : ''} ${i >= mid.shown && i < wide.shown ? 'm-only' : ''}">${it.tpl}</span>`))
      : [];
    const vals =
      m.header.length || m.battery.length
        ? html`<div class="vals">${this._shownHeader().map((h, i) => this._renderHeader(h, i === 0))}${this._renderBattery()}</div>`
        : nothing;
    const cardStyle = `${this._scaleStyle()};--stage-px:${stage.w + 20}px`;
    const cls = `glow-${m.glow} size-${m.size} radial-card arc-${stage.ring ? 'ring' : arc} shape-${m.shape} ${inner ? `inner-${inner}` : ''} ${this._alarms.length ? 'alarm' : ''}`;
    const body = html`${this._alarmBanner()}${halo ? nothing : trigger}
      <div class="radial ${inner ? 'inner' : ''}" style=${stageStyle}>
        ${inner ? nothing : html`<div class="r-vals">${vals}${this._insightLine()}</div>`}
        <div class="stage ${dense ? 'dense' : ''} ${m.image ? `has-img img-${m.imageFit}` : ''}">
          <div class="core tappable" role="button" tabindex="0"
            aria-pressed=${overview} title=${this._t(overview ? 'ui.view_details' : 'ui.view_overview', { n: hidden })}
            @click=${(e: Event) => this._toggleView(e)}
            @keydown=${(e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), this._toggleView(e))}>
            ${halo ? trigger : nothing}${this._occMark()}
            ${overview && hidden ? html`<span class="core-more" aria-hidden="true">+${hidden}</span>` : nothing}
            ${m.image
              ? m.imageStyle === 'icon'
                ? html`<span class="core-img core-mask fit-${m.imageFit}" style=${`--pic:url("${m.image}")`}></span>`
                : html`<img class="core-img fit-${m.imageFit} style-${m.imageStyle}" src=${m.image} alt="" />`
              : icon
                ? html`<ha-icon class="core-icon" .icon=${icon}></ha-icon>`
                : nothing}
            ${inner === 'core' ? html`<div class="core-vals">${vals}</div>` : nothing}
          </div>
          ${m.showName ? html`<div class="r-name">${name}</div>` : nothing}
          ${orbs}
          ${wide.more ? more(wide.more, slotsW[wide.shown], 'w-only') : nothing}
          ${few ? more(mid.more, slotsM[mid.shown], 'm-only') : nothing}
          ${narrow.more ? more(narrow.more, slotsN[narrow.shown], 'n-only') : nothing}
        </div>
      </div>
      ${this._more && overflow.length ? html`<div class="elements r-more">${overflow}</div>` : nothing}
      ${this._renderIssues(m)}`;
    if (!halo) return html`<ha-card class="surface-${this._surface} ${cls}" style=${cardStyle}>${body}</ha-card>`;
    // halo: the theme's card is only the (masked) background; content lies above it, unmasked
    const hs = this._model!.halo;
    return html`<div class="face halo-wrap halo-${hs}" style=${cardStyle}>
      ${hs === 'none' ? nothing : html`<ha-card class="surface-${this._surface} halo-bg" aria-hidden="true"></ha-card>`}
      <div class="halo-body ${cls}">${body}</div>
    </div>`;
  }

  private _scaleStyle(): string {
    const sc = this._model?.scale;
    // set --s itself: it is resolved on :host from --arc-scale, so overriding --arc-scale here would not reach it
    return sc && sc !== 1 ? `--s:${sc}` : '';
  }

  /**
   * The line under the header values (#193): why a header value is yellow or red, in short – then advice (airing, pollen).
   * Quiet when all is fine. At most two statements, the rest as "+n"; a tap opens the messages. Devices say nothing here.
   */
  protected _insightLine(): TemplateResult | typeof nothing {
    const m = this._model!;
    if (!m.hints.length) return nothing;
    const { messages, tips, updates } = this._lineItems();
    const pollen = m.hints.includes('pollen') && this._season() === 'summer' ? this._pollen() : nothing;
    // each statement in its own colour: the line has the most severe one, advice stays grey, an update is blue (#235)
    const texts = [
      ...messages.map((r) => ({ text: this._reasonLine(r), cls: r.severity })),
      ...tips.map((text) => ({ text, cls: updates?.includes(text) ? 'upd' : 'tip' })),
    ];
    const total = texts.length + (pollen === nothing ? 0 : 1);
    if (!total) return nothing;
    const shown = texts.slice(0, 2);
    const withPollen = pollen !== nothing && shown.length < 2;
    const more = total - shown.length - (withPollen ? 1 : 0);
    const level = RISK_CLASS[worstSeverity(messages.map((r) => r.severity))];
    const open = (e: Event): void => {
      e.stopPropagation();
      this._onLineTap(messages);
    };
    // one row: statements, pollen and "+n" with the same dot between them
    return html`<div class="r-insight risk-${level} ${withPollen ? 'with-pollen' : ''}" role="button" tabindex="0" @click=${open}
      >${shown.map((t, i) => html`${i ? html`<span class="sep">·</span>` : nothing}<span class="st ${t.cls}">${t.text}</span>`)}${
        withPollen ? html`${shown.length ? html`<span class="sep">·</span>` : nothing}${pollen}` : nothing
      }${more > 0 ? html`<span class="more">+${more}</span>` : nothing}${
        // small cards say only the most important yellow or red, the other ones as "+n" (drawn by CSS from data-n)
        messages.length > 1 ? html`<span class="more s-more" aria-hidden="true" data-n=${`+${messages.length - 1}`}></span>` : nothing
      }</div>`;
  }

  /** a tap on the line: the detail window – on "Messages" when the line has yellow or red */
  protected _onLineTap(messages: Reason[]): void {
    this._openSheet(this._headerSheet(messages.length ? 'messages' : 'control'));
  }

  /** room rules (frost, comfort range, mould, windows at frost) – a device card explains its values, no room (#193) */
  protected _roomRules(): boolean {
    return true;
  }

  /** which hint switches a reason belongs to (`hints:`) */
  private _hintOf(code: string): Hint {
    if (code.startsWith('climate.mould_')) return 'mould';
    if (code.startsWith('air.')) return 'air';
    if (code.startsWith('weather.')) return 'weather';
    return 'comfort';
  }

  /** the line's content: yellow and red reasons of the room (most severe first), then advice */
  protected _lineItems(): LineItems {
    const m = this._model!;
    const all = this._roomReasons();
    const raised = all.filter((r) => (r.severity === 'warn' || r.severity === 'crit') && m.hints.includes(this._hintOf(r.code)));
    // the mould risk says it already: no second "too humid"
    const mouldy = raised.some((r) => r.code.startsWith('climate.mould_'));
    const messages = raised.filter((r) => !(mouldy && r.code === 'climate.humidity_humid'));
    messages.sort((a, b) => (b.severity === 'crit' ? 1 : 0) - (a.severity === 'crit' ? 1 : 0));
    const tips: string[] = [];
    const outdoor = m.outdoor === false ? undefined : findOutdoor(this.hass!.states, m.outdoor);
    const ins = this._roomClimate();
    // CO₂: advice from 1000 ppm (bundled with humid air into one); sustained bad air is a message already
    const air = m.hints.includes('air') ? this._air() : undefined;
    const airR = air ? airReason(air.entity, air.ppm, air.sustained) : undefined;
    const humid = ins?.comfort === 'humid';
    // the outside air in the room's terms: "would be 95 % in here" next to the room's 86 % (#205)
    const airingTip = (key: string): string => {
      const here = ins!.outsideHere!;
      return condenses(here) ? this._t(`${key}_condense`) : this._t(key, { rh: formatNumber(this.hass!, here, 0) });
    };
    if (this._openWindow()) {
      // a window is open: airing tips are moot – unless the air outside brings in more water (#199)
      if (m.hints.includes('mould') && ins?.airing === 'worse') tips.push(airingTip('line.airing_close'));
    } else if (airR && (airR.code === 'air.stale' || airR.code === 'air.bad_short')) {
      const min = airingMinutes(outdoor?.temp);
      tips.push(this._t(humid ? 'air.advice_humid' : airR.code === 'air.bad_short' ? 'air.advice_bad' : 'air.advice_stale') + (min ? this._t('air.minutes', { min }) : ''));
    } else if (m.hints.includes('mould') && (ins?.airing === 'helps' || ins?.airing === 'worse')) {
      // humid room: does airing help, or does it bring in more water (the summer cellar)?
      tips.push(ins.airing === 'helps' ? this._t('line.airing_helps', { rh: formatNumber(this.hass!, ins.outsideHere!, 0) }) : airingTip('line.airing_worse'));
    }
    // outdoor tips: frost tonight, rain soon (#194)
    for (const r of all) if (r.severity === 'info' && r.code.startsWith('weather.') && m.hints.includes('weather')) tips.push(this._reasonLine(r));
    // summer airing for cooling – the heat message brings its own airing tip
    const advice = messages.some((r) => r.code === 'regulation.heat') || this._openWindow() ? undefined : this._airing();
    if (advice) tips.push(advice.text);
    return { messages, tips };
  }

  /** humidity and mould at the room temperature – undefined without both values or outdoors */
  private _roomClimate(): ReturnType<typeof climateInsight> | undefined {
    const hass = this.hass!;
    const m = this._model!;
    if (this._roomKind() === 'outdoor' || !this._roomRules()) return undefined;
    const t = this._roomTemp();
    const rh = m.header.find((h): h is HeaderValue => h.kind === 'value' && !isOutdoorValue(h) && this._isHumidity(h.entity, h.attribute, this._unitInfo(h.entity, h.attribute).unit));
    const s = rh ? hass.states[rh.entity] : undefined;
    const h = s && !isUnavailable(s) ? num(rh!.attribute ? s.attributes[rh!.attribute] : s.state) : undefined;
    if (!t || h === undefined) return undefined;
    const outdoor = m.outdoor === false ? undefined : findOutdoor(hass.states, m.outdoor);
    // the insight works in °C (dew point, wall estimate)
    return climateInsight(t.c, h, outdoor, m.surfaceFactor);
  }

  /**
   * The room's own reasons (#193): traffic light, header values (humidity, CO₂, room temperature, own colour rules),
   * mould risk, frost, open windows at frost. No safety banner, no devices – they have their own ways.
   */
  protected _roomReasons(): Reason[] {
    const hass = this.hass!;
    const m = this._model!;
    const all: Reason[] = [];
    for (const h of m.header) {
      if (h.kind === 'channel') {
        all.push(...this._regulationReasons(h, this._readChannel(h.channel)));
        continue;
      }
      const s = hass.states[h.entity];
      if (!s || isUnavailable(s)) continue;
      // the mould risk colours the humidity value, but in the line it comes after an open window (#193, #201)
      all.push(...this._headerValueReasons(h, s).filter((r) => !r.code.startsWith('climate.mould_')));
      const why = this._valueReason(h, h.color, s);
      if (why) all.push(why);
    }
    if (!this._roomRules()) return unique(all);
    const kind = this._roomKind();
    if (kind === 'outdoor') return unique([...all, ...this._weatherReasons()]);
    // a thermostat room: frost beside the traffic light (the plain temperature value has it in its own reasons)
    const frost = this._thermostatFrost();
    if (frost) all.push(frost);
    // an open window is something to do right now – before the slower mould risk
    if (kind === 'unheated') for (const id of new Set(this._windowIds())) {
      const w = this._windowLong(id);
      if (w) all.push(w);
    }
    const mould = this._mouldReason();
    if (mould) all.push(mould);
    return unique(all);
  }

  /** frost in a thermostat room: in the line beside the traffic light, and in the temperature value's colour (#201) */
  private _thermostatFrost(): Reason | undefined {
    if (!this._roomRules() || !this._hasThermostat()) return undefined;
    const kind = this._roomKind();
    const t = kind === 'outdoor' ? undefined : this._roomTemp();
    const frost = t ? frostReason(t.entity, t.c, kind) : undefined;
    return t && frost ? { ...frost, values: { temp: t.value, unit: t.unit } } : undefined;
  }

  protected override _channelExtras(h: HeaderChannel): Reason[] {
    const first = this._model!.header.find((x) => x.kind === 'channel');
    const frost = h === first ? this._thermostatFrost() : undefined;
    return frost ? [frost] : [];
  }

  /** the room's mould risk (at most amber without heating) – in the line, and in the humidity value's colour (#201) */
  private _mouldReason(): Reason | undefined {
    const ins = this._roomClimate();
    return ins ? mouldReason(ins.risk, this._roomKind() !== 'heated') : undefined;
  }

  /** outdoor (#194): official warnings first, then the own limits from the weather entity and its hourly forecast */
  private _weatherReasons(): Reason[] {
    const hass = this.hass!;
    const m = this._model!;
    const src = m.outdoor === false ? undefined : findOutdoor(hass.states, m.outdoor)?.entity;
    const w = src?.startsWith('weather.') ? hass.states[src] : undefined;
    const a = w?.attributes ?? {};
    const own = this._roomTemp();
    const now: WeatherNow = {
      temp: own?.value ?? num(a.temperature),
      tempUnit: (a.temperature_unit as string | undefined) ?? own?.unit,
      gust: num(a.wind_gust_speed),
      uv: num(a.uv_index),
      condition: w?.state,
      windUnit: a.wind_speed_unit as string | undefined,
      rainUnit: a.precipitation_unit as string | undefined,
    };
    const hours = w ? hourlyForecast(hass, w.entity_id, this._tick) : undefined;
    // the own limits step back only while an official source answers – a DWD outage must not silence the card
    const official = m.warnings.some((id) => !!hass.states[id] && !isUnavailable(hass.states[id]));
    return [...officialWarnings(hass.states, m.warnings), ...weatherReasons(now, hours, clock(), official)];
  }

  /** frost, comfort range and heat for the room temperature when no thermostat judges it (#193) */
  private _tempReasons(t: { value: number; c: number; unit: string; entity?: string }): Reason[] {
    const m = this._model!;
    const kind = this._roomKind();
    const out: Reason[] = [];
    // the comfort range in °C (written in HA's unit, #202) – shown back in the value's unit
    const { comfortTemp: comfort, comfortOwn } = this._tempSettings();
    const conv = (x: number): number => (t.unit === '°F' ? Math.round((x * 9) / 5 + 32) : x);
    const withUnit = (r: Reason | undefined): void => {
      if (r) out.push({ ...r, values: { ...r.values, temp: t.value, ...(r.values?.lo !== undefined ? { lo: conv(comfort[0]), hi: conv(comfort[1]) } : {}), unit: t.unit } });
    };
    withUnit(frostReason(t.entity, t.c, kind));
    withUnit(comfortTempReason(t.entity, t.c, comfort, kind, comfortOwn, false));
    // heated without a thermostat: the heat rule above the comfort range (the thermostat rooms have it in their traffic light)
    if (kind === 'heated' && t.c >= HEAT_LIMIT) {
      // the outdoor temperature is °C – compare in °C (#202)
      const tips = heatTips(t.c, {
        shade: m.elements.some((e) => e.kind === 'value' && e.entity.startsWith('cover.')),
        outdoor: m.outdoor === false ? undefined : findOutdoor(this.hass!.states, m.outdoor)?.temp,
        canCool: false,
        act: 'idle',
        airing: () => this._airingInfo(t.value),
      });
      out.push({ code: 'regulation.heat', severity: t.c >= HEAT_CRIT ? 'crit' : 'warn', entity: t.entity, values: { temp: t.value, tips: tips.tips.join(','), ...(tips.from !== undefined ? { air_from: tips.from } : {}) } });
    }
    return out;
  }

  /**
   * summer: the pollen kinds with the highest level of the next 24 h (today/tomorrow), from amber on (#137) –
   * neutral facts with icon and short name, never a room status. Missing sensors show as such.
   */
  private _pollen(): TemplateResult | typeof nothing {
    const hass = this.hass!;
    const m = this._model!;
    if (!m.pollen.length) return nothing;
    const missing = m.pollen.filter((p) => !hass.states[p.entity]);
    const levels = m.pollen.map((p) => {
      const s = hass.states[p.entity];
      return { entity: p.entity, level: s && !isUnavailable(s) ? pollenLevel(s.state, s.attributes.state_tomorrow) : undefined };
    });
    const top = pollenTop(levels, m.pollenLevels);
    if (!top && !missing.length) return nothing;
    const names = stripAffixes(m.pollen.map((p) => shortName(hass, p.entity)));
    const chips = (top?.entities ?? []).map((id) => {
      const i = m.pollen.findIndex((p) => p.entity === id);
      const p = m.pollen[i];
      const name = p.name ?? names[i];
      const icon = p.icon ?? hass.entities?.[id]?.icon ?? (hass.states[id]?.attributes.icon as string | undefined) ?? 'mdi:flower-pollen';
      const tip = `${name}: ${formatNumber(hass, top!.level)}`;
      return html`<span class="pollen tone-${top!.tone}" title=${tip}><ha-icon .icon=${icon}></ha-icon>${name}</span>`;
    });
    return html`<span class="pollen-row">${chips}${missing.map((p) => this._missing(p.entity))}</span>`;
  }

  /** someone is in the room – small, quiet, no colour of its own beyond "active" */
  private _occMark(): TemplateResult | typeof nothing {
    if (!this._occupied) return nothing;
    const t = `${this._t('ui.occupied')} · ${shortName(this.hass!, this._occupied)}`;
    return html`<ha-icon class="occ" icon="mdi:account" title=${t} aria-label=${t} role="img"></ha-icon>`;
  }

  /** active safety alarm: one line on top of the card, most severe first, tap → the sensor */
  private _alarmBanner(): TemplateResult | typeof nothing {
    const a = this._alarms[0];
    if (!a) return nothing;
    const hass = this.hass!;
    const what = this._reasonText(safetyReason(a));
    const more = this._alarms.length > 1 ? ` +${this._alarms.length - 1}` : '';
    // the name given in the card ("Rauchmelder"), else HA's; never the alarm word twice ("Rauch Rauch", #221)
    const name = this._cardNames().get(a.entity) ?? shortName(hass, a.entity);
    const where = name.trim().toLowerCase() === what.trim().toLowerCase() ? '' : name;
    return html`<button class="alarm-banner" role="alert" title=${this._full(a.entity)}
      @click=${(e: Event) => { e.stopPropagation(); openMoreInfo(this, a.entity); }}>
      <ha-icon .icon=${SAFETY_ICONS[a.kind]}></ha-icon><span class="ab-what">${what}</span><span class="ab-where">${where}${more}</span>
    </button>`;
  }

  /** battery next to the header values – only when low (quiet by default) */
  private _renderBattery(): TemplateResult | typeof nothing {
    const hass = this.hass!;
    const low = this._model!.battery
      .map((id) => ({ id, b: batteryOf(id, hass.states[id]) }))
      .filter((x) => x.b.low);
    if (!low.length) return nothing;
    return html`${low.map(({ id, b }) => {
      const title = `${this._full(id)} · ${b.value !== undefined ? this._t('health.battery_value', { value: formatNumber(hass, b.value, 0) }) : this._t('health.battery_low')}`;
      return html`<span class="hv bat" title=${title} role="img" aria-label=${title}
        ><ha-icon class="hi tone-${b.level}" .icon=${b.level === 'crit' ? 'mdi:battery-alert-variant-outline' : 'mdi:battery-low'}></ha-icon
        >${b.value !== undefined ? html`<span class="sub">${formatNumber(hass, b.value, 0)} %</span>` : nothing}</span
      >`;
    })}`;
  }

  /** small icon before a header value: configured, automatic, or none */
  private _headIcon(own: string | false | undefined, auto: string | undefined, primary: boolean, tone?: string, hint?: string, color?: string): TemplateResult | typeof nothing {
    if (!this._model!.headerIcons || own === false) return nothing;
    const icon = own ?? auto;
    // a `color` rule lights the symbol (grid import green, PV yellow …); the number stays calm
    const lit = color && color !== 'neutral' ? `color:${colorToCss(color)};opacity:0.95` : '';
    return icon
      ? html`<ha-icon class="hi ${primary ? '' : 'hi2'} ${tone ?? ''}" style=${lit} .icon=${icon} title=${hint ?? ''} aria-hidden=${hint ? 'false' : 'true'}></ha-icon>`
      : nothing;
  }

  /** mould risk at this humidity from the room temperature (heating channel, else a plain temperature value) – #186 */
  private _mouldRisk(rh: number): RiskLevel | undefined {
    const hass = this.hass!;
    const m = this._model!;
    const t = this._roomTemp();
    if (!t || this._roomKind() === 'outdoor') return undefined;
    const outdoor = m.outdoor === false ? undefined : findOutdoor(hass.states, m.outdoor);
    return climateInsight(t.c, rh, outdoor, m.surfaceFactor).risk.level;
  }

  /**
   * The reasons behind a header value's colour: CO₂, humidity (green inside 40–60 %, amber when too humid for the
   * walls or below 35 %, red below 25 %) and – without a thermostat – the room temperature (frost, comfort, heat; #193)
   */
  private _headerValueReasons(h: HeaderValue, s: HassEntity): Reason[] {
    if (isUnavailable(s) || isOutdoorValue(h)) return [];
    if (isCo2(s, h.attribute)) {
      const air = this._air();
      // good: green · stale: advice only (neutral) · bad for 15 min: amber – never red
      return air && air.entity === h.entity ? [airReason(air.entity, air.ppm, air.sustained)] : [];
    }
    const unit = this._unitInfo(h.entity, h.attribute).unit;
    if (this._isHumidity(h.entity, h.attribute, unit)) {
      const v = num(h.attribute ? s.attributes[h.attribute] : s.state);
      if (v === undefined || this._roomKind() === 'outdoor') return [];
      // the mould risk colours the humidity value too – amber or red, also inside 40–60 % when the walls are cold (#201)
      const mould = this._mouldReason();
      return [humidityReason(h.entity, v, this._mouldRisk(v)), ...(mould && (mould.severity === 'warn' || mould.severity === 'crit') ? [mould] : [])];
    }
    if (this._roomRules() && !this._hasThermostat() && this._plainTemp() === h) {
      const t = this._roomTemp();
      return t ? this._tempReasons(t) : [];
    }
    return [];
  }

  /** a header value's icon colour and tooltip from its reasons */
  private _comfortTone(h: HeaderValue, s: HassEntity): [string?, string?] {
    const rs = this._headerValueReasons(h, s);
    if (!rs.length) return [];
    this._note(rs);
    return [TONE[worstSeverity(rs.map((r) => r.severity))], rs.map((r) => this._reasonText(r)).join(' · ')];
  }

  /** automatic header icon only for clear cases – a generic chart icon would be noise */
  private _autoHeadIcon(entity: string, attribute?: string): string | undefined {
    const i = entityIcon(this.hass!, entity, attribute);
    return i === 'mdi:chart-line' || entity.startsWith('climate.') && !attribute ? undefined : i;
  }

  /** header values on the card: `show: active` values only while active (#144); unavailable ones stay visible */
  protected _shownHeader(): HeaderItem[] {
    const states = this.hass!.states;
    return this._model!.header.filter((h, i) => {
      if (i === 0 || h.kind !== 'value' || h.show !== 'active') return true;
      const s = states[h.entity];
      if (!s || isUnavailable(s)) return true;
      const c = this._ruleColor(h.color, s, h.attribute);
      return c ? c !== 'neutral' : isActiveState(s.state, num(h.attribute ? s.attributes[h.attribute] : s.state));
    });
  }

  private _renderHeader(h: HeaderItem, primary: boolean): TemplateResult {
    const hass = this.hass!;
    const cls = primary ? 'big' : 'big2';
    if (h.kind === 'channel') {
      const r = this._readChannel(h.channel);
      const dev = deviation(r, h.semantics, h.tolerance);
      const src = r.sourceId ?? h.channel.climate ?? h.channel.current ?? '';
      const p = this._press({ entity: src, tap: 'control', request: () => this._headerSheet('control') });
      // one colour for symbol and number: the regulation tone (green/neutral · amber · red)
      const reg = this._regulationTone(h, r);
      return html`<span class="hv" role="button" tabindex="0" title=${reg[1] ?? ''}
        @pointerdown=${p.down} @pointerup=${p.up} @pointerleave=${p.cancel} @pointercancel=${p.cancel} @click=${p.click}
        @contextmenu=${(e: Event) => e.preventDefault()}
        >${this._headIcon(h.icon, 'mdi:thermometer', primary, ...reg)}<span class="${cls} dev-${reg[0] ? (reg[0] === 'tone-ok' ? 'neutral' : reg[0].slice(5)) : dev}">${r.unavailable || r.current === undefined ? '–' : html`${formatNumber(hass, r.current, 1)}<span class="unit">${tempUnit(hass)}</span>`}</span></span
      >`;
    }
    const s = hass.states[h.entity];
    if (!s) return this._missing(h.entity);
    const unavailable = isUnavailable(s);
    const tone = this._comfortTone(h, s);
    // outdoor temperatures read like the room temperatures ("6,3 °C", one decimal)
    const outTemp = isOutdoorValue(h) && (h.outdoor === 'temperature' || h.attribute === 'temperature');
    const outV = outTemp ? num(h.attribute ? s.attributes[h.attribute] : s.state) : undefined;
    const text = unavailable ? '–' : outTemp ? (outV === undefined ? '–' : `${formatNumber(hass, outV, 1)} ${tempUnit(hass)}`) : h.attribute ? formatAttribute(hass, s, h.attribute) : formatState(hass, s);
    const color = this._ruleColor(h.color, s, h.attribute);
    const tap = primaryAction(h.entity) === 'toggle' ? 'control' : primaryAction(h.entity);
    const p = this._press({ entity: h.entity, tap, tapAction: h.tapAction, holdAction: h.holdAction, request: () => this._headerSheet(tap === 'control' ? 'control' : 'history') });
    return html`<span class="hv" role="button" tabindex="0" title=${tone[1] ?? ''}
      @pointerdown=${p.down} @pointerup=${p.up} @pointerleave=${p.cancel} @pointercancel=${p.cancel} @click=${p.click}
      @contextmenu=${(e: Event) => e.preventDefault()}
      >${this._headIcon(h.icon, this._autoHeadIcon(h.entity, h.attribute), primary, tone[0], tone[1], unavailable ? undefined : color)}<span class="${cls} ${unavailable ? 'dev-unknown' : ''}">${splitUnit(text)}</span
      ></span
    >`;
  }

  // ---------- visibility (show: always | active | problem) ----------

  private _status(el: ElementModel): Status {
    const states = this.hass!.states;
    if (el.kind === 'value') {
      const s = states[el.entity];
      if (s && isOffline(s) && (this._isPaused(el.entity) || this._dormant().has(el.entity))) return { active: false, problem: false };
      if (!s || isOffline(s)) return { active: false, problem: true, tone: 'crit' };
      // reachable, state not known right now (#218): quiet – no outage, nothing active
      if (s.state === 'unknown') return { active: false, problem: false };
      const n = num(el.attribute ? s.attributes[el.attribute] : s.state);
      const c = this._elColor(el, s);
      return { active: c ? c !== 'neutral' : isActiveState(s.state, n), problem: c === 'warn' || c === 'crit', ...(c === 'warn' || c === 'crit' ? { tone: c } : {}) };
    }
    const devs = el.channels.map((ch) => deviation(this._readChannel(ch), el.semantics, el.tolerance, 1));
    // like every other circle: an outage is red, "unknown" is quiet (#218), a pause is no problem
    const crit = this._outages(el).includes('offline') || devs.includes('crit');
    const warn = devs.includes('warn');
    const signal = el.signals.some((id) => isActiveState(states[id]?.state));
    return {
      active: devs.some((d) => d !== 'neutral' && d !== 'unknown'),
      problem: crit || warn || signal,
      ...(crit ? { tone: 'crit' } : warn || signal ? { tone: 'warn' } : {}),
      still: signal && !crit && !warn,
    };
  }

  /** per channel: why it has no value – its thermostat or sensor is missing or not reachable */
  private _outages(el: ChannelsElement): (Outage | undefined)[] {
    return el.channels.map((ch) => {
      const id = [ch.climate, ch.current].find((x) => x && isOffline(this.hass!.states[x]));
      return !id ? undefined : this._dormant().has(id) ? 'dormant' : this._isPaused(id) ? 'paused' : 'offline';
    });
  }

  /** the words in place of a value */
  private _outageText(o: Outage | undefined): TemplateResult | typeof nothing {
    if (!o) return nothing;
    if (o === 'dormant') return html`<span class="txt-l">${this._t('health.dormant_short')}</span>`;
    const [long, short] = o === 'paused' ? ['health.paused_long', 'health.paused'] : ['health.unavailable', 'health.offline'];
    return html`<span class="txt-l t-long">${this._t(long)}</span><span class="txt-l t-short">${this._t(short)}</span>`;
  }

  /** the entities whose device events show as the element's badge */
  private _badgeIds(el: ElementModel): string[] {
    if (el.kind === 'value') return [el.entity, ...el.details];
    return [...el.channels.flatMap((ch) => [ch.climate, ch.current, ch.target].filter((x): x is string => !!x)), ...el.signals];
  }

  private _visible(el: ElementModel): boolean {
    if (el.show === 'always') return true;
    const st = this._status(el);
    return el.show === 'active' ? st.active || st.problem : st.problem;
  }

  // ---------- elements ----------

  private _renderElement(el: ElementModel): TemplateResult {
    if (el.kind === 'channels') return this._renderChannels(el);
    return this._renderValue(el);
  }

  /**
   * Element icon. <ha-state-icon> knows the integrations' own icons, but HA loads it lazily – on a freshly
   * started wall panel it may not exist yet and would render nothing. Then a plain <ha-icon> with our own
   * state-following fallback is used.
   */
  private _icon(stateObj: HassEntity | undefined, icon?: string): TemplateResult {
    if (icon) return html`<ha-icon .icon=${icon}></ha-icon>`;
    if (stateObj && customElements.get('ha-state-icon')) {
      return html`<ha-state-icon .hass=${this.hass} .stateObj=${stateObj}></ha-state-icon>`;
    }
    return html`<ha-icon .icon=${stateObj ? entityIcon(this.hass!, stateObj.entity_id) : 'mdi:help-circle-outline'}></ha-icon>`;
  }

  /** One bar per member; fill = value for percentages, full/empty for on/off. */
  private _segments(members: MemberRef[], values: Array<number | undefined>, color: string): TemplateResult {
    const percent = values.some((v) => v !== undefined && v > 1);
    return html`<span class="segs" aria-hidden="true"
      >${values.map((v, i) =>
        v === undefined
          ? html`<span class="seg na" title=${members[i].name ?? members[i].entity}></span>`
          : html`<span
              class="seg"
              title=${members[i].name ?? members[i].entity}
              style="--seg-color:${color};--seg-fill:${percent ? Math.max(0, Math.min(100, v)) : v > 0 ? 100 : 0}%"
            ></span>`,
      )}</span
    >`;
  }

  private _renderValue(el: ValueElement): TemplateResult {
    const m = this._model!;
    const hass = this.hass!;
    const s = hass.states[el.entity];
    if (!s) return this._missing(el.entity);
    const offline = isOffline(s);
    // reachable, but HA does not know the state right now (#218): neutral, no text – not "offline"
    const unknown = !offline && s.state === 'unknown';
    // switched off on purpose (its WLAN is disabled): "off", neutral – not an outage
    const dormant = offline && this._dormant().has(el.entity);
    const paused = offline && !dormant && this._isPaused(el.entity);
    const unavailable = offline && !paused && !dormant;
    const n = num(el.attribute ? s.attributes[el.attribute] : s.state);
    const color = offline || unknown ? undefined : this._elColor(el, s);
    const look = offline || unknown ? undefined : el.states?.[s.state];
    const active = !offline && !unknown && !color && isActiveState(s.state, n);
    // working (vacuum cleaning, mower mowing, or any active element with pulse: true): copper pulse, no steady glow
    const working = WORKING_STATES.has(s.state) || (!!el.pulse && isActiveState(s.state, n));
    const pulsing = !offline && !unknown && (el.pulse ?? WORKING_DOMAINS.has(domainOf(el.entity))) && working;
    const domain = el.entity.split('.')[0];
    // network devices tracked by the router (devolo, access points …): "connected" / "disconnected" instead of "home"
    const linkText =
      isRouterTracker(el.entity, s) && !offline && !unknown && !el.attribute
        ? this._t(s.state === 'home' ? 'ui.connected' : 'ui.disconnected')
        : undefined;
    // media player: what is playing instead of "playing" – title (or app/source), the cover as picture
    const mi = !offline && !unknown && !el.attribute ? mediaInfo(s) : undefined;
    const media = !!mi;
    const mediaText = mi?.text;
    const mediaFull = mi?.full ?? '';
    const pic = el.image ?? mi?.picture;
    // shows a value (or state text) when it has one – the name otherwise
    const valueCircle =
      el.showState ??
        (mediaText !== undefined ||
          (isRouterTracker(el.entity, s) && !el.attribute) || el.attribute !== undefined || s.attributes.unit_of_measurement !== undefined || domain === 'sensor' || STATE_TEXT_DOMAINS.has(domain));
    const showValue = !offline && !unknown && valueCircle;
    const label = el.name ?? shortName(hass, el.entity);
    const p = this._press({
      entity: el.entity,
      tap: primaryAction(el.entity, el.tap),
      confirm: el.confirm,
      tapAction: el.tapAction,
      holdAction: el.holdAction,
      request: () => this._elementRequest(el),
    });
    return html`<button
      class="chip ${active ? 'active' : ''} ${unavailable ? 'unavailable' : ''} ${paused ? 'paused' : ''} ${pulsing ? 'pulsing' : ''} ${pic ? 'has-pic' : ''} ${media ? `media-${s.state}` : ''}"
      style=${color ? `--chip-color:${colorToCss(color)}` : ''}
      title=${paused ? `${this._full(el.entity)} · ${this._t('health.paused_manual')}` : mediaFull ? `${this._full(el.entity)} · ${mediaFull}` : this._full(el.entity)}
      aria-label=${label}
      @pointerdown=${p.down} @pointerup=${p.up} @pointerleave=${p.cancel} @pointercancel=${p.cancel} @click=${p.click}
      @contextmenu=${(e: Event) => e.preventDefault()}
    >
      ${pulsing ? html`<span class="ring" aria-hidden="true"></span>` : nothing}${pic
        ? html`<span class="pic style-${el.image ? el.imageStyle ?? m.imageStyle : 'photo'}"
            ><img src=${pic} alt="" loading="lazy" @error=${(e: Event) => (e.target as HTMLElement).parentElement?.classList.add('broken')} /><span
              class="pic-mask"
              style=${`--pic:url("${pic}")`}
            ></span><ha-icon
              class="pic-fb"
              .icon=${el.icon ?? entityIcon(hass, el.entity)}
            ></ha-icon
          ></span>`
        : this._icon(s, look?.icon ?? (el.iconOff && (offline || !isActiveState(s.state, n)) ? el.iconOff : el.icon))}${this._badge(this._badgeIds(el))}<span class="cb"
        >${showValue && this._armed !== el.entity ? html`<span class="txt ${mediaText ? 'media-t' : ''}">${mediaText ?? linkText ?? look?.name ?? `${el.attribute ? formatAttribute(hass, s, el.attribute) : formatState(hass, s)}${s.attributes.unit_of_measurement === undefined && (el.unit ?? (isDutyCycle(el.entity, el.attribute) ? '%' : undefined)) ? ` ${el.unit ?? '%'}` : ''}`}</span>` : nothing}${this._outageText(unavailable ? 'offline' : paused ? 'paused' : dormant ? 'dormant' : undefined)}${this._armed === el.entity
          ? html`<span class="txt-l armed">${el.confirm || this._t('ui.confirm_tap')}</span>`
          : nothing}${!valueCircle && !offline ? html`<span class="txt-r">${label}</span>` : nothing}</span
      >
    </button>`;
  }

  private _groupText(values: Array<number | undefined>, unit: unknown): string {
    const u = typeof unit === 'string' ? ` ${unit}` : '';
    return values.map((v) => (v === undefined ? '–' : formatNumber(this.hass!, v, 0))).join(' · ') + u;
  }

  private _renderActuators(a: Actuators, act: Activity, ownerName?: string): TemplateResult {
    const hass = this.hass!;
    const g = aggregate(hass.states, a.members, 'max');
    const unit = hass.states[a.members[0].entity]?.attributes.unit_of_measurement;
    const heating = act === 'heating';
    const label = `${ownerName ? `${ownerName} · ` : ''}${this._t('ui.actuators')}`;
    const p = this._press({
      entity: a.members[0].entity,
      tap: 'history',
      request: () =>
        this._request(
          label,
          'history',
          [],
          this._withReach(
            this._laneSeries(a.members),
            a.members.map((m) => m.entity),
          ),
          a.members.map((m) => m.entity),
        ),
    });
    return html`<button class="chip ${heating ? 'heating' : ''}" title=${label} aria-label=${label}
      @pointerdown=${p.down} @pointerup=${p.up} @pointerleave=${p.cancel} @pointercancel=${p.cancel} @click=${p.click}
      @contextmenu=${(e: Event) => e.preventDefault()}>
      <ha-icon .icon=${'mdi:pipe-valve'}></ha-icon>${this._badge(a.members.map((m) => m.entity))}<span class="cb"
        >${a.display === 'aggregate'
          ? html`<span class="txt">${g.value === undefined ? '–' : formatNumber(hass, g.value, 0)}${typeof unit === 'string' ? ` ${unit}` : ''}</span>`
          : html`${this._segments(a.members, g.members, heating ? 'var(--arc-color-actuator)' : 'var(--arc-color-neutral)')}<span
                class="txt txt-l"
                >${this._groupText(g.members, unit)}</span
              >`}</span
      >
    </button>`;
  }

  /** the detail window of a channel circle (fridge …) */
  private _channelsRequest(el: ChannelsElement): SheetRequest {
    const src = this._readChannel(el.channels[0]).sourceId;
    return {
      ...this._channelRequest(el.channels, el.name ?? (src ? shortName(this.hass!, src) : ''), el.signals),
      icon: el.icon ?? entityIcon(this.hass!, el.channels[0].climate ?? el.channels[0].current ?? ''),
      reasons: this._channelReasons(el),
    };
  }

  private _renderChannels(el: ChannelsElement): TemplateResult {
    const hass = this.hass!;
    const readings = el.channels.map((ch) => this._readChannel(ch));
    const devs: Deviation[] = readings.map((r) => deviation(r, el.semantics, el.tolerance, 1));
    const src = readings[0]?.sourceId;
    const label = el.name ?? (src ? shortName(hass, src) : '');
    const activeSignals = el.signals.filter((id) => isActiveState(hass.states[id]?.state));
    // the circle itself says it (#240): yellow while a signal is on, with that signal's icon; red when not reachable
    const { tone } = this._status(el);
    const signalIcon = activeSignals.find((id) => el.signalIcons?.[id]);
    const outages = this._outages(el);
    // every channel gone: one word for all – otherwise "–" for the one that is missing
    const out = outages.every(Boolean) ? (['offline', 'paused', 'dormant'] as const).find((o) => outages.includes(o)) : undefined;
    const p = this._press({ entity: src ?? '', tap: el.tap === 'auto' ? 'control' : el.tap, request: () => this._channelsRequest(el) });
    return html`<button
      class="chip ${out === 'offline' ? 'unavailable' : out === 'paused' ? 'paused' : ''}"
      style=${tone ? `--chip-color:var(--arc-color-${tone})` : ''}
      title=${label}
      aria-label=${label}
      @pointerdown=${p.down} @pointerup=${p.up} @pointerleave=${p.cancel} @pointercancel=${p.cancel} @click=${p.click}
      @contextmenu=${(e: Event) => e.preventDefault()}
    >
      ${this._icon(src ? hass.states[src] : undefined, signalIcon && !out ? el.signalIcons![signalIcon] : el.icon)}${this._badge(this._badgeIds(el))}<span class="cb">
      ${out ? this._outageText(out) : readings.map(
        (r, i) =>
          html`${i ? html`<span class="sep txt">|</span>` : nothing}<span class="txt dev-${devs[i] === 'neutral' ? 'none' : devs[i]}"
              >${r.unavailable ? '–' : formatTemp(hass, r.current, 0)}</span
            >`,
      )}
      ${(out ? [] : activeSignals).filter((id) => id !== signalIcon).map((id) => html`<span class="sig" style="color:var(--arc-color-warn)">${this._icon(hass.states[id])}</span>`)}</span>
    </button>`;
  }

  // ---------- diagnostic export (B3, #179) ----------

  /** what the header says right now: traffic light, humidity/CO₂, own colour rules, hint line, safety (C1) */
  protected _headerReasons(): Reason[] {
    const hass = this.hass!;
    const outer = this._collect;
    this._collect = [];
    try {
      for (const a of activeAlarms(this._watched, hass.states)) this._note(safetyReason(a));
      this._note(this._roomReasons());
      return unique(this._collect);
    } finally {
      this._collect = outer;
    }
  }

  private _deviceReasons(): Reason[] {
    return this._health().flatMap((d) => d.reasons);
  }

  /** everything the card says right now: devices, header, every circle – each once (diagnostic export, B3) */
  protected _collectReasons(devices = this._deviceReasons()): Reason[] {
    const hass = this.hass!;
    const all: Reason[] = [...devices];
    all.push(...this._headerReasons());
    for (const el of this._model!.elements) {
      if (el.kind === 'channels') {
        all.push(...this._channelReasons(el));
        continue;
      }
      const s = hass.states[el.entity];
      const why = s && !isUnavailable(s) ? this._valueReason(el, this._colorRule(el), s) : undefined;
      if (why) all.push(why);
    }
    return unique(all);
  }

  // ---------- asked without a screen: the incident card (#234) ----------

  private _devicesSaid?: Reason[];

  /** takes over registries and states without drawing – the card need not be on a page */
  prepare(hass: HomeAssistant): void {
    const old = this.hass;
    this.hass = hass;
    this.shouldUpdate(new Map([['hass', old]]) as PropertyValues);
    this._links = new Map([...new Set(this._cardIds.map((id) => hass.entities?.[id]?.device_id))].flatMap((d) => (d ? [[d, this._linkOf(d)] as const] : [])));
  }

  /** the entities whose changes can change what the card says */
  get watchedIds(): ReadonlySet<string> {
    return this._watched;
  }

  /** everything the rules look up: also the other entities of its devices and their gateways */
  relatedIds(): Set<string> {
    const { entities, devices } = this.hass!;
    const out = new Set(this._watched);
    for (const id of this._cardIds) {
      const dev = entities?.[id]?.device_id;
      for (const d of dev ? [dev, devices?.[dev]?.via_device_id] : []) for (const e of d ? (this._batteries.all.get(d) ?? []) : []) out.add(e);
    }
    return out;
  }

  /** the weather or outdoor sensor the card judges by */
  outdoorId(): string | undefined {
    const m = this._model!;
    return m.outdoor === false ? undefined : findOutdoor(this.hass!.states, m.outdoor)?.entity;
  }

  /** restless measurements (power, traffic …) without a rule: their number says nothing, only that they are there */
  shownOnly(): Set<string> {
    const judged = new Set<string>();
    const collect = (x: unknown): void => {
      if (typeof x === 'string') judged.add(x);
      else if (x && typeof x === 'object') Object.values(x).forEach(collect);
    };
    for (const x of [...this._model!.header, ...this._model!.elements] as Array<{ kind: string; color?: unknown; states?: unknown; signals?: unknown[] }>)
      if (x.kind !== 'value' || x.color || x.states || x.signals?.length) collect(x);
    return new Set([...this._watched].filter((id) => isRestless(this.hass!.states[id]) && !judged.has(id) && this.hass!.states[id].attributes.unit_of_measurement !== '%' && !isDutyCycle(id)));
  }

  /** its name, for a list with messages of several cards */
  get title(): string {
    return this._cardName();
  }

  /** devices whose usual silence it does not know yet – and learning it */
  async learnSilence(): Promise<boolean> {
    if (!this._learnQueue.size) return false;
    await this._learn();
    return true;
  }

  /**
   * What needs attention right now: yellow and red as on the card, each fact once. Left out: "correcting" (the
   * heating does its job – every room, every morning) and missing entities (a matter of the configuration).
   * `drift`: since the last question only measurements moved a little – the devices are as they were.
   */
  incidents(drift = false): Reason[] {
    if (!drift || !this._devicesSaid) {
      this._devicesSaid = this._deviceReasons().flatMap((r) => this._unstable(r));
    }
    const hints = this._model!.hints;
    const all = this._collectReasons(this._devicesSaid).filter(
      (r) => (r.severity === 'warn' || r.severity === 'crit') && r.code !== 'regulation.correcting' && r.code !== 'device.missing' && (!ROOM_CODE.test(r.code) || hints.includes(this._hintOf(r.code))),
    );
    const mouldy = all.some((r) => r.code.startsWith('climate.mould_'));
    const alarms = new Set(all.filter((r) => r.code.startsWith('safety.')).map((r) => r.entity));
    // the device is offline: a colour rule on its connection says the same once more
    const { states, entities } = this.hass!;
    const offline = all.filter((r) => r.code === 'device.unavailable' || r.code === 'device.disconnected');
    const again = (r: Reason): boolean =>
      !r.code.startsWith('device.') && !!r.entity && !!states[r.entity] && isConnection(r.entity, states[r.entity]) && offline.some((o) => o.entity === r.entity || (!!o.device && o.device === entities?.[r.entity!]?.device_id));
    return all.filter((r) => !(mouldy && r.code === 'climate.humidity_humid') && !(r.code === 'device.problem' && alarms.has(r.entity)) && !again(r));
  }

  /** "unstable": was it so the day before as well, it is no news any more (`lasting`) – held back until that is known */
  private _unstable(r: Reason): Reason[] {
    const src = r.code === 'device.flaky' && r.device ? this._linkSources().get(r.device) : undefined;
    if (!src) return [r];
    const before = linkStats(this.hass!, [src], this._tick, 1).get(src.entity);
    if (linksPending([src], 1)) return [];
    return [before && flakyLevel({ ...before, up: true }) !== 'ok' ? { ...r, values: { ...r.values, lasting: 1 } } : r];
  }

  /** is everything loaded that its messages need? */
  get settled(): boolean {
    const sources = this._linkSources();
    return !linksPending([...sources.values()]) && !linksPending([...this._flaky().keys()].map((dev) => sources.get(dev)!), 1);
  }

  /** its sentence in a list with times beside it: no duration, a device by its name */
  incidentText(r: Reason): string {
    return incidentLine(r, reasonContext(this.hass!, (k, p) => this._t(k, p), this._cardWords()), r.device ? this.deviceTitle(r.device) : r.code === 'signal.on' ? this._signalOwner(r.entity!) : undefined);
  }

  /** whose door is open? The circle the signal belongs to, else the device (#240) */
  private _signalOwner(id: string): string | undefined {
    const el = this._model!.elements.find((x) => x.kind === 'channels' && x.signals.includes(id));
    const dev = this.hass!.entities?.[id]?.device_id;
    return el?.name ?? (dev ? this.deviceTitle(dev) : undefined);
  }

  /** a device as the card calls it: the name of its circle, if it has just one, else Home Assistant's */
  deviceTitle(dev: string): string | undefined {
    const own = this._model!.elements.filter((el) => this._elementDevice(el) === dev);
    return (own.length === 1 && own[0].name) || deviceName(this.hass!.devices?.[dev]);
  }

  /** where a message belongs in the house: the room */
  get place(): string {
    return this.title;
  }

  /** the circle a message is about */
  private _circleOf(r: Reason): ElementModel | undefined {
    const { elements } = this._model!;
    const by = (id: string): ElementModel | undefined => elements.find((el) => (el.kind === 'value' ? el.entity === id : this._badgeIds(el).includes(id)));
    return (r.entity ? by(r.entity) : undefined) ?? (r.device ? elements.find((el) => this._elementDevice(el) === r.device) : undefined);
  }

  /** the icon of a message in a list */
  incidentIcon(r: Reason): string {
    const known = INCIDENT_ICONS.find(([code]) => r.code.startsWith(code))?.[1];
    if (known) return known;
    const el = this._circleOf(r);
    const id = r.entity ?? (el?.kind === 'value' ? el.entity : undefined);
    return el?.icon ?? (id ? entityIcon(this.hass!, id) : 'mdi:alert-circle-outline');
  }

  /** the window behind a message in a list: the room's for a message about the room, else the device's or the value's */
  incidentSheet(r: Reason): SheetRequest {
    const header = this._model!.header.length > 0;
    if (header && ROOM_CODE.test(r.code)) return this._headerSheet('messages');
    const el = this._circleOf(r);
    const dev = r.code.startsWith('device.') ? r.device : undefined;
    const name = dev ? this.deviceTitle(dev) : undefined;
    if (el) {
      const req = el.kind === 'value' ? this._elementRequest(el) : this._channelsRequest(el);
      return name ? { ...req, title: name, icon: this.incidentIcon({ ...r, code: 'device.unavailable' }) } : req;
    }
    const hass = this.hass!;
    const ids = dev ? this._cardIds.filter((id) => hass.entities?.[id]?.device_id === dev) : r.entity && hass.states[r.entity] ? [r.entity] : [];
    if (!ids.length && header) return this._headerSheet('messages');
    return this._request(name ?? this.title, 'messages', [], this._withReach(ids.slice(0, 4).map((id) => this._seriesFor(id, shortName(hass, id))), ids), ids);
  }

  /** the anonymised export of this card (fixture format + reasons + hints) */
  protected _exportData(): DiagnosticExport {
    const hass = this.hass!;
    return diagnosticExport({
      hass,
      config: this._exportConfig(),
      reasons: this._collectReasons(),
      issues: [...this._model!.issues, ...this._runtimeIssues()].map((i) => `${i.path}: ${i.key}`),
      version: typeof __VERSION__ === 'string' ? __VERSION__ : 'dev',
      now: Date.now(),
    });
  }

  /** copy for a bug report – into the clipboard; as a file when that is not possible or it is too long to paste */
  private async _export(): Promise<void> {
    // one value per line: readable in any editor, and you can check what leaves the house before posting it
    const text = JSON.stringify(this._exportData(), null, 1);
    const size = `${Math.max(1, Math.round(text.length / 1024))} kB`;
    this._exported = this._t(await handOver(text, 'not-another-room-card-diagnose.json', this.renderRoot), { size });
    window.setTimeout(() => (this._exported = undefined), 6000);
  }

  /** below the device list, admins only */
  private _exportButton(): TemplateResult | typeof nothing {
    if (this.hass?.user?.is_admin !== true) return nothing;
    return html`<div class="dexport">
      <button class="dlink pz" title=${this._t('ui.export_hint')} @click=${() => void this._export()}>
        <ha-icon icon="mdi:bug-outline"></ha-icon>${this._t('ui.export')}
      </button>
      ${this._exported ? html`<span class="copied">${this._exported}</span>` : nothing}
    </div>`;
  }

  // ---------- device back side (concept §8) ----------

  /**
   * Back side list: devices that need attention (problem, pause, update) first and always visible;
   * the fine ones fold into one line when the list gets long or something else is going on.
   */
  private _renderDeviceList(health: DeviceHealth[]): TemplateResult {
    const notable = (d: DeviceHealth): boolean => d.level !== 'ok' || d.reasons.length > 0 || d.entities.some((id) => this._isPaused(id));
    const top = health.filter(notable);
    const fine = health.filter((d) => !notable(d));
    const fold = fine.length > 0 && (top.length > 0 || fine.length > 3);
    const open = this._showFine || !fold;
    return html`${top.map((d) => this._renderDevice(d))}
      ${fold
        ? html`<button class="drow-main fine" aria-expanded=${open} @click=${() => (this._showFine = !this._showFine)}>
            <span class="ddot ok"></span>
            <span class="dname">${fine.length === 1 ? this._t('ui.devices_ok_one') : this._t('ui.devices_ok', { n: fine.length })}</span>
            <ha-icon class="chev" .icon=${open ? 'mdi:chevron-up' : 'mdi:chevron-down'}></ha-icon>
          </button>`
        : nothing}
      ${open ? fine.map((d) => this._renderDevice(d)) : nothing}`;
  }

  /** Battery Notes on the back (#163): battery type and last change – what you want to know when replacing it */
  private _batteryNote(d: DeviceHealth): TemplateResult | typeof nothing {
    const b = d.battery;
    if (!b?.type && !b?.replaced) return nothing;
    const t = b.replaced ? Date.parse(b.replaced) : NaN;
    const date = Number.isNaN(t) ? undefined : new Date(t).toLocaleDateString(languageOf(this.hass!), { day: '2-digit', month: '2-digit', year: 'numeric' });
    const parts = [b.type, date ? this._t('health.battery_replaced', { date }) : undefined].filter(Boolean);
    return html`<div class="dline"><ha-icon icon="mdi:battery-heart-variant"></ha-icon> ${parts.join(' · ')}</div>`;
  }

  private _renderDevice(d: DeviceHealth): TemplateResult {
    const hass = this.hass!;
    const key = d.device?.id ?? d.entities[0];
    const open = this._expanded === key;
    const title = deviceName(d.device) ?? shortName(hass, d.entities[0]);
    const reasons = [...new Set(d.reasons.map((r) => this._reasonText(r)))];
    // an update is advice, not a fault: blue like its badge, also behind a yellow or red reason (#235)
    const updates = new Set(d.reasons.filter(isUpdate).map((r) => this._reasonText(r)));
    const joined = (): unknown => reasons.map((x, i) => html`${i ? ' · ' : ''}${updates.has(x) ? html`<span class="upd">${x}</span>` : x}`);
    // paused by hand – also while the device is still online (paused before unplugging)
    const manual = d.entities.some((id) => this._isPaused(id));
    const pausedOffline = d.reasons.some((r) => r.code === 'device.paused');
    if (manual && !pausedOffline) reasons.unshift(this._t('health.paused_online'));
    const info = reasons.length
      ? joined()
      : d.battery?.value !== undefined
        ? this._t('health.battery_value', { value: formatNumber(hass, d.battery.value, 0) })
        : d.service
          ? // an online service: say so – "Service · Deutscher Wetterdienst" (#209)
            [this._t('health.service'), d.device?.manufacturer].filter(Boolean).join(' · ')
          : d.device
            ? [d.device.manufacturer, d.device.model].filter(Boolean).join(' ')
            : '';
    const admin = hass.user?.is_admin === true;
    return html`<div class="drow lvl-${d.level} ${open ? 'open' : ''} ${manual ? 'paused' : d.quiet ? 'quiet' : ''}">
      <button class="drow-main" aria-expanded=${open} @click=${() => (this._expanded = open ? undefined : key)}>
        <span class="ddot"></span>
        <span class="dname">${title}</span>
        ${open && reasons.length ? nothing : html`<span class="dinfo">${info}</span>`}
      </button>
      ${open
        ? html`<div class="dexp">
            ${manual
              ? html`<div class="dnote"><ha-icon icon="mdi:pause-circle-outline"></ha-icon><span>${this._t(pausedOffline ? 'health.paused_note' : 'health.paused_note_online')}</span></div>`
              : nothing}
            ${reasons.length ? html`<div class="dreason">${joined()}</div>` : nothing}
            ${d.device ? html`<div class="dline">${deviceLine(d.device)}</div>` : nothing}
            ${this._batteryNote(d)}
            ${this._ipRow(d.device?.id)}
            ${[...d.entities, ...(d.battery && !d.entities.includes(d.battery.entity) ? [d.battery.entity] : [])].map(
              (id) => html`<div class="eid">
                <code title=${id}>${id}</code>
                <button class="copy" aria-label=${this._t('sheet.copy')} title=${this._t('sheet.copy')} @click=${() => void this._copy(id)}>⧉</button>
                ${this._copied === id ? html`<span class="copied">${this._t('sheet.copied')}</span>` : nothing}
              </div>`,
            )}
            ${admin
              ? html`<div class="dacts">
                  ${d.device ? html`<button class="dlink" @click=${() => openDevicePage(d.device!.id)}>${this._t('sheet.device_page')} ↗</button>` : nothing}
                  ${d.service ? nothing : this._pauseButton(d.entities[0], pausedOffline || this._isPaused(d.entities[0]))}
                </div>`
              : nothing}
          </div>`
        : nothing}
    </div>`;
  }

  /** the device's IP address with a copy button (from a device tracker / sensor of the device) */
  private _ipRow(deviceId: string | undefined): TemplateResult | typeof nothing {
    const hass = this.hass!;
    const ip = deviceId ? deviceIp(deviceId, hass.entities, hass.states, { device: hass.devices?.[deviceId], extra: [this._linkOf(deviceId)] }) : undefined;
    if (!ip) return nothing;
    return html`<div class="eid ip">
      <span class="ip-l">IP</span><code title=${ip}>${ip}</code>
      <button class="copy" aria-label=${this._t('sheet.copy')} title=${this._t('sheet.copy')} @click=${() => void this._copy(ip)}>⧉</button>
      ${this._copied === ip ? html`<span class="copied">${this._t('sheet.copied')}</span>` : nothing}
    </div>`;
  }

  private _pauseButton(entity: string, paused: boolean): TemplateResult {
    const title = this._t(paused ? 'health.resume_hint' : 'health.pause_hint');
    return html`<button class="dlink pz ${paused ? 'on' : ''}" title=${title} aria-label=${title} aria-pressed=${paused}
      @click=${() => void this._togglePause(entity, !paused)}>
      <ha-icon .icon=${paused ? 'mdi:play' : 'mdi:pause'}></ha-icon>${this._t(paused ? 'health.resume' : 'health.pause')}
    </button>`;
  }

  // ---------- diagnostics ----------

  private _missing(entityId: string): TemplateResult {
    return html`<span class="chip unavailable warning" title=${this._t('ui.entity_not_found', { entity: entityId })}>${entityId}</span>`;
  }

  private _renderIssues(m: RoomCardModel): TemplateResult | typeof nothing {
    // plus what needs HA's unit to be checked (heating_limit, comfort_temp – #202)
    const issues = [...m.issues, ...this._runtimeIssues()];
    if (!issues.length) return nothing;
    return html`<details class="issues">
      <summary>${this._t('ui.config_issues')} (${issues.length})</summary>
      <ul>
        ${issues.map((i) => html`<li><code>${i.path}</code> ${this._t(i.key, i.params)}</li>`)}
      </ul>
    </details>`;
  }
}
