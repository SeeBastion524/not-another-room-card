// GUI editor of the incident card and its badge (#251): HA's form for the options, below it the cards of the
// dashboard with a tick each. Writes only what differs from the defaults; keys it does not know pass through.
import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import type { HomeAssistant } from '../core/types.js';
import type { ConfigIssue } from '../core/config/types.js';
import { INCIDENT_VIEWS, forgotten, isChosen, normalizeIncidentConfig, ticked, unknownNames, type IncidentModel } from '../core/config/incident.js';
import { handOver } from '../core/clipboard.js';
import { findCards, openHouse, type Found } from '../cards/incident-house.js';
import { localize } from '../i18n/index.js';
import { cardFrom, choice, helpText, labelFor, type FormField } from './form.js';
import { incidentExport } from './incident-export.js';
import { ensureHaForm, issuesBox, issuesStyles } from './shared.js';
import { languageOf } from '../core/day.js';

export const INCIDENT_EDITOR_TAG = 'not-another-incident-editor';

type Obj = Record<string, unknown>;

/** what holds when an option is not set – shown in the form, left out of the YAML */
const DEFAULTS: Obj = { view: INCIDENT_VIEWS[0], max: 5, text: false };

export class NotAnotherIncidentEditor extends LitElement {
  static properties = { hass: { attribute: false }, _config: { state: true }, _found: { state: true }, _exported: { state: true } };
  declare hass?: HomeAssistant;
  declare _config?: Obj;
  /** the cards of the chosen dashboards – undefined while they are looked for */
  declare _found?: Found[];
  declare _exported?: string;
  kind: 'card' | 'badge' = 'card';
  private _model?: IncidentModel;
  /** the dashboards `_found` belongs to */
  private _boards?: string;
  private _issues: ConfigIssue[] = [];

  /** for `getConfigElement()` of card and badge */
  static async create(kind: 'card' | 'badge'): Promise<HTMLElement> {
    await ensureHaForm();
    const el = document.createElement(INCIDENT_EDITOR_TAG) as NotAnotherIncidentEditor;
    el.kind = kind;
    return el;
  }

  setConfig(config: Obj): void {
    this._model = normalizeIncidentConfig(config);
    this._config = config;
  }

  private _t(key: string, params?: Record<string, string | number>): string {
    return localize(languageOf(this.hass), key, params);
  }

  private _emit(next: Obj): void {
    this.setConfig(next);
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: next }, bubbles: true, composed: true }));
  }

  // ---------- the cards ----------

  protected willUpdate(_changed: PropertyValues): void {
    void this._find();
  }

  /** looks for the cards – once per choice of dashboards */
  private async _find(): Promise<void> {
    const boards = JSON.stringify(this._model?.dashboards);
    if (!this.hass || !this._model || boards === this._boards) return;
    this._boards = boards;
    this._found = undefined;
    const issues: ConfigIssue[] = [];
    const found = await findCards(this.hass, this._model, issues);
    if (boards !== this._boards) return;
    // a card with a mistake says so in the list
    this._issues = issues.filter((i) => i.key !== 'incident.broken');
    this._found = found;
  }

  /** the dashboards of this Home Assistant by their titles; one that is configured but unknown stays visible */
  private _dashboards(): Array<{ value: string; label: string }> {
    const known = Object.entries(this.hass!.panels ?? {}).filter(([, p]) => p.component_name === 'lovelace').map(([key, p]) => p.url_path ?? key);
    return [...new Set([...known, ...this._model!.dashboards])].map((value) => ({ value, label: this._boardName(value) }));
  }

  private _boardName(path: string): string {
    const title = this.hass!.panels?.[path]?.title;
    return (title && (this.hass!.localize?.(`panel.${title}`) || title)) || path;
  }

  private _schema(): FormField[] {
    const boards = { name: 'dashboard', selector: { select: { multiple: true, custom_value: true, mode: 'dropdown', options: this._dashboards() } } };
    return [
      { name: 'name', selector: { text: {} } },
      ...(this.kind === 'badge' ? [{ name: 'text', selector: { boolean: {} } }] : []),
      choice('view', INCIDENT_VIEWS),
      { name: 'max', selector: { number: { min: 1, max: 20, step: 1, mode: 'box' } } },
      boards,
    ];
  }

  private readonly _label = (f: FormField): string | undefined => labelFor(f);
  private readonly _help = (f: FormField): string | undefined => (this.kind === 'badge' ? helpText('badge', f.name, false) : undefined) ?? helpText('incident', f.name, false);

  private _changed(ev: CustomEvent<{ value: Obj }>): void {
    ev.stopPropagation();
    const { dashboard, ...value } = ev.detail.value;
    const next = cardFrom(this._config ?? {}, value, this._schema().filter((f) => f.name !== 'dashboard'), DEFAULTS);
    const boards = Array.isArray(dashboard) ? dashboard.map(String) : [];
    // as long as they stay the same they stay as written (an address, a list …)
    if (boards.join() !== this._model!.dashboards.join()) {
      if (boards.length) next.dashboard = boards.length > 1 ? boards : boards[0];
      else delete next.dashboard;
    }
    this._emit(next);
  }

  protected render(): TemplateResult | typeof nothing {
    if (!this.hass || !this._config || !this._model) return nothing;
    const notes = [...this._model.issues, ...this._issues].map((i) => `${i.path}: ${this._t(i.key, i.params)}`);
    return html`${issuesBox(this._t('ui.config_issues'), notes)}<ha-form
        .hass=${this.hass}
        .data=${{ ...DEFAULTS, ...this._config, dashboard: this._model.dashboards }}
        .schema=${this._schema()}
        .computeLabel=${this._label}
        .computeHelper=${this._help}
        @value-changed=${this._changed}
      ></ha-form>
      ${this._renderCards()}${this._renderExport()}`;
  }

  private _renderCards(): TemplateResult {
    const model = this._model!;
    const found = this._found;
    const usable = found?.filter((x) => x.card) ?? [];
    const pages = new Map<string, Found[]>();
    const several = new Set(found?.map((x) => x.board)).size > 1;
    for (const x of found ?? []) {
      const page = typeof x.page === 'number' ? this._t('editor.page', { n: x.page }) : x.page;
      const name = several ? `${this._boardName(x.board)} · ${page}` : page;
      pages.set(name, [...(pages.get(name) ?? []), x]);
    }
    const asked = this._t(model.include.length ? 'editor.cards_only' : 'editor.cards_asked', { n: usable.filter((x) => isChosen(x, model)).length, total: usable.length });
    // nothing found has its own note above: then no name is wrong either
    const gone = found?.length ? [...new Set([...unknownNames(found, model.include), ...unknownNames(found, model.exclude)])] : [];
    return html`<div class="cards">
      <div class="lt">${this._t('editor.cards')}</div>
      <div class="note">${found ? asked : this._t('incident.loading')}</div>
      ${[...pages].map(([page, list]) => html`<div class="pg">${page}</div><div class="grid">${list.map((x) => this._renderTick(x))}</div>`)}
      ${gone.map((name) => html`<div class="gone"><span>${this._t('editor.cards_gone', { name })}</span><button @click=${() => this._emit(forgotten(this._config!, name))}>${this._t('editor.remove')}</button></div>`)}
    </div>`;
  }

  private _renderTick(x: Found): TemplateResult {
    if (!x.card) return html`<label class="off" title=${this._t('editor.cards_broken')}><ha-icon icon="mdi:alert-outline"></ha-icon><span>${x.title}</span></label>`;
    const on = isChosen(x, this._model!);
    return html`<label class=${on ? '' : 'off'}><input type="checkbox" .checked=${on} @change=${(e: Event) => this._tick(x, (e.target as HTMLInputElement).checked)} /><span>${x.title}</span></label>`;
  }

  private _tick(x: Found, on: boolean): void {
    this._emit(ticked(this._config!, this._found!.filter((c) => c.card), x.title, on));
  }

  // ---------- export for a bug report ----------

  /** what the incident card lists right now, without names */
  protected async _exportData(): Promise<Obj> {
    const hass = this.hass!;
    const { house, issues } = await openHouse(hass, this._model!);
    const days = house.days();
    // nobody looks at a house opened only for this
    house.left = !house.watched;
    return incidentExport({
      hass,
      model: this._model!,
      cards: house.configs.map((c, i) => ({ type: c.type, entities: house.cards[i].watchedIds.size })),
      now: house.now(days),
      days,
      diary: house.log,
      issues: [...this._model!.issues, ...issues].map((i) => `${i.path}: ${i.key}`),
      version: typeof __VERSION__ === 'string' ? __VERSION__ : 'dev',
      build: typeof __BUILD__ === 'string' ? __BUILD__ : 'dev',
      time: Date.now(),
    });
  }

  private async _export(): Promise<void> {
    const text = JSON.stringify(await this._exportData(), null, 1);
    this._exported = this._t(await handOver(text, 'not-another-incident-card-diagnose.json', this.renderRoot), { size: `${Math.max(1, Math.round(text.length / 1024))} kB` });
    window.setTimeout(() => (this._exported = undefined), 6000);
  }

  private _renderExport(): TemplateResult {
    return html`<div class="ex"><button title=${this._t('editor.export_hint')} @click=${() => void this._export()}><ha-icon icon="mdi:bug-outline"></ha-icon>${this._t('ui.export')}</button>${this._exported ? html`<span>${this._exported}</span>` : nothing}</div>`;
  }

  static styles = [
    issuesStyles,
    css`
      .cards { margin-top: 20px; padding: 14px 16px; border: 1px solid var(--divider-color); border-radius: 12px; }
      .lt { font-weight: 500; }
      .note, .pg, .ex span { font-size: 12px; color: var(--secondary-text-color); }
      .pg { margin: 14px 0 2px; }
      .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 0 12px; }
      label { display: flex; align-items: center; gap: 10px; min-height: 36px; min-width: 0; cursor: pointer; color: var(--primary-text-color); }
      label span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      label.off { color: var(--secondary-text-color); }
      label ha-icon { --mdc-icon-size: 18px; color: var(--warning-color, #ffa600); }
      /* drawn here: the browser's own box is white in a dark theme */
      input { appearance: none; flex: none; display: grid; place-content: center; box-sizing: border-box; width: 18px; height: 18px; margin: 0; border: 2px solid var(--secondary-text-color); border-radius: 4px; cursor: pointer; }
      input:checked { border-color: var(--primary-color); background: var(--primary-color); }
      input:checked::before { content: ''; width: 11px; height: 11px; background: var(--text-primary-color, #fff); clip-path: polygon(14% 44%, 0 61%, 40% 96%, 100% 22%, 84% 8%, 38% 66%); }
      input:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
      .gone { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 10px; padding-top: 6px; border-top: 1px solid var(--divider-color); font-size: 13px; color: var(--warning-color, #ffa600); }
      button { display: inline-flex; align-items: center; gap: 6px; padding: 8px 4px; border: none; background: none; color: var(--primary-color); font: inherit; font-size: 13px; cursor: pointer; --mdc-icon-size: 18px; }
      .ex { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin-top: 12px; }
    `,
  ];
}

if (!customElements.get(INCIDENT_EDITOR_TAG)) customElements.define(INCIDENT_EDITOR_TAG, NotAnotherIncidentEditor);
