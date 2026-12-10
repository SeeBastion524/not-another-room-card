import { html, nothing, type TemplateResult } from 'lit';
import type { HassEntity, HomeAssistant } from '../core/types.js';
import { isOutdoorValue } from './room-card-base.js';
import { formatAttribute, formatNumber, formatState, formatTemp, isUnavailable } from '../core/format.js';
import { openDevicePage, openMoreInfo } from '../core/events.js';
import { PAUSE_BADGE, badgeMap } from '../core/badges.js';
import { batteryOf, worst, type DeviceHealth, type HealthReason } from '../core/health.js';
import { deviceIp, deviceLine, deviceName } from '../core/devices.js';
import { activity, aggregate, deviation, isActiveState, num, readChannel, type Activity, type Deviation } from '../core/channel.js';
import { colorToCss, isDutyCycle } from '../core/color.js';
import { domainOf, primaryAction } from '../core/actions.js';
import { shortName } from '../core/names.js';
import { entityIcon } from '../core/icons.js';
import { COMFORT_RH, climateInsight, findOutdoor, humidityComfort } from '../core/comfort.js';
import { ARC_COMFORT, ARC_MAX, RADIAL_NARROW, arcStage, radialSlots, radialSplit, ringSlots, xlStage } from '../core/radial.js';
import { airingMinutes, isCo2 } from '../core/air.js';
import { mediaInfo } from '../core/media.js';
import { SAFETY_ICONS, activeAlarms, occupied } from '../core/safety.js';
import type {
  Actuators,
  ChannelsElement,
  ElementModel,
  HeaderChannel,
  HeaderItem,
  HeaderValue,
  MemberRef,
  RoomCardModel,
  ValueElement,
} from '../core/config/types.js';
import { WORKING_DOMAINS, WORKING_STATES, splitUnit, STATE_TEXT_DOMAINS, type Status } from './room-card-util.js';
import { RoomCardSheet } from './room-card-sheet.js';
import { EDITOR_TAG, ensureHaForm } from '../editor/editor.js';
export { ROOM_CARD_TAG } from './room-card-util.js';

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
    const ear = html`<button class="ear lvl-${level}" aria-pressed=${back}
      aria-label=${this._t(back ? 'ui.show_values' : 'ui.show_devices')} title=${this._t(back ? 'ui.show_values' : 'ui.show_devices')}
      @click=${() => void this._flip()}></button>`;
    // halo: no card corner to fold – the flip trigger sits above the room icon and glows in the alert colour
    const flipBtn = html`<button class="flip lvl-${level}" aria-pressed=${back}
      aria-label=${this._t(back ? 'ui.show_values' : 'ui.show_devices')} title=${this._t(back ? 'ui.show_values' : 'ui.show_devices')}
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
        <div class="devlist">${this._renderDeviceList(health)}</div>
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
    type Item = { tpl: TemplateResult; problem: boolean; rank: number; priority: number };
    const items: Item[] = [];
    for (const h of m.header) {
      if (h.kind !== 'channel') continue;
      const r = readChannel(hass.states, h.channel);
      const act = activity(hass.states, h.channel, r, h.tolerance);
      // the glow around the room icon stays neutral – reserved for later ideas (heating shows in the valve colours)
      if (!h.channel.actuators) continue;
      const owner = h.channel.name ?? shortName(hass, h.channel.climate ?? h.channel.current ?? '');
      const g = aggregate(hass.states, h.channel.actuators.members, 'max');
      items.push({ tpl: this._renderActuators(h.channel.actuators, act, owner), problem: g.unavailableCount > 0, rank: 1, priority: 5 });
    }
    for (const el of m.elements) {
      if (!this._visible(el)) continue;
      items.push({ tpl: this._renderElement(el), problem: this._status(el).problem, rank: 2, priority: el.priority });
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
    // overview: only what needs attention – a quiet card really means "all fine"
    const overview = !!this._overview;
    const sorted = overview ? all.filter((it) => it.problem) : all;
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
    // 360° (and a 270° ring): the header values move into the core; otherwise they sit below the circles
    const inner: 'core' | undefined = arc === 360 || (arc === 270 && stage.ring) ? 'core' : undefined;
    const stageStyle = `--stage-px:${stage.w + 20}px;--stage-ratio:${stage.w} / ${stage.h};--core-top:${((stage.cy / stage.h) * 100).toFixed(2)}%;--core-w:${((150 / stage.w) * 100).toFixed(2)}%`;
    const pos = (w: { x: number; y: number } | undefined, nn: { x: number; y: number } | undefined): string =>
      `--x:${(w ?? nn ?? { x: 50 }).x.toFixed(2)}%;--y:${(w ?? nn ?? { y: 50 }).y.toFixed(2)}%;--xs:${(nn ?? w ?? { x: 50 }).x.toFixed(2)}%;--ys:${(nn ?? w ?? { y: 50 }).y.toFixed(2)}%`;
    const more = (count: number, slot: { x: number; y: number }, cls: string) =>
      html`<div class="orb ${cls}" style=${pos(slot, slot)}>
        <button class="chip more" aria-expanded=${this._more} aria-label=${this._t('ui.more', { n: count })} @click=${() => (this._more = !this._more)}>
          <span class="more-c">${this._more ? '−' : `+${count}`}</span>
        </button>
      </div>`;
    const orbs = sorted.map((it, i) => {
      const onW = i < wide.shown;
      const onN = i < narrow.shown;
      if (!onW && !onN) return nothing;
      return html`<div class="orb ${onW ? '' : 'w-hide'} ${onN ? '' : 'n-hide'}" style=${pos(onW ? slotsW[i] : undefined, onN ? slotsN[i] : undefined)}>${it.tpl}</div>`;
    });
    // overflow list: in wide view the items beyond the arc, in narrow view beyond the narrow arc
    const overflow = this._more
      ? sorted.map((it, i) => (i < narrow.shown ? nothing : html`<span class="ov ${i < wide.shown ? 'n-only' : ''}">${it.tpl}</span>`))
      : [];
    const vals =
      m.header.length || m.battery.length
        ? html`<div class="vals">${m.header.map((h, i) => this._renderHeader(h, i === 0))}${this._renderBattery()}</div>`
        : nothing;
    const cardStyle = `${this._scaleStyle()};--stage-px:${stage.w + 20}px`;
    const cls = `size-${m.size} radial-card arc-${stage.ring ? 'ring' : arc} shape-${m.shape} ${inner ? `inner-${inner}` : ''} ${this._alarms.length ? 'alarm' : ''}`;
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
          ${narrow.more ? more(narrow.more, slotsN[narrow.shown], 'n-only') : nothing}
        </div>
      </div>
      ${this._more && overflow.length ? html`<div class="elements r-more">${overflow}</div>` : nothing}
      ${this._renderIssues(m)}`;
    if (!halo) return html`<ha-card class="surface-${this._surface} ${cls}" style=${cardStyle}>${body}</ha-card>`;
    // halo: the theme's card is only the (masked) background; content lies above it, unmasked
    return html`<div class="face halo-wrap" style=${cardStyle}>
      <ha-card class="surface-${this._surface} halo-bg" aria-hidden="true"></ha-card>
      <div class="halo-body ${cls}">${body}</div>
    </div>`;
  }

  private _scaleStyle(): string {
    const sc = this._model?.scale;
    // set --s itself: it is resolved on :host from --arc-scale, so overriding --arc-scale here would not reach it
    return sc && sc !== 1 ? `--s:${sc}` : '';
  }

  /** one quiet line under the values: dew point and mould risk (room temperature + humidity from the header) */
  protected _insightLine(): TemplateResult | typeof nothing {
    const hass = this.hass!;
    const m = this._model!;
    const ch = m.header.find((h): h is HeaderChannel => h.kind === 'channel')?.channel;
    const rh = m.header.find((h): h is HeaderValue => h.kind === 'value' && !isOutdoorValue(h) && this._isHumidity(h.entity, h.attribute, this._unitInfo(h.entity, h.attribute).unit));
    const outdoor = m.outdoor === false ? undefined : findOutdoor(hass.states, m.outdoor);
    const parts: string[] = [];
    let level = 'low';
    let humid = false;
    if (ch && rh) {
      const t = readChannel(hass.states, ch).current;
      const s = hass.states[rh.entity];
      const h = s && !isUnavailable(s) ? num(rh.attribute ? s.attributes[rh.attribute] : s.state) : undefined;
      if (t !== undefined && h !== undefined) {
        const ins = climateInsight(t, h, outdoor, m.surfaceFactor);
        if (ins.risk.dewPoint !== undefined) parts.push(this._t('climate.dew_point', { value: formatNumber(hass, ins.risk.dewPoint, 1) }));
        parts.push(this._t(`climate.mould_${ins.risk.level}`));
        level = ins.risk.level;
        humid = ins.comfort === 'humid';
      }
    }
    // air: CO₂ from 1000 ppm → air the room (bundled with high humidity into one advice)
    const air = this._air();
    if (air && air.level !== 'good') {
      const min = airingMinutes(outdoor?.temp);
      const how = min ? this._t('air.minutes', { min }) : '';
      parts.push(this._t(humid ? 'air.advice_humid' : air.level === 'bad' && air.sustained ? 'air.advice_bad' : 'air.advice_stale') + how);
      if (air.sustained && level === 'low') level = 'raised';
    }
    if (!parts.length) return nothing;
    return html`<div class="r-insight risk-${level}">${parts.join(' · ')}</div>`;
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
    const what = this._t(`safety.${a.kind}`);
    const more = this._alarms.length > 1 ? ` +${this._alarms.length - 1}` : '';
    const where = shortName(hass, a.entity);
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

  /** humidity header value: icon green inside the recommended range (UBA 40–60 %), amber outside – with the reason */
  private _comfortTone(h: HeaderValue, s: HassEntity): [string?, string?] {
    if (isCo2(s, h.attribute)) {
      const air = this._air();
      if (!air || air.entity !== h.entity) return [];
      const p = { value: formatNumber(this.hass!, air.ppm, 0) };
      // good: green · stale: advice only (neutral) · bad for 15 min: amber – never red
      if (air.level === 'good') return ['tone-ok', this._t('air.good', p)];
      if (air.level === 'bad' && air.sustained) return ['tone-warn', this._t('air.bad', p)];
      return [undefined, this._t(air.level === 'bad' ? 'air.bad_short' : 'air.stale', p)];
    }
    const unit = this._unitInfo(h.entity, h.attribute).unit;
    if (isOutdoorValue(h) || !this._isHumidity(h.entity, h.attribute, unit) || isUnavailable(s)) return [];
    const v = num(h.attribute ? s.attributes[h.attribute] : s.state);
    if (v === undefined) return [];
    const c = humidityComfort(v);
    const p = { value: formatNumber(this.hass!, v, 0), lo: COMFORT_RH[0], hi: COMFORT_RH[1] };
    return [c === 'ok' ? 'tone-ok' : 'tone-warn', this._t(`ui.humidity_${c}`, p)];
  }

  /** automatic header icon only for clear cases – a generic chart icon would be noise */
  private _autoHeadIcon(entity: string, attribute?: string): string | undefined {
    const i = entityIcon(this.hass!, entity, attribute);
    return i === 'mdi:chart-line' || entity.startsWith('climate.') && !attribute ? undefined : i;
  }

  private _renderHeader(h: HeaderItem, primary: boolean): TemplateResult {
    const hass = this.hass!;
    const cls = primary ? 'big' : 'big2';
    if (h.kind === 'channel') {
      const r = readChannel(hass.states, h.channel);
      const dev = deviation(r, h.semantics, h.tolerance);
      const target =
        h.showTarget && r.target !== undefined
          ? html`<span class="sub">${this._t('ui.target')} ${formatTemp(hass, r.target)}</span>`
          : nothing;
      const src = r.sourceId ?? h.channel.climate ?? h.channel.current ?? '';
      const p = this._press({ entity: src, tap: 'control', request: () => this._headerSheet('control') });
      // one colour for symbol and number: the regulation tone (green/neutral · amber · red); direction shows in "Soll"
      const reg = this._regulationTone(h, r);
      return html`<span class="hv" role="button" tabindex="0" title=${reg[1] ?? ''}
        @pointerdown=${p.down} @pointerup=${p.up} @pointerleave=${p.cancel} @pointercancel=${p.cancel} @click=${p.click}
        @contextmenu=${(e: Event) => e.preventDefault()}
        >${this._headIcon(h.icon, 'mdi:thermometer', primary, ...reg)}<span class="${cls} dev-${reg[0] ? (reg[0] === 'tone-ok' ? 'neutral' : reg[0].slice(5)) : dev}">${r.unavailable ? '–' : formatTemp(hass, r.current)}</span>${target}</span
      >`;
    }
    const s = hass.states[h.entity];
    if (!s) return this._missing(h.entity);
    const unavailable = isUnavailable(s);
    const tone = this._comfortTone(h, s);
    // outdoor temperatures read like the room temperatures ("6,3°", not "6,3 °C")
    const outTemp = isOutdoorValue(h) && (h.outdoor === 'temperature' || h.attribute === 'temperature');
    const text = unavailable ? '–' : outTemp ? formatTemp(hass, num(h.attribute ? s.attributes[h.attribute] : s.state)) : h.attribute ? formatAttribute(hass, s, h.attribute) : formatState(hass, s);
    const color = this._ruleColor(h.color, s, h.attribute);
    let target: TemplateResult | typeof nothing = nothing;
    if (h.showTarget && h.target) {
      const t = hass.states[h.target];
      const tv = t && !isUnavailable(t) ? (h.target.startsWith('climate.') ? num(t.attributes.temperature) : num(t.state)) : undefined;
      if (tv !== undefined) target = html`<span class="sub">${this._t('ui.target')} ${formatNumber(hass, tv)}</span>`;
    }
    const tap = primaryAction(h.entity) === 'toggle' ? 'control' : primaryAction(h.entity);
    const p = this._press({ entity: h.entity, tap, tapAction: h.tapAction, holdAction: h.holdAction, request: () => this._headerSheet(tap === 'control' ? 'control' : 'history') });
    return html`<span class="hv" role="button" tabindex="0" title=${tone[1] ?? ''}
      @pointerdown=${p.down} @pointerup=${p.up} @pointerleave=${p.cancel} @pointercancel=${p.cancel} @click=${p.click}
      @contextmenu=${(e: Event) => e.preventDefault()}
      >${this._headIcon(h.icon, this._autoHeadIcon(h.entity, h.attribute), primary, tone[0], tone[1], unavailable ? undefined : color)}<span class="${cls} ${unavailable ? 'dev-unknown' : ''}">${splitUnit(text)}</span
      >${target}</span
    >`;
  }

  // ---------- visibility (show: always | active | problem) ----------

  private _status(el: ElementModel): Status {
    const states = this.hass!.states;
    if (el.kind === 'value') {
      const s = states[el.entity];
      if (s && isUnavailable(s) && (this._isPaused(el.entity) || this._dormant().has(el.entity))) return { active: false, problem: false };
      if (!s || isUnavailable(s)) return { active: false, problem: true };
      const n = num(el.attribute ? s.attributes[el.attribute] : s.state);
      const c = this._elColor(el, s);
      return { active: c ? c !== 'neutral' : isActiveState(s.state, n), problem: c === 'warn' || c === 'crit' };
    }
    const devs = el.channels.map((ch) => deviation(readChannel(states, ch), el.semantics, el.tolerance ?? 1));
    const signal = el.signals.some((id) => isActiveState(states[id]?.state));
    return {
      active: devs.some((d) => d !== 'neutral'),
      problem: signal || devs.some((d) => d === 'warn' || d === 'crit' || d === 'unknown'),
    };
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
    const offline = isUnavailable(s);
    // switched off on purpose (its WLAN is disabled): "off", neutral – not an outage
    const dormant = offline && this._dormant().has(el.entity);
    const paused = offline && !dormant && this._isPaused(el.entity);
    const unavailable = offline && !paused && !dormant;
    const n = num(el.attribute ? s.attributes[el.attribute] : s.state);
    const color = offline ? undefined : this._elColor(el, s);
    const look = offline ? undefined : el.states?.[s.state];
    const active = !offline && !color && isActiveState(s.state, n);
    // working (vacuum cleaning, mower mowing, or any active element with pulse: true): copper pulse, no steady glow
    const working = WORKING_STATES.has(s.state) || (!!el.pulse && isActiveState(s.state, n));
    const pulsing = !offline && (el.pulse ?? WORKING_DOMAINS.has(domainOf(el.entity))) && working;
    const domain = el.entity.split('.')[0];
    // network devices tracked by the router (devolo, access points …): "connected" / "disconnected" instead of "home"
    const linkText =
      domain === 'device_tracker' && s.attributes.source_type === 'router' && !offline && !el.attribute
        ? this._t(s.state === 'home' ? 'ui.connected' : 'ui.disconnected')
        : undefined;
    // media player: what is playing instead of "playing" – title (or app/source), the cover as picture
    const mi = !offline && !el.attribute ? mediaInfo(s) : undefined;
    const media = !!mi;
    const mediaText = mi?.text;
    const mediaFull = mi?.full ?? '';
    const pic = el.image ?? mi?.picture;
    const showValue =
      !offline &&
      (el.showState ??
        (mediaText !== undefined ||
          linkText !== undefined || el.attribute !== undefined || s.attributes.unit_of_measurement !== undefined || domain === 'sensor' || STATE_TEXT_DOMAINS.has(domain)));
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
        : this._icon(s, look?.icon ?? (el.iconOff && (offline || !isActiveState(s.state, n)) ? el.iconOff : el.icon))}${this._badge([el.entity, ...el.details])}<span class="cb"
        >${showValue && this._armed !== el.entity ? html`<span class="txt ${mediaText ? 'media-t' : ''}">${mediaText ?? linkText ?? look?.name ?? `${el.attribute ? formatAttribute(hass, s, el.attribute) : formatState(hass, s)}${s.attributes.unit_of_measurement === undefined && (el.unit ?? (isDutyCycle(el.entity, el.attribute) ? '%' : undefined)) ? ` ${el.unit ?? '%'}` : ''}`}</span>` : nothing}${unavailable
          ? html`<span class="txt-l t-long">${this._t('health.unavailable')}</span><span class="txt-l t-short">${this._t('health.offline')}</span>`
          : nothing}${dormant ? html`<span class="txt-l">${this._t('health.dormant_short')}</span>` : nothing}${this._armed === el.entity
          ? html`<span class="txt-l armed">${el.confirm || this._t('ui.confirm_tap')}</span>`
          : nothing}${paused
          ? html`<span class="txt-l t-long">${this._t('health.paused_long')}</span><span class="txt-l t-short">${this._t('health.paused')}</span>`
          : nothing}${!showValue && !offline ? html`<span class="txt-r">${label}</span>` : nothing}</span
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
          : html`${this._segments(a.members, g.members, heating ? 'var(--arc-color-warm)' : 'var(--arc-color-neutral)')}<span
                class="txt txt-l"
                >${this._groupText(g.members, unit)}</span
              >`}</span
      >
    </button>`;
  }

  private _renderChannels(el: ChannelsElement): TemplateResult {
    const hass = this.hass!;
    const readings = el.channels.map((ch) => readChannel(hass.states, ch));
    const devs: Deviation[] = readings.map((r) => deviation(r, el.semantics, el.tolerance ?? 1));
    const src = readings[0]?.sourceId;
    const label = el.name ?? (src ? shortName(hass, src) : '');
    const activeSignals = el.signals.filter((id) => isActiveState(hass.states[id]?.state));
    const worst = devs.includes('crit') ? 'crit' : devs.includes('warn') ? 'warn' : undefined;
    const p = this._press({
      entity: src ?? '',
      tap: el.tap === 'auto' ? 'control' : el.tap,
      request: () => ({
        ...this._channelRequest(el.channels, label, el.signals),
        icon: el.icon ?? entityIcon(this.hass!, el.channels[0].climate ?? el.channels[0].current ?? ''),
      }),
    });
    return html`<button
      class="chip"
      style=${worst ? `--chip-color:var(--arc-color-${worst})` : ''}
      title=${label}
      aria-label=${label}
      @pointerdown=${p.down} @pointerup=${p.up} @pointerleave=${p.cancel} @pointercancel=${p.cancel} @click=${p.click}
      @contextmenu=${(e: Event) => e.preventDefault()}
    >
      ${this._icon(src ? hass.states[src] : undefined, el.icon)}${this._badge([
        ...el.channels.flatMap((ch) => [ch.climate, ch.current, ch.target].filter((x): x is string => !!x)),
        ...el.signals,
      ])}<span class="cb">
      ${readings.map(
        (r, i) =>
          html`${i ? html`<span class="sep txt">|</span>` : nothing}<span class="txt dev-${devs[i] === 'neutral' ? 'none' : devs[i]}"
              >${r.unavailable ? '–' : formatTemp(hass, r.current, 0)}</span
            >`,
      )}
      ${activeSignals.map((id) => html`<span class="sig" style="color:var(--arc-color-warn)">${this._icon(hass.states[id])}</span>`)}</span>
    </button>`;
  }

  // ---------- device back side (concept §8) ----------

  private _reasonText(r: HealthReason): string {
    const hass = this.hass!;
    if (r.kind === 'missing') return this._t('health.missing');
    if (r.kind === 'unavailable') return this._t('health.unavailable');
    if (r.kind === 'paused') return this._t('health.paused_long');
    if (r.kind === 'dormant') return this._t('health.dormant');
    if (r.kind === 'problem') return shortName(hass, r.entity);
    if (r.kind === 'update') return r.version ? this._t('health.update_version', { version: r.version }) : this._t('health.update');
    if (r.kind === 'stale') return this._t('health.stale', { ago: this._ago(r.since) });
    if (r.kind === 'flaky')
      return this._t('health.flaky', { outages: r.outages, min: formatNumber(hass, Math.max(1, Math.round(r.downMs / 60_000)), 0) });
    return r.value !== undefined ? this._t('health.battery_value', { value: formatNumber(hass, r.value, 0) }) : this._t('health.battery_low');
  }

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

  private _renderDevice(d: DeviceHealth): TemplateResult {
    const hass = this.hass!;
    const key = d.device?.id ?? d.entities[0];
    const open = this._expanded === key;
    const title = deviceName(d.device) ?? shortName(hass, d.entities[0]);
    const reasons = [...new Set(d.reasons.map((r) => this._reasonText(r)))];
    // paused by hand – also while the device is still online (paused before unplugging)
    const manual = d.entities.some((id) => this._isPaused(id));
    const pausedOffline = d.reasons.some((r) => r.kind === 'paused');
    if (manual && !pausedOffline) reasons.unshift(this._t('health.paused_online'));
    const info = reasons.length
      ? reasons.join(' · ')
      : d.battery?.value !== undefined
        ? this._t('health.battery_value', { value: formatNumber(hass, d.battery.value, 0) })
        : d.device
          ? [d.device.manufacturer, d.device.model].filter(Boolean).join(' ')
          : '';
    const admin = hass.user?.is_admin === true;
    return html`<div class="drow lvl-${d.level} ${open ? 'open' : ''} ${manual ? 'paused' : ''}">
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
            ${reasons.length ? html`<div class="dreason">${reasons.join(' · ')}</div>` : nothing}
            ${d.device ? html`<div class="dline">${deviceLine(d.device)}</div>` : nothing}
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
                  ${this._pauseButton(d.entities[0], d.reasons.some((r) => r.kind === 'paused') || this._isPaused(d.entities[0]))}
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
    if (!m.issues.length) return nothing;
    return html`<details class="issues">
      <summary>${this._t('ui.config_issues')} (${m.issues.length})</summary>
      <ul>
        ${m.issues.map((i) => html`<li><code>${i.path}</code> ${this._t(i.key, i.params)}</li>`)}
      </ul>
    </details>`;
  }
}
