// Room card, layer 1: state, lifecycle, health, view switching and small helpers.
import { LitElement, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import type { HassEntity, HomeAssistant } from '../core/types.js';
import { watchedEntitiesChanged } from '../core/watch.js';
import { entityName, isUnavailable } from '../core/format.js';
import { copyText } from '../core/clipboard.js';
import { learnDevice, limitLookup } from '../core/learn.js';
import type { Badge } from '../core/badges.js';
import { deviceHealth, healthIndex, healthWatchIds, type DeviceHealth, type HealthIndex } from '../core/health.js';
import { num } from '../core/channel.js';
import { DUTY_COLOR, isDutyCycle, resolveColor, type ColorRule } from '../core/color.js';
import { domainOf } from '../core/actions.js';
import { ArcDetailSheet } from '../sheet/detail-sheet.js';
import { entityIcon } from '../core/icons.js';
import { isPaused, pausedEntities, pauseTarget, setPaused } from '../core/pause.js';
import { LINK_STATES } from '../core/history.js';
import type { ControlSpec } from '../sheet/types.js';
import { onViewMode, readViewMode, setViewMode } from '../core/view-mode.js';
import { flakyLevel, linkStats, type LinkSource } from '../core/link-quality.js';
import { safetyKind, type SafetyAlarm } from '../core/safety.js';
import { normalizeRoomCardConfig } from '../core/config/normalize.js';
import { watchedEntityIds } from '../core/config/entities.js';
import { OUTDOOR_PLACEHOLDER, type HeaderValue, type OutdoorPart, type RoomCardModel, type View, type ValueElement } from '../core/config/types.js';
import { findOutdoor } from '../core/comfort.js';
import { localize } from '../i18n/index.js';
import { cardStyles } from '../styles.js';
import { LINK_OFF, SAFETY_COLOR, FLIP_MS } from './room-card-util.js';

export class RoomCardBase extends LitElement {
  static styles = cardStyles;

  static properties = {
    hass: { attribute: false },
    _model: { state: true },
    _view: { state: true },
    _expanded: { state: true },
    _copied: { state: true },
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
  /** radial: overflow ("+n") opened */
  declare _more: boolean;
  /** back side: the folded "n devices fine" line is open */
  declare _showFine: boolean;
  /** bumped when learned limits arrive → re-render */
  declare _learnTick?: number;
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
    this._watched = new Set([...this._cardIds, ...healthWatchIds(this._cardIds, hass.entities, this._batteries)]);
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

  protected _health(): DeviceHealth[] {
    const hass = this.hass!;
    const flaky = this._flaky();
    return deviceHealth(this._cardIds, hass.states, hass.entities, hass.devices, this._batteries, {
      paused: this._paused(),
      staleHours: this._model!.staleHours,
      limitFor: limitLookup(this._learnQueue),
      flaky: (dev) => flaky.get(dev),
      dormant: this._dormant(),
    });
  }

  /**
   * Connection quality of the card's devices over 24 h: per device its connection entity (router tracker,
   * link state, connectivity sensor – the device's own before a cloud link), else the reachability of one of
   * its entities. Loaded from the HA history at most once an hour.
   */
  protected _flaky(): Map<string, { entity: string; outages: number; downMs: number; level: 'warn' | 'crit' }> {
    const hass = this.hass!;
    const sources = new Map<string, LinkSource>();
    for (const id of this._cardIds) {
      const dev = hass.entities?.[id]?.device_id;
      if (!dev || sources.has(dev)) continue;
      const own = this._linkOf(dev);
      sources.set(dev, own ? { entity: own, reach: false } : { entity: id, reach: true });
    }
    const out = new Map<string, { entity: string; outages: number; downMs: number; level: 'warn' | 'crit' }>();
    if (!sources.size) return out;
    const stats = linkStats(hass, [...sources.values()], () => (this._learnTick = (this._learnTick ?? 0) + 1));
    for (const [dev, src] of sources) {
      const st = stats.get(src.entity);
      const level = flakyLevel(st);
      if (st && level !== 'ok') out.set(dev, { entity: src.entity, outages: st.outages, downMs: st.downMs, level });
    }
    return out;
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
  /** entity → small badge for device events (update, battery, problem sensor), rebuilt each render */
  protected _badges: Map<string, Badge> = new Map();

  protected _badge(entities: string[]): TemplateResult | typeof nothing {
    let best: Badge | undefined;
    for (const id of entities) {
      const b = this._badges.get(id);
      if (b && (!best || b.rank > best.rank)) best = b;
    }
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
   * outage is a problem again. "After" = its state changed later than the device registry entry.
   */
  protected _autoResume(): void {
    const hass = this.hass;
    if (!hass || hass.user?.is_admin !== true) return;
    const done = new Set<string>();
    for (const id of this._cardIds) {
      if (!this._isPaused(id)) continue;
      const st = hass.states[id];
      if (!st || isUnavailable(st)) continue;
      const target = pauseTarget(id, hass.entities);
      const key = target.deviceId ?? target.entityId!;
      if (done.has(key)) continue;
      const since = target.deviceId ? hass.devices?.[target.deviceId]?.modified_at : hass.entities?.[id]?.modified_at;
      const pausedAt = typeof since === 'number' ? since * 1000 : typeof since === 'string' ? Date.parse(since) : NaN;
      const back = Date.parse(st.last_changed);
      if (Number.isNaN(pausedAt) || Number.isNaN(back) || back <= pausedAt) continue;
      done.add(key);
      void this._togglePause(id, false);
    }
  }

  /** devices that got quiet and need their usual reporting gap learned (one history request each) */
  protected _learnQueue = new Set<string>();

  protected updated(changed: PropertyValues): void {
    super.updated?.(changed);
    if (changed.has('hass')) this._autoResume();
    if (this._learnQueue.size && this.hass) {
      const hass = this.hass;
      const base = this._model!.staleHours * 3600_000;
      const devices = [...this._learnQueue];
      this._learnQueue.clear();
      void Promise.all(
        devices.map((dev) => {
          const ids = (this._batteries.all.get(dev) ?? []).filter((id) => !hass.entities?.[id]?.hidden && hass.states[id]);
          return learnDevice(hass, dev, ids, base);
        }),
      ).then(() => (this._learnTick = (this._learnTick ?? 0) + 1));
    }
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
    if (changed.has('_view') || changed.has('_expanded') || changed.has('_copied') || changed.has('_more') || changed.has('_showFine') || changed.has('_learnTick') || changed.has('_overview') || changed.has('_armed')) return true;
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
    return localize(this.hass?.locale?.language ?? this.hass?.language, key, params);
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
    if (['light', 'switch', 'fan', 'input_boolean', 'siren', 'humidifier'].includes(d)) return { kind: 'toggle', entity };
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

  /** an element's colour: its per-state look first, then its colour rule */
  protected _elColor(el: ValueElement, s: HassEntity): string | undefined {
    return el.states?.[s.state]?.color ?? this._ruleColor(this._colorRule(el), s, el.attribute);
  }

  /** connection entity of a device: router tracker, link state, connectivity sensor – its own before a cloud link */
  protected _linkOf(dev: string): string | undefined {
    const hass = this.hass!;
    const own = this._model?.link;
    if (own && hass.entities?.[own]?.device_id === dev) return own;
    const links = (this._batteries.all.get(dev) ?? []).filter((e) => !hass.entities?.[e]?.hidden && this._isLink(e));
    return links.find((e) => !/cloud/i.test(e)) ?? links[0];
  }

  /** signal strength (RSSI) of a radio device – shown as reachability, a dBm curve says little */
  protected _isSignal(entity: string, attribute?: string): boolean {
    if (attribute) return /rssi|signal/i.test(attribute);
    const a = this.hass!.states[entity]?.attributes;
    return a?.device_class === 'signal_strength' || a?.unit_of_measurement === 'dBm' || /rssi/i.test(entity);
  }

  /** a connection state (router-tracked device, connectivity sensor, connected/disconnected enum): uptime plot */
  protected _isLink(entity: string): boolean {
    const s = this.hass!.states[entity];
    if (!s) return false;
    if (entity === this._model?.link) return true;
    const d = entity.split('.')[0];
    if (d === 'device_tracker') return s.attributes.source_type === 'router';
    if (d === 'binary_sensor') return s.attributes.device_class === 'connectivity';
    const opts = s.attributes.options;
    return LINK_STATES.has(s.state) || (Array.isArray(opts) && opts.includes('connected'));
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

  /** "vor 2 Tagen" – relative to now, in the user's language */
  protected _ago(t: number): string {
    const min = Math.round((t - Date.now()) / 60000);
    try {
      const rtf = new Intl.RelativeTimeFormat(this.hass?.locale?.language ?? this.hass?.language, { numeric: 'auto' });
      if (Math.abs(min) < 60) return rtf.format(min, 'minute');
      if (Math.abs(min) < 48 * 60) return rtf.format(Math.round(min / 60), 'hour');
      return rtf.format(Math.round(min / 1440), 'day');
    } catch {
      return new Date(t).toLocaleString();
    }
  }
}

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
