import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { AnotherRoomCard } from './room-card.js';
import { FatalConfigError } from '../core/config/types.js';
import { deviceInfo, primaryEntities, resolveDeviceId, type InfoItem } from '../core/device.js';
import { deviceName } from '../core/devices.js';
import { formatAttribute, formatState, isUnavailable } from '../core/format.js';
import { localize } from '../i18n/index.js';
import { EDITOR_TAG, ensureHaForm, type NotAnotherRoomCardEditor } from '../editor/editor.js';
import type { HomeAssistant } from '../core/types.js';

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

  /** under the values: the room card's insight (if any) plus model, firmware and configured entities */
  protected _insightLine(): TemplateResult | typeof nothing {
    const base = super._insightLine();
    const hass = this.hass;
    const raw = this._raw;
    if (!hass || !raw || raw.info === false) return base;
    const items = (Array.isArray(raw.info) ? raw.info : DEFAULT_INFO) as InfoItem[];
    const dev = this._deviceId ? hass.devices?.[this._deviceId] : undefined;
    const t = (k: string, p?: Record<string, string | number>): string => localize(hass.locale?.language ?? hass.language, k, p);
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
