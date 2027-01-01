// Room card, layer 1: state, lifecycle, health, view switching and small helpers.
import { LitElement, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import type { HassEntity, HomeAssistant } from '../core/types.js';
import { watchedEntitiesChanged } from '../core/watch.js';
import { entityName, isOffline, isUnavailable, tempUnit } from '../core/format.js';
import { reasonLine, reasonText, type Reason } from '../core/reason.js';
import { reasonContext, type CardWords } from '../core/reason-context.js';
import { copyText } from '../core/clipboard.js';
import { learnDevice, limitLookup } from '../core/learn.js';
import type { Badge } from '../core/badges.js';
import { deviceHealth, healthIndex, healthWatchIds, type DeviceHealth, type HealthIndex } from '../core/health.js';
import { deviation, deviationReason, isActiveState, num, readChannel, type ChannelReading } from '../core/channel.js';
import { temperatureSettings, type TempSettings } from '../core/temp-config.js';
import { DUTY_COLOR, colorReason, explainColor, isDutyCycle, resolveColor, type ColorRule } from '../core/color.js';
import { TOGGLE, domainOf } from '../core/actions.js';
import { ArcDetailSheet } from '../sheet/detail-sheet.js';
import { entityIcon } from '../core/icons.js';
import { isConnection } from '../core/devices.js';
import { isPaused, pausedEntities, pauseTarget, setPaused } from '../core/pause.js';
import type { ControlSpec } from '../sheet/types.js';
import { onViewMode, readViewMode, setViewMode } from '../core/view-mode.js';
import { flakyLevel, linkStats, type LinkSource } from '../core/link-quality.js';
import { safetyKind, type SafetyAlarm } from '../core/safety.js';
import { normalizeRoomCardConfig } from '../core/config/normalize.js';
import { watchedEntityIds } from '../core/config/entities.js';
import { OUTDOOR_PLACEHOLDER, type Channel, type ChannelsElement, type ConfigIssue, type ElementModel, type HeaderValue, type OutdoorPart, type RoomCardModel, type View, type ValueElement } from '../core/config/types.js';
import { findOutdoor } from '../core/comfort.js';
import { inPast } from '../core/clock.js';
import { localize } from '../i18n/index.js';
import { cardStyles } from '../styles.js';
import { LINK_OFF, SAFETY_COLOR, FLIP_MS } from './room-card-util.js';
import { languageOf } from '../core/day.js';

/** what is "on" when it is open */
const OPENINGS = new Set(['door', 'window', 'opening', 'garage_door', 'garage', 'gate']);

export class RoomCardBase extends LitElement {
  static styles = cardStyles;

  static properties = {
    hass: { attribute: false },
    _model: { state: true },
    _view: { state: true },
    _expanded: { state: true },
    _copied: { state: true },
    _exported: { state: true },
    _more: { state: true },
    _showFine: { state: true },
    _learnTick: { state: true },
    _overview: { state: true },
    _armed: { state: true },
  };

  declare hass?: HomeAssistant;
  declare _model?: RoomCardModel;
  declare _view: View;
  /** overview: only circles with a problem (switched for all cards of the page by tapping a room icon) */
  declare _overview?: boolean;
  /** element waiting for its confirming second tap */
  declare _armed?: string;
  protected _armTimer?: number;
  protected _unView?: () => void;
  declare _expanded?: string;
  declare _copied?: string;
  /** feedback after the diagnostic export (B3) */
  declare _exported?: string;
  /** radial: overflow ("+n") opened */
  declare _more: boolean;
  /** back side: the folded "n devices fine" line is open */
  declare _showFine: boolean;
  /** bumped when learned limits arrive → re-render */
  declare _learnTick?: number;

  /** something loaded in the background (history, forecast, learned limits): render again – bound, so it can be passed on */
  protected _tick = (): void => {
    this._learnTick = (this._learnTick ?? 0) + 1;
    this.onLoaded?.();
  };
  /** asked without a screen (#234): what it says may have changed, because something was loaded */
  onLoaded?: () => void;
  /** entities the card shows (config) */
  protected _cardIds: string[] = [];
  /** config entities + device batteries → shouldUpdate */
  protected _watched: Set<string> = new Set();
  protected _regEntities?: HomeAssistant['entities'];
  protected _batteries: HealthIndex = { batteries: new Map(), problems: new Map(), updates: new Map(), all: new Map() };
  protected _flipping = false;
  protected _lockHeight?: number;
  /** the card's surface class: theme, or solid when the system asks for less transparency */
  protected _surface: 'theme' | 'solid' = 'theme';
  protected _sheet?: ArcDetailSheet;
  protected _pressTimer?: number;
  protected _longFired = false;

  constructor() {
    super();
    this._view = 'values';
    this._more = false;
    this._showFine = false;
  }

  setConfig(config: unknown): void {
    this._rawConfig = config;
    this._model = normalizeRoomCardConfig(config);
    this._overview = readViewMode(this._model.display) === 'overview';
    // unresolved `outdoor:` placeholders are no devices – they join once the real source is known
    const placeholders = new Set(Object.values(OUTDOOR_PLACEHOLDER));
    this._cardIds = [...watchedEntityIds(this._model)].filter((id) => !placeholders.has(id));
    this._regEntities = undefined; // rebuild battery index + watch set
    this._watched = new Set(this._cardIds);
    this._view = this._model.view;
    this._lockHeight = undefined;
  }

  // ---------- view: values ↔ devices (concept §8) ----------

  /** registries change rarely: rebuild the battery index only when the registry object changes */
  protected _syncRegistry(): boolean {
    const hass = this.hass;
    if (!hass || hass.entities === this._regEntities) return false;
    this._regEntities = hass.entities;
    this._batteries = healthIndex(hass.entities, hass.states);
    this._watched = new Set([...this._cardIds, ...healthWatchIds(this._cardIds, hass.entities, this._batteries, hass.devices)]);
    // the devices' connection entities (router tracker …): "disconnected" re-renders the card too (#207)
    for (const id of this._cardIds) {
      const dev = hass.entities?.[id]?.device_id;
      const link = dev ? this._linkOf(dev) : undefined;
      if (link) this._watched.add(link);
    }
    return true;
  }

  /** entities of the explicit link's device while the link is switched off (WLAN disabled → no clients) */
  protected _dormant(): Set<string> {
    const hass = this.hass!;
    const link = this._model?.link;
    const st = link ? hass.states[link]?.state : undefined;
    if (!link || st === undefined || !LINK_OFF.has(st)) return new Set();
    const dev = hass.entities?.[link]?.device_id;
    return new Set(dev ? (this._batteries.all.get(dev) ?? []).filter((e) => e !== link) : []);
  }

  /** health of the card's devices (or of these entities' devices – the detail sheet's footer says the same, #207) */
  protected _health(ids: string[] = this._cardIds, o: { ignorePause?: boolean } = {}): DeviceHealth[] {
    const hass = this.hass!;
    const flaky = this._flaky();
    // a link that stands for another device (router entry of a cloud device, #212) is that device's connection –
    // not a device of its own on the back side
    const serving = new Map([...this._deviceLinks()].map(([dev, link]) => [link, dev]));
    ids = ids.filter((id) => {
      const dev = serving.get(id);
      return !dev || dev === hass.entities?.[id]?.device_id;
    });
    const out = deviceHealth(ids, hass.states, hass.entities, hass.devices, this._batteries, {
      // without the pause: what the back side would say once it is lifted (automatic play, #222)
      paused: o.ignorePause ? new Set<string>() : this._paused(),
      staleHours: this._model!.staleHours,
      limitFor: limitLookup(this._learnQueue),
      flaky: (dev) => flaky.get(dev),
      dormant: this._dormant(),
      linkOf: (dev) => this._linkOf(dev),
    });
    // official warnings down: the outdoor card's own limits stand in (#198) – the back side says so (#209)
    const warnings = new Set(this._model!.warnings);
    if (warnings.size)
      for (const d of out)
        d.reasons = d.reasons.map((r) => (r.code === 'device.service_down' && r.entity && warnings.has(r.entity) ? { ...r, values: { ...r.values, own_limits: 1 } } : r));
    return out;
  }

  /**
   * Connection quality of the card's devices over 24 h: per device its connection entity (router tracker,
   * link state, connectivity sensor – the device's own before a cloud link), else the reachability of one of
   * its entities. Loaded from the HA history at most once an hour.
   */
  protected _flaky(): Map<string, { entity: string; outages: number; downMs: number; level: 'warn' | 'crit' }> {
    // looking back, every single outage is listed: "unstable" would only repeat them
    if (inPast()) return new Map();
    const sources = this._linkSources();
    const out = new Map<string, { entity: string; outages: number; downMs: number; level: 'warn' | 'crit' }>();
    if (!sources.size) return out;
    const stats = linkStats(this.hass!, [...sources.values()], this._tick);
    for (const [dev, src] of sources) {
      const st = stats.get(src.entity);
      const level = flakyLevel(st);
      if (st && level !== 'ok') out.set(dev, { entity: src.entity, outages: st.outages, downMs: st.downMs, level });
    }
    return out;
  }

  /** per device of the card: where its connection is measured */
  protected _linkSources(): Map<string, LinkSource> {
    const hass = this.hass!;
    const sources = new Map<string, LinkSource>();
    for (const id of this._cardIds) {
      const dev = hass.entities?.[id]?.device_id;
      if (!dev || sources.has(dev)) continue;
      const own = this._linkOf(dev);
      sources.set(dev, own ? { entity: own, reach: false } : { entity: id, reach: true });
    }
    return sources;
  }

  /** entities paused by the user (HA label "Erwartet offline" on device or entity) */
  protected _paused(): Set<string> {
    const hass = this.hass!;
    return pausedEntities(this._cardIds, hass.entities, hass.devices);
  }

  protected _isPaused(entity: string): boolean {
    return isPaused(entity, this.hass?.entities, this.hass?.devices);
  }

  protected _pausing = new Set<string>();
  /** active safety alarms (smoke, CO, gas, water), most severe first, rebuilt each render */
  protected _alarms: SafetyAlarm[] = [];
  /** presence sensor that is on (someone in the room), rebuilt each render */
  protected _occupied?: string;
  /** the configuration as the user wrote it – for the diagnostic export (B3) */
  protected _rawConfig?: unknown;
  /** while collecting for the diagnostic export: every reason the card states (B3); undefined otherwise */
  protected _collect?: Reason[];

  /** the configuration the export carries – the device card hands in its own (B3) */
  protected _exportConfig(): unknown {
    return this._rawConfig;
  }

  /** note what the card says – only while collecting, free otherwise */
  protected _note(rs: Reason | Reason[]): void {
    if (this._collect) this._collect.push(...(Array.isArray(rs) ? rs : [rs]));
  }

  /** entity → small badge for device events (update, battery, problem sensor), rebuilt each render */
  protected _badges: Map<string, Badge> = new Map();

  /** the most important badge among these entities */
  protected _bestBadge(entities: string[]): Badge | undefined {
    let best: Badge | undefined;
    for (const id of entities) {
      const b = this._badges.get(id);
      if (b && (!best || b.rank > best.rank)) best = b;
    }
    return best;
  }

  /** a device warning or error on these entities (battery, connection, problem, stale) – not update or pause */
  protected _attention(entities: string[]): boolean {
    const t = this._bestBadge(entities)?.tone;
    return t === 'warn' || t === 'crit';
  }

  protected _badge(entities: string[]): TemplateResult | typeof nothing {
    const best = this._bestBadge(entities);
    if (!best) return nothing;
    return best.icon
      ? html`<span class="badge ${best.tone}" title=${best.title}><ha-icon .icon=${best.icon}></ha-icon></span>`
      : html`<span class="badge dot ${best.tone}" title=${best.title}></span>`;
  }

  /** pause / resume a device (or entity) – admins only, the label lives in Home Assistant */
  protected async _togglePause(entity: string, pause: boolean): Promise<void> {
    const hass = this.hass;
    if (!hass || hass.user?.is_admin !== true) return;
    const target = pauseTarget(entity, hass.entities);
    const key = target.deviceId ?? target.entityId ?? entity;
    if (this._pausing.has(key)) return;
    this._pausing.add(key);
    try {
      await setPaused(hass, target, pause, this._t('health.pause_label'));
    } catch {
      /* no permission or HA too old – nothing changes, the button stays as it was */
    } finally {
      this._pausing.delete(key);
    }
  }

  /**
   * Automatic play: a paused device that reports again after the pause was set is resumed – so the next
   * outage is a problem again. "After" = its state changed later than the device registry entry. And it must really
   * be back (#222): the back side, without the pause, shows no outage – after an HA restart every state is fresh, but
   * a NAS whose router tracker says "away" is still away. One verdict for "gone" and "back": the back side's.
   */
  protected _autoResume(): void {
    const hass = this.hass;
    if (!hass || hass.user?.is_admin !== true) return;
    const done = new Set<string>();
    for (const id of this._cardIds) {
      if (!this._isPaused(id)) continue;
      const st = hass.states[id];
      // back = reachable again; `unknown` counts, like on the back side (#218)
      if (!st || isOffline(st)) continue;
      const target = pauseTarget(id, hass.entities);
      const key = target.deviceId ?? target.entityId!;
      if (done.has(key)) continue;
      const since = target.deviceId ? hass.devices?.[target.deviceId]?.modified_at : hass.entities?.[id]?.modified_at;
      const pausedAt = typeof since === 'number' ? since * 1000 : typeof since === 'string' ? Date.parse(since) : NaN;
      const back = Date.parse(st.last_changed);
      if (Number.isNaN(pausedAt) || Number.isNaN(back) || back <= pausedAt) continue;
      const ids = target.deviceId ? this._cardIds.filter((e) => hass.entities?.[e]?.device_id === target.deviceId) : [id];
      if (this._health(ids, { ignorePause: true }).some((d) => d.reasons.some((r) => OUTAGE_CODES.has(r.code)))) continue;
      done.add(key);
      void this._togglePause(id, false);
    }
  }

  /** devices that got quiet and need their usual reporting gap learned (one history request each) */
  protected _learnQueue = new Set<string>();

  protected updated(changed: PropertyValues): void {
    super.updated?.(changed);
    if (changed.has('hass')) this._autoResume();
    if (this._learnQueue.size && this.hass) void this._learn().then(this._tick);
  }

  protected async _learn(): Promise<void> {
    const hass = this.hass!;
    const base = this._model!.staleHours * 3600_000;
    const devices = [...this._learnQueue];
    this._learnQueue.clear();
    await Promise.all(
      devices.map((dev) => {
        const ids = (this._batteries.all.get(dev) ?? []).filter((id) => !hass.entities?.[id]?.hidden && hass.states[id]);
        return learnDevice(hass, dev, ids, base);
      }),
    );
  }

  protected async _flip(): Promise<void> {
    if (this._flipping) return;
    const next: View = this._view === 'values' ? 'devices' : 'values';
    const card = this.renderRoot.querySelector('.face, ha-card') as HTMLElement | null;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // keep the card's height while showing devices – no layout jump, long lists scroll inside
    if (next === 'devices') this._lockHeight = card?.offsetHeight || undefined;
    const swap = async (): Promise<void> => {
      this._view = next;
      if (next === 'values') this._expanded = undefined;
      if (next === 'values') this._lockHeight = undefined;
      await this.updateComplete;
    };
    this._flipping = true;
    try {
      if (!card || typeof card.animate !== 'function') {
        await swap();
      } else if (reduced) {
        await card.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'ease-in' }).finished;
        await swap();
        await card.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' }).finished;
      } else {
        // 3D flip in two halves: content is swapped at 90° (edge-on) – one face rendered at a time,
        // no backface tricks, no mirrored content (concept §5.5)
        const half = FLIP_MS / 2;
        const dir = next === 'devices' ? 1 : -1;
        await card.animate(
          [{ transform: 'perspective(900px) rotateY(0deg)' }, { transform: `perspective(900px) rotateY(${90 * dir}deg)` }],
          { duration: half, easing: 'cubic-bezier(.4,0,1,1)' },
        ).finished;
        await swap();
        await card.animate(
          [{ transform: `perspective(900px) rotateY(${-90 * dir}deg)` }, { transform: 'perspective(900px) rotateY(0deg)' }],
          { duration: half, easing: 'cubic-bezier(0,0,.2,1)' },
        ).finished;
      }
    } catch {
      if (this._view !== next) await swap();
    } finally {
      this._flipping = false;
    }
  }

  connectedCallback(): void {
    super.connectedCallback();
    this._resolveSurface();
    this._unView = onViewMode((mode) => (this._overview = mode === 'overview'));
    if (this._model) this._overview = readViewMode(this._model.display) === 'overview';
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this._unView?.();
    this._unView = undefined;
  }

  /** tap on the room icon: overview ⇄ details, for every card of this page */
  protected _toggleView(e: Event): void {
    // the flip button and the presence mark sit on the icon – they keep their own meaning
    if (e.composedPath().some((n) => n instanceof Element && n.matches('.flip, .occ, .core-vals, .hv'))) return;
    setViewMode(this._overview ? 'details' : 'overview');
  }

  protected shouldUpdate(changed: PropertyValues): boolean {
    if (changed.has('_model')) {
      this._resolveSurface();
      this._syncRegistry();
      this._resolveOutdoor();
      return true;
    }
    if (changed.has('_view') || changed.has('_expanded') || changed.has('_copied') || changed.has('_exported') || changed.has('_more') || changed.has('_showFine') || changed.has('_learnTick') || changed.has('_overview') || changed.has('_armed')) return true;
    if (changed.has('hass')) {
      // keep an open detail sheet live (it shows the same entities)
      if (this._sheet?.isOpen && this.hass) this._sheet.hass = this.hass;
      const resolved = this._resolveOutdoor();
      if (this._syncRegistry() || resolved) return true;
      // labels (pause) live on devices – a device registry change re-renders too
      if ((changed.get('hass') as HomeAssistant | undefined)?.devices !== this.hass?.devices) return true;
      return watchedEntitiesChanged(changed.get('hass') as HomeAssistant | undefined, this.hass, this._watched);
    }
    return false;
  }

  /**
   * `outdoor:` header values: find the card's outdoor source once (explicit `outdoor:` or the weather entity)
   * and turn the placeholder into the real entity/attribute. Until then the value shows as missing.
   */
  protected _resolveOutdoor(): boolean {
    const m = this._model;
    const hass = this.hass;
    if (!m || !hass) return false;
    const open = m.header.filter((h): h is HeaderValue => h.kind === 'value' && !!h.outdoor && h.entity === OUTDOOR_PLACEHOLDER[h.outdoor]);
    if (!open.length || m.outdoor === false) return false;
    const src = m.outdoor ?? findOutdoor(hass.states)?.entity;
    if (!src || !hass.states[src]) return false;
    let found = false;
    for (const h of open) {
      const ref = outdoorRef(hass, src, h.outdoor!);
      if (!ref) continue;
      h.entity = ref.entity;
      h.attribute = ref.attribute;
      if (!this._cardIds.includes(ref.entity)) this._cardIds.push(ref.entity);
      this._watched.add(ref.entity);
      found = true;
    }
    return found;
  }

  /**
   * surface: auto → never adds its own blur (concept §5.2, performance):
   * the theme's glass is used when present; reduced transparency → solid.
   */
  protected _resolveSurface(): void {
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-transparency: reduce)').matches;
    this._surface = reduced ? 'solid' : 'theme';
  }

  protected _t(key: string, params?: Record<string, string | number>): string {
    return localize(languageOf(this.hass), key, params);
  }

  protected _cardName(): string {
    const m = this._model!;
    const area = m.area ? this.hass?.areas?.[m.area] : undefined;
    return (m.name ?? area?.name ?? m.area ?? '').trim();
  }

  protected _controlFor(entity: string): ControlSpec | undefined {
    const d = domainOf(entity);
    if (d === 'climate') return { kind: 'climate', entity };
    if (d === 'image') return { kind: 'image', entity };
    if (d === 'cover') return { kind: 'cover', entity };
    if (d === 'number' || d === 'input_number') return { kind: 'number', entity };
    if (d === 'select' || d === 'input_select') return { kind: 'select', entity };
    if (TOGGLE.has(d)) return { kind: 'toggle', entity };
    return undefined;
  }

  protected _full(entity: string): string {
    return entityName(this.hass?.states[entity], entity);
  }

  /** colour rule of an element: its own, else a built-in one (duty cycle: amber from 80 %, red at 100 %; safety: red on alarm) */
  protected _colorRule(el: { entity: string; attribute?: string; color?: ColorRule }): ColorRule | undefined {
    if (el.color) return el.color;
    if (isDutyCycle(el.entity, el.attribute)) return DUTY_COLOR;
    return !el.attribute && safetyKind(this.hass?.states[el.entity]) ? SAFETY_COLOR : undefined;
  }

  /** colour of a rule – judged on the entity itself, or on the rule's own `entity` (operating mode …) */
  protected _ruleColor(rule: ColorRule | undefined, s: HassEntity, attribute?: string): string | undefined {
    if (!rule) return undefined;
    const src = rule.entity ? this.hass!.states[rule.entity] : s;
    if (!src || (rule.entity && isUnavailable(src))) return undefined;
    return resolveColor(rule, src.state, num(rule.entity ? src.state : attribute ? s.attributes[attribute] : s.state));
  }

  /**
   * The sentence behind a yellow or red value (C1): an element's per-state look, its own colour rule or the built-in
   * duty-cycle budget. Safety colours have their own reason (safety.*), other colours are information – undefined.
   */
  protected _valueReason(
    x: { entity: string; attribute?: string; unit?: string; states?: ValueElement['states'] },
    rule: ColorRule | undefined,
    s: HassEntity,
  ): Reason | undefined {
    const look = x.states?.[s.state]?.color;
    if (look) return colorReason({ color: look, how: 'state' }, { entity: x.entity, state: s.state });
    if (!rule || rule === SAFETY_COLOR) return undefined;
    const src = rule.entity ? this.hass!.states[rule.entity] : s;
    if (!src || (rule.entity && isUnavailable(src))) return undefined;
    const value = num(rule.entity ? src.state : x.attribute ? s.attributes[x.attribute] : s.state);
    const unit = rule.entity ? src.attributes.unit_of_measurement : (x.unit ?? (x.attribute ? undefined : s.attributes.unit_of_measurement));
    return colorReason(explainColor(rule, src.state, value), {
      entity: x.entity,
      state: src.state,
      value,
      unit: typeof unit === 'string' ? unit : undefined,
      source: rule.entity,
      duty: rule === DUTY_COLOR,
    });
  }

  /** heating limit and comfort range in °C – the YAML numbers are in HA's unit (#202) */
  protected _tempSettings(): TempSettings {
    return temperatureSettings(this._model!, tempUnit(this.hass!));
  }

  /** actual and target of a channel in the unit HA shows – thermostats in the system's unit (#202) */
  protected _readChannel(ch: Channel): ChannelReading {
    return readChannel(this.hass!.states, ch, tempUnit(this.hass!));
  }

  /** yellow/red channels (limit semantics, e.g. a fridge zone too warm) and active signals of a channel element (C1) */
  protected _channelReasons(el: ChannelsElement): Reason[] {
    const states = this.hass!.states;
    const out: Reason[] = [];
    for (const ch of el.channels) {
      const r = this._readChannel(ch);
      const src = r.sourceId ?? ch.climate ?? ch.current;
      const why = src ? deviationReason(r, deviation(r, el.semantics, el.tolerance, 1), src, el.channels.length === 1 ? el.name : undefined) : undefined;
      if (why) out.push(why);
    }
    for (const id of el.signals) {
      const s = states[id];
      if (s && isActiveState(s.state)) out.push({ code: 'signal.on', severity: 'warn', entity: id, values: { state: s.state, ...(OPENINGS.has(String(s.attributes.device_class)) ? { open: 1 } : {}) } });
    }
    return out;
  }

  /** an element's colour: its per-state look first, then its colour rule */
  protected _elColor(el: ValueElement, s: HassEntity): string | undefined {
    return el.states?.[s.state]?.color ?? this._ruleColor(this._colorRule(el), s, el.attribute);
  }

  /** asked without a screen: the connection entity per device (#234) */
  protected _links?: Map<string, string | undefined>;

  /**
   * connection entity of a device: a configured `link` first (#212 – an element's for its device, the card's), then
   * its own router tracker, link state or connectivity sensor – its own before a cloud link
   */
  protected _linkOf(dev: string): string | undefined {
    // replay: which entity is the connection does not change – as `prepare()` found it with today's states
    if (inPast() && this._links) return this._links.get(dev);
    const hass = this.hass!;
    const set = this._deviceLinks().get(dev);
    if (set) return set;
    const links = (this._batteries.all.get(dev) ?? []).filter((e) => !hass.entities?.[e]?.hidden && this._isLink(e));
    return links.find((e) => !/cloud/i.test(e)) ?? links[0];
  }

  /**
   * Configured links per device (#212): an element's `link:` belongs to the element's device – a cloud device
   * (Miele, Tuya, Anker) and its router entry are two devices in HA, the link joins them. The first one wins.
   * Then the card's `link:` for the device it belongs to (`_cardLinkDevice()`).
   */
  protected _deviceLinks(): Map<string, string> {
    const out = new Map<string, string>();
    const hass = this.hass;
    const m = this._model;
    if (!hass || !m) return out;
    for (const el of m.elements) {
      const dev = el.link ? this._elementDevice(el) : undefined;
      if (dev && !out.has(dev)) out.set(dev, el.link!);
    }
    const own = m.link ? this._cardLinkDevice() : undefined;
    if (own && !out.has(own)) out.set(own, m.link!);
    return out;
  }

  /** the device the card's `link:` stands for – on a room card the link's own device (e.g. a WLAN and its switch) */
  protected _cardLinkDevice(): string | undefined {
    const link = this._model?.link;
    return link ? (this.hass?.entities?.[link]?.device_id ?? undefined) : undefined;
  }

  /** the device behind an element (its entity, or its first climate channel) */
  protected _elementDevice(el: ElementModel): string | undefined {
    const id = el.kind === 'value' ? el.entity : (el.channels[0]?.climate ?? el.channels[0]?.current);
    return id ? (this.hass?.entities?.[id]?.device_id ?? undefined) : undefined;
  }

  /** configuration problems that need HA to be checked: units (#202), element links (#212) */
  protected _runtimeIssues(): ConfigIssue[] {
    const hass = this.hass;
    const m = this._model;
    if (!hass || !m) return [];
    const out = [...this._tempSettings().issues];
    const seen = new Map<string, string>();
    m.elements.forEach((el, i) => {
      if (!el.link) return;
      const path = `elements[${i}].link`;
      if (!hass.states[el.link]) out.push({ path, key: 'config.link_missing', params: { entity: el.link } });
      else if (!this._isConnection(el.link)) out.push({ path, key: 'config.link_not_connection' });
      const dev = this._elementDevice(el);
      if (dev && seen.has(dev) && seen.get(dev) !== el.link) out.push({ path, key: 'config.link_twice' });
      else if (dev) seen.set(dev, el.link);
    });
    return out;
  }

  /** signal strength (RSSI) of a radio device – shown as reachability, a dBm curve says little */
  protected _isSignal(entity: string, attribute?: string): boolean {
    if (attribute) return /rssi|signal/i.test(attribute);
    const a = this.hass!.states[entity]?.attributes;
    return a?.device_class === 'signal_strength' || a?.unit_of_measurement === 'dBm' || /rssi/i.test(entity);
  }

  /** a connection state (router-tracked device, connectivity sensor, connected/disconnected enum): uptime plot */
  protected _isLink(entity: string): boolean {
    if (!this.hass!.states[entity]) return false;
    if (entity === this._model?.link || this._model?.elements.some((el) => el.link === entity)) return true;
    return this._isConnection(entity);
  }

  /** by its nature a connection: router tracker, connectivity sensor, a connected/disconnected state */
  protected _isConnection(entity: string): boolean {
    const s = this.hass!.states[entity];
    return !!s && isConnection(entity, s);
  }

  protected _iconFor(entity: string, attribute?: string): string {
    return entityIcon(this.hass!, entity, attribute);
  }

  protected _roomIcon(): string | undefined {
    const m = this._model!;
    return m.icon ?? (m.area ? this.hass?.areas?.[m.area]?.icon : undefined) ?? undefined;
  }

  protected async _copy(id: string): Promise<void> {
    this._copied = (await copyText(id, this.renderRoot)) ? id : undefined;
  }

  /** from the detail sheet's device footer: flip to the back side with this device opened */
  protected _showDevice(key: string): void {
    this._expanded = key;
    if (this._view !== 'devices') void this._flip();
  }

  /** the sentence for a reason (B2): back side, traffic light, hints, safety banner … */
  protected _reasonText(r: Reason): string {
    return reasonText(r, reasonContext(this.hass!, (k, p) => this._t(k, p), this._cardWords()));
  }

  /** the short form for the line under the header values (#193) */
  protected _reasonLine(r: Reason): string {
    return reasonLine(r, reasonContext(this.hass!, (k, p) => this._t(k, p), this._cardWords()));
  }

  /** what the card adds to HA's words in its messages: its names, the room's window count (#221) */
  protected _cardWords(): CardWords {
    return { names: this._cardNames(), windows: this._windowCount() };
  }

  /** window contacts of the room (the sheet layer knows them) – unknown here */
  protected _windowCount(): number | undefined {
    return undefined;
  }

  private _namesOf?: RoomCardModel;
  private _names: Map<string, string> = new Map();

  /**
   * The names the user gave entities in this card (#221) – messages speak in the card's words, not HA's:
   * circle, header value, channel, lane, the first one wins. A name given to an attribute (`attribute:`) names
   * that attribute, not the entity – left out.
   */
  protected _cardNames(): ReadonlyMap<string, string> {
    const m = this._model;
    if (!m) return this._names;
    if (this._namesOf === m) return this._names;
    const out = new Map<string, string>();
    const put = (id: string | undefined, name: string | undefined): void => {
      if (id && name && !out.has(id)) out.set(id, name);
    };
    const chan = (ch: Channel, fallback?: string): void => put(ch.climate ?? ch.current, ch.name ?? fallback);
    for (const el of m.elements) {
      if (el.kind === 'value') {
        if (!el.attribute) put(el.entity, el.name);
      } else el.channels.forEach((ch) => chan(ch, el.channels.length === 1 ? el.name : undefined));
    }
    for (const h of m.header) if (h.kind === 'value' && !h.attribute && !h.outdoor) put(h.entity, h.name);
    for (const h of m.header) if (h.kind === 'channel') chan(h.channel);
    for (const h of m.header) if (h.kind === 'value') (h.lanes ?? []).forEach((l) => put(l.entity, l.name));
    this._namesOf = m;
    this._names = out;
    return out;
  }
}

/** what the back side calls an outage – a paused device is back only without one (#222) */
const OUTAGE_CODES = new Set(['device.unavailable', 'device.missing', 'device.disconnected']);

/** where an outdoor part lives: a weather attribute, the sensor itself, or its sibling on the same device */
export function outdoorRef(hass: HomeAssistant, src: string, part: OutdoorPart): { entity: string; attribute?: string } | undefined {
  if (src.startsWith('weather.')) return { entity: src, attribute: part };
  const cls = (id: string) => hass.states[id]?.attributes.device_class;
  if (cls(src) === part) return { entity: src };
  const dev = hass.entities?.[src]?.device_id;
  if (!dev) return undefined;
  const sib = Object.keys(hass.entities ?? {}).find((id) => hass.entities![id].device_id === dev && id.startsWith('sensor.') && cls(id) === part);
  return sib ? { entity: sib } : undefined;
}

/** values from outside (weather or `outdoor:`) are shown plainly – never rated against indoor comfort */
export function isOutdoorValue(h: HeaderValue): boolean {
  return !!h.outdoor || h.entity.startsWith('weather.');
}
