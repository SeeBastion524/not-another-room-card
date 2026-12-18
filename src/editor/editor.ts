// GUI editor element: HA's own <ha-form> with the card's form descriptions (form.ts). It shows the defaults
// (a switch that is on unless set must look on) and writes only what differs from them, so the YAML stays as
// short as the user wrote it. Below the card options: header values and elements as lists – add, sort, remove,
// edit one at a time. Keys a form does not know pass through untouched.
import { LitElement, css, html, nothing, type TemplateResult } from 'lit';
import type { HomeAssistant } from '../core/types.js';
import { entityName } from '../core/format.js';
import { localize } from '../i18n/index.js';
import {
  FORM_DEFAULTS,
  cardFrom,
  deviceCardForm,
  isObj,
  itemData,
  itemFrom,
  elementForm,
  headerItemForm,
  roomCardForm,
  yamlItemForm,
  type ConfigForm,
  type ItemForm,
} from './form.js';

export const EDITOR_TAG = 'not-another-room-card-editor';

type Obj = Record<string, unknown>;
type ListKey = 'header' | 'elements';

/** HA loads <ha-form> lazily; a built-in card's editor pulls it in */
export async function ensureHaForm(): Promise<void> {
  if (customElements.get('ha-form')) return;
  try {
    const helpers = await (window as unknown as { loadCardHelpers?: () => Promise<{ createCardElement: (c: object) => HTMLElement }> }).loadCardHelpers?.();
    const card = helpers?.createCardElement({ type: 'entities', entities: [] });
    await (card?.constructor as unknown as { getConfigElement?: () => Promise<unknown> } | undefined)?.getConfigElement?.();
  } catch {
    /* the form shows once HA has loaded it */
  }
}

export class NotAnotherRoomCardEditor extends LitElement {
  static properties = {
    hass: { attribute: false },
    _config: { state: true },
    _open: { state: true },
  };
  declare hass?: HomeAssistant;
  declare _config?: Obj;
  /** the list item being edited, "header:2" */
  declare _open?: string;
  /** room or device card */
  kind: 'room' | 'device' = 'room';
  private _form?: ConfigForm;

  setConfig(config: Obj): void {
    this._config = config;
  }

  private _lang(): string | undefined {
    return this.hass?.locale?.language ?? this.hass?.language;
  }

  private _t(key: string): string {
    return localize(this._lang(), key);
  }

  private _formFor(): ConfigForm {
    return (this._form ??= this.kind === 'device' ? deviceCardForm() : roomCardForm());
  }

  private _emit(next: Obj): void {
    this._config = next;
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: next }, bubbles: true, composed: true }));
  }

  protected render(): TemplateResult | typeof nothing {
    if (!this.hass || !this._config) return nothing;
    const form = this._formFor();
    // what the form shows: the defaults, overlaid by the configuration (arc as text for the dropdown)
    const data: Obj = { ...FORM_DEFAULTS, ...this._config };
    if (data.arc !== undefined) data.arc = String(data.arc);
    // `size: M` is valid YAML – the dropdown knows the small letters (the YAML stays as written until changed)
    if (typeof data.size === 'string') data.size = data.size.toLowerCase();
    return html`${this._renderIssues()}<ha-form
        .hass=${this.hass}
        .data=${data}
        .schema=${form.schema}
        .computeLabel=${form.computeLabel}
        .computeHelper=${form.computeHelper}
        @value-changed=${this._cardChanged}
      ></ha-form>
      ${this._list('header')} ${this._list('elements')}
      <div class="more">${this._t('editor.more_yaml')} <a href=${this._t('editor.reference_url')} target="_blank" rel="noopener">${this._t('editor.reference')}</a></div>`;
  }

  // ---------- what the card would point out (#225) ----------

  private _issuesFor?: Obj;
  private _issueList: string[] = [];

  /**
   * The card's own check of this configuration – the same list it shows itself, plus entities HA does not know. Asked
   * from a card that is never shown; only when the configuration changed (not on every state change).
   */
  private _issues(): string[] {
    if (this._issuesFor === this._config) return this._issueList;
    this._issuesFor = this._config;
    const out: string[] = [];
    const Card = customElements.get(this.kind === 'device' ? 'not-another-device-card' : 'not-another-room-card');
    if (Card && this.hass && this._config) {
      try {
        const c = new Card() as unknown as {
          setConfig(c: Obj): void;
          hass?: HomeAssistant;
          shouldUpdate?(m: Map<string, unknown>): boolean;
          _syncRegistry?(): void;
          _model?: { issues: Array<{ path: string; key: string; params?: Record<string, string | number> }> };
          _runtimeIssues?(): Array<{ path: string; key: string; params?: Record<string, string | number> }>;
          _cardIds?: string[];
        };
        c.setConfig(this._config);
        c.hass = this.hass;
        // the device card builds its room configuration once it knows the registries
        if (this.kind === 'device') c.shouldUpdate?.(new Map([['hass', undefined]]));
        c._syncRegistry?.();
        for (const i of [...(c._model?.issues ?? []), ...(c._runtimeIssues?.() ?? [])]) out.push(`${i.path}: ${localize(this._lang(), i.key, i.params)}`);
        for (const id of c._cardIds ?? []) if (!this.hass.states[id]) out.push(localize(this._lang(), 'ui.entity_not_found', { entity: id }));
      } catch {
        /* HA's editor shows a configuration it cannot take itself */
      }
    }
    this._issueList = out;
    return out;
  }

  private _renderIssues(): TemplateResult | typeof nothing {
    const issues = this._issues();
    if (!issues.length) return nothing;
    return html`<div class="issues">
      <div class="it"><ha-icon icon="mdi:alert-outline"></ha-icon>${this._t('ui.config_issues')}</div>
      <ul>
        ${issues.map((i) => html`<li>${i}</li>`)}
      </ul>
    </div>`;
  }

  private _cardChanged(ev: CustomEvent<{ value: Obj }>): void {
    ev.stopPropagation();
    this._emit(cardFrom(this._config ?? {}, ev.detail.value, this._formFor().schema));
  }

  // ---------- lists: header values, elements ----------

  private _items(key: ListKey): unknown[] {
    const v = this._config?.[key];
    return Array.isArray(v) ? v : [];
  }

  private _setItems(key: ListKey, items: unknown[]): void {
    const next: Obj = { ...this._config };
    if (items.length) next[key] = items;
    else delete next[key];
    this._emit(next);
  }

  /** a header channel / channels element (or anything odd) is edited as YAML */
  private _formOf(key: ListKey, item: unknown): ItemForm {
    if (!isObj(item) && typeof item !== 'string') return yamlItemForm();
    if (isObj(item) && (item.channels !== undefined || item.entity === undefined)) return yamlItemForm();
    return key === 'header' ? headerItemForm() : elementForm();
  }

  private _label(item: unknown): { icon: string; text: string } {
    const hass = this.hass!;
    const name = (id: unknown): string => (typeof id === 'string' ? entityName(hass.states[id], id) : '?');
    if (typeof item === 'string') return { icon: 'mdi:shape-outline', text: name(item) };
    if (!isObj(item)) return { icon: 'mdi:help-circle-outline', text: '?' };
    if (Array.isArray(item.channels)) {
      const src = (item.channels as Obj[]).map((c) => name(c.climate ?? c.current)).join(', ');
      return { icon: 'mdi:thermostat', text: `${this._t('editor.channel')}: ${src}` };
    }
    return { icon: typeof item.icon === 'string' ? item.icon : 'mdi:shape-outline', text: typeof item.name === 'string' && item.name ? item.name : name(item.entity) };
  }

  private _list(key: ListKey): TemplateResult {
    const items = this._items(key);
    return html`<div class="list">
      <div class="lt">${this._t(`editor.list.${key}`)}</div>
      ${key === 'elements' && this.kind === 'device' && !items.length ? html`<div class="note">${this._t('editor.auto_elements')}</div>` : nothing}
      ${items.map((item, i) => {
        const id = `${key}:${i}`;
        const open = this._open === id;
        const l = this._label(item);
        return html`<div class="row ${open ? 'open' : ''}">
            <ha-icon class="ri" .icon=${l.icon}></ha-icon>
            <button class="lbl" @click=${() => (this._open = open ? undefined : id)}>${l.text}</button>
            <button class="ib" title=${this._t('editor.up')} ?disabled=${i === 0} @click=${() => this._move(key, i, -1)}><ha-icon icon="mdi:arrow-up"></ha-icon></button>
            <button class="ib" title=${this._t('editor.down')} ?disabled=${i === items.length - 1} @click=${() => this._move(key, i, 1)}><ha-icon icon="mdi:arrow-down"></ha-icon></button>
            <button class="ib" title=${this._t('editor.edit')} @click=${() => (this._open = open ? undefined : id)}><ha-icon .icon=${open ? 'mdi:chevron-up' : 'mdi:pencil'}></ha-icon></button>
            <button class="ib" title=${this._t('editor.remove')} @click=${() => this._remove(key, i)}><ha-icon icon="mdi:delete-outline"></ha-icon></button>
          </div>
          ${open ? this._itemEditor(key, i, item) : nothing}`;
      })}
      <ha-selector
        class="add"
        .hass=${this.hass}
        .selector=${{ entity: {} }}
        .label=${this._t('editor.add')}
        .value=${''}
        @value-changed=${(e: CustomEvent<{ value?: string }>) => this._add(key, e)}
      ></ha-selector>
    </div>`;
  }

  private _itemEditor(key: ListKey, i: number, item: unknown): TemplateResult {
    const form = this._formOf(key, item);
    const yamlOnly = form.schema.length === 1 && form.schema[0].name === 'item';
    const obj: Obj = typeof item === 'string' ? { entity: item } : isObj(item) ? item : {};
    return html`<div class="item">
      <ha-form
        .hass=${this.hass}
        .data=${yamlOnly ? { item } : itemData(obj, form)}
        .schema=${form.schema}
        .computeLabel=${form.computeLabel}
        .computeHelper=${form.computeHelper}
        @value-changed=${(e: CustomEvent<{ value: Obj }>) => {
          e.stopPropagation();
          const items = [...this._items(key)];
          items[i] = yamlOnly ? e.detail.value.item : itemFrom(obj, e.detail.value, form);
          this._setItems(key, items);
        }}
      ></ha-form>
    </div>`;
  }

  private _add(key: ListKey, e: CustomEvent<{ value?: string }>): void {
    e.stopPropagation();
    const id = e.detail.value;
    if (!id) return;
    // a thermostat as header value is a channel – setpoint, regulation light, valves, the climate window (#225)
    const added = key === 'header' ? (id.startsWith('climate.') ? { channels: [{ climate: id }] } : id) : { entity: id };
    const items = [...this._items(key), added];
    this._setItems(key, items);
    // the picker starts empty again for the next one
    (e.target as { value?: string }).value = '';
  }

  private _move(key: ListKey, i: number, d: number): void {
    const items = [...this._items(key)];
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    [items[i], items[j]] = [items[j], items[i]];
    if (this._open === `${key}:${i}`) this._open = `${key}:${j}`;
    else if (this._open === `${key}:${j}`) this._open = `${key}:${i}`;
    this._setItems(key, items);
  }

  private _remove(key: ListKey, i: number): void {
    const items = this._items(key).filter((_, k) => k !== i);
    this._open = undefined;
    this._setItems(key, items);
  }

  static styles = css`
    .list { margin-top: 20px; }
    .lt { font-weight: 500; margin-bottom: 8px; }
    .row { display: flex; align-items: center; gap: 4px; padding: 4px 4px 4px 10px; border: 1px solid var(--divider-color); border-radius: 10px; margin-bottom: 6px; }
    .row.open { border-color: var(--primary-color); }
    .ri { --mdc-icon-size: 20px; color: var(--secondary-text-color); flex: none; }
    .lbl { flex: 1; min-width: 0; text-align: left; background: none; border: none; color: var(--primary-text-color); font: inherit; padding: 8px 6px; cursor: pointer;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ib { background: none; border: none; color: var(--secondary-text-color); padding: 6px; border-radius: 50%; cursor: pointer; display: inline-flex; --mdc-icon-size: 20px; }
    .ib:hover { background: var(--secondary-background-color); }
    .ib:disabled { opacity: 0.3; cursor: default; }
    .item { padding: 8px 4px 16px; margin-bottom: 8px; }
    .add { display: block; margin-top: 8px; }
    .note { font-size: 12px; color: var(--secondary-text-color); margin-bottom: 8px; }
    .issues { border: 1px solid var(--warning-color, #ffa600); border-radius: 10px; padding: 8px 12px; margin-bottom: 16px; font-size: 13px; }
    .it { display: flex; align-items: center; gap: 6px; font-weight: 500; --mdc-icon-size: 18px; color: var(--warning-color, #ffa600); }
    .issues ul { margin: 6px 0 0; padding-left: 20px; }
    .more { margin-top: 16px; font-size: 12px; color: var(--secondary-text-color); }
    .more a { color: var(--primary-color); }
  `;
}

if (!customElements.get(EDITOR_TAG)) customElements.define(EDITOR_TAG, NotAnotherRoomCardEditor);
