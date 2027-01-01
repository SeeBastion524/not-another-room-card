import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { AnotherRoomCard } from './room-card.js';
import { FatalConfigError, type ConfigIssue } from '../core/config/types.js';
import { deviceInfo, primaryEntities, resolveDeviceId, type InfoItem } from '../core/device.js';
import { deviceName } from '../core/devices.js';
import { formatAttribute, formatState, isUnavailable } from '../core/format.js';
import { localize } from '../i18n/index.js';
import { EDITOR_TAG, type NotAnotherRoomCardEditor } from '../editor/editor.js';
import { ensureHaForm } from '../editor/shared.js';
import type { HomeAssistant } from '../core/types.js';
import type { DeviceHealth } from '../core/health.js';
import { isUpdate, type LineItems, type Reason } from '../core/reason.js';
import { languageOf } from '../core/day.js';

export const DEVICE_CARD_TAG = 'not-another-device-card';

const DEFAULT_INFO = ['model', 'firmware'];

/**
 * Device Card (concept §10): the room card's layout and health for one device. The device is found by
 * `device:` (id) or `entity:` (any of its entities); name, circles (its main entities) and the info line
 * (model, firmware …) come from the registries unless configured. Everything else – radial, halo, back side
 * with health, pause – is the room card's.
 */
export class NotAnotherDeviceCard extends AnotherRoomCard {
  private _raw?: Record<string, unknown>;
  /** registry snapshot the current model was built from */
  private _builtFor?: object;
  private _deviceId?: string;

  static async getConfigElement(): Promise<HTMLElement> {
    await ensureHaForm();
    const el = document.createElement(EDITOR_TAG) as NotAnotherRoomCardEditor;
    el.kind = 'device';
    return el;
  }

  /** a new card starts with any entity that belongs to a device – a suggestion to change */
  static getStubConfig(hass?: HomeAssistant): Record<string, unknown> {
    const e = Object.values(hass?.entities ?? {}).find((x) => x.device_id && !x.hidden && !x.entity_category);
    return e ? { entity: e.entity_id } : { entity: '' };
  }

  setConfig(config: unknown): void {
    if (!config || typeof config !== 'object' || Array.isArray(config)) {
      throw new FatalConfigError('config.not_object', 'Invalid configuration');
    }
    const raw = config as Record<string, unknown>;
    if (typeof raw.device !== 'string' && typeof raw.entity !== 'string') {
      throw new FatalConfigError('config.device_or_entity', 'Either "device" or "entity" is required');
    }
    this._raw = raw;
    this._builtFor = undefined;
    this._deviceId = undefined;
    super.setConfig(this._roomConfig());
  }

  /** the export carries the device card's own configuration, not the room config derived from it (B3) */
  protected _exportConfig(): unknown {
    return this._raw;
  }

  /** the room-card config this device stands for (before the registries are there: name + entity only) */
  private _roomConfig(): Record<string, unknown> {
    const raw = this._raw!;
    const hass = this.hass;
    const dev = this._deviceId ? hass?.devices?.[this._deviceId] : undefined;
    const { device: _d, entity, info: _i, ...rest } = raw;
    const auto = this._deviceId ? primaryEntities(this._deviceId, hass?.entities) : [];
    const elements =
      raw.elements !== undefined || raw.header !== undefined
        ? raw.elements
        : (auto.length ? auto : typeof entity === 'string' ? [entity] : []).map((e) => ({ entity: e }));
    return {
      ...rest,
      name: (typeof raw.name === 'string' && raw.name) || deviceName(dev) || (typeof entity === 'string' ? entity : (raw.device as string)),
      icon: raw.icon ?? (raw.image ? undefined : 'mdi:devices'),
      elements,
    };
  }

  protected shouldUpdate(changed: PropertyValues): boolean {
    const hass = this.hass;
    if (changed.has('hass') && hass && this._raw && hass.entities !== this._builtFor) {
      this._builtFor = hass.entities;
      this._deviceId = resolveDeviceId(this._raw, hass.entities, hass.devices);
      const view = this._view;
      super.setConfig(this._roomConfig());
      this._view = view;
      // health scope: the device's main entities, also when the circles show something else
      if (this._deviceId) {
        for (const id of primaryEntities(this._deviceId, hass.entities)) {
          if (!this._cardIds.includes(id)) this._cardIds.push(id);
        }
        this._watched = new Set(this._cardIds);
      }
    }
    return super.shouldUpdate(changed);
  }

  /**
   * The card's own `link:` must exist (shown on the card and in the editor, #225). Unlike a circle's it may be any
   * entity that switches the device's connection – a WLAN's "enabled" switch, not only a router tracker.
   */
  protected _runtimeIssues(): ConfigIssue[] {
    const out = super._runtimeIssues();
    const link = this._raw?.link;
    if (typeof link === 'string' && link && this.hass && !this.hass.states[link]) out.push({ path: 'link', key: 'config.link_missing', params: { entity: link } });
    return out;
  }

  /** a device by itself: the area it stands in, if Home Assistant knows it (#234) */
  override get place(): string {
    const area = this._deviceId ? this.hass?.devices?.[this._deviceId]?.area_id : undefined;
    return (area ? this.hass?.areas?.[area]?.name : undefined) ?? '';
  }

  override deviceTitle(dev: string): string | undefined {
    return dev === this._deviceId ? this.title : super.deviceTitle(dev);
  }

  /** the card's `link:` stands for its device – also a router tracker of another HA device (cloud integrations, #212) */
  protected _cardLinkDevice(): string | undefined {
    return this._deviceId ?? super._cardLinkDevice();
  }

  /**
   * The device card speaks for one device: header values of other devices (the house demand of an energy
   * system, a cloud "site") get no reachability chart of their own – two unnamed bars would not say whose
   * they are (#219). Its own device keeps one, also when only foreign values are in the header.
   */
  protected _headerReachIds(ids: string[]): string[] {
    const dev = this._deviceId;
    const ents = this.hass?.entities;
    if (!dev || !ents) return ids;
    const own = ids.filter((id) => ents[id]?.device_id === dev);
    return own.length ? own : primaryEntities(dev, ents).slice(0, 1);
  }

  /** the line's items came from the device's state – a tap shows the back side (#210) */
  private _deviceItems = 0;

  /**
   * The line under the values (#210): the device's state, sparingly – red before yellow before advice, one cause one
   * statement (offline swallows battery, problem, silence and updates; a low battery swallows "silent"). Services and
   * paused devices say nothing here. Colour rules of the values stay in the line as before.
   */
  protected _lineItems(): LineItems {
    const base = super._lineItems();
    const m = this._model!;
    this._deviceItems = 0;
    const health = m.hints.includes('health') || m.hints.includes('update') ? this._health() : [];
    const messages = [...base.messages];
    const tips = [...base.tips];
    const updates: string[] = [];
    for (const d of health) {
      if (d.service || d.reasons.some((r) => r.severity === 'paused') || d.entities.some((id) => this._isPaused(id))) continue;
      const items = lineReasons(d);
      if (m.hints.includes('health')) messages.push(...items.filter((r) => r.severity === 'warn' || r.severity === 'crit'));
      if (m.hints.includes('update')) updates.push(...items.filter(isUpdate).map((r) => this._reasonLine(r)));
      this._deviceItems += items.length;
    }
    messages.sort((a, b) => (b.severity === 'crit' ? 1 : 0) - (a.severity === 'crit' ? 1 : 0));
    return { messages, tips: [...tips, ...updates], updates };
  }

  /** a tap on the line: the back side when the device's state is in it, else the detail window */
  protected _onLineTap(messages: Reason[]): void {
    if (this._deviceItems && this._view !== 'devices') void this._flip();
    else super._onLineTap(messages);
  }

  /** a device is no room: no frost, comfort or mould rules for its values (#193) */
  protected _roomRules(): boolean {
    return false;
  }

  /** under the values: the room card's insight (if any) plus model, firmware and configured entities */
  protected _insightLine(): TemplateResult | typeof nothing {
    const base = super._insightLine();
    const hass = this.hass;
    const raw = this._raw;
    if (!hass || !raw || raw.info === false) return base;
    const items = (Array.isArray(raw.info) ? raw.info : DEFAULT_INFO) as InfoItem[];
    const dev = this._deviceId ? hass.devices?.[this._deviceId] : undefined;
    const t = (k: string, p?: Record<string, string | number>): string => localize(languageOf(hass), k, p);
    const parts = deviceInfo(dev, items, (id) => hass.areas?.[id]?.name).map((p) => {
      let text: string;
      if (p.kind === 'text') text = p.key === 'firmware' && !p.icon ? t('device.fw', { value: p.value }) : p.value;
      else {
        const st = hass.states[p.entity];
        text = !st || isUnavailable(st) ? '–' : p.attribute ? formatAttribute(hass, st, p.attribute) : formatState(hass, st);
      }
      return html`<span class="d-part">${p.icon ? html`<ha-icon .icon=${p.icon}></ha-icon>` : nothing}${text}</span>`;
    });
    if (!parts.length) return base;
    return html`${base}<div class="r-insight d-info">${parts.map((p, i) => (i ? html`<span class="sep"> · </span>${p}` : p))}</div>`;
  }
}

/**
 * One cause, one statement (#210): not reachable / disconnected says it all; a low battery explains a silent device.
 * The battery type (Battery Notes) goes with the battery reason.
 */
export function lineReasons(d: DeviceHealth): Reason[] {
  const offline = d.reasons.find((r) => r.code === 'device.unavailable' || r.code === 'device.disconnected' || r.code === 'device.missing');
  if (offline) return [offline];
  const battery = d.reasons.some((r) => r.code === 'device.battery_low' || r.code === 'device.battery_critical');
  return d.reasons
    .filter((r) => !(battery && r.code === 'device.stale'))
    .map((r) => ((r.code === 'device.battery_low' || r.code === 'device.battery_critical') && d.battery?.type ? { ...r, values: { ...r.values, type: d.battery.type } } : r));
}
