// The incident card as a badge at the top of a page (#234): a house in the colour of the most severe message and how
// many there are. A tap opens the card itself in a window – the same one, not a second version of it.
import { css, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { ArcDetailSheet } from '../sheet/detail-sheet.js';
import { NotAnotherIncidentEditor } from '../editor/incident-editor.js';
import { colorVars } from '../styles.js';
import { IncidentElement } from './incident-base.js';
import { INCIDENT_CARD_TAG, type NotAnotherIncidentCard } from './incident-card.js';

export const INCIDENT_BADGE_TAG = 'not-another-incident-badge';

export class NotAnotherIncidentBadge extends IncidentElement {
  private _config?: unknown;
  /** the card in the window, as long as that is open – it keeps its place while a device is shown there */
  private _card?: NotAnotherIncidentCard;

  static getConfigElement(): Promise<HTMLElement> {
    return NotAnotherIncidentEditor.create('badge');
  }

  setConfig(config: unknown): void {
    super.setConfig(config);
    this._config = config;
  }

  /** the preview when choosing a badge: an example – no card is asked and no history loaded just for that */
  private get _isExample(): boolean {
    return (this.getRootNode() as Partial<ShadowRoot>).host?.localName === 'hui-badge-picker';
  }

  protected shouldUpdate(changed: PropertyValues): boolean {
    if (this._isExample) return true;
    if (changed.has('hass') && this._card && this._sheet?.isOpen) this._card.hass = this.hass;
    return super.shouldUpdate(changed);
  }

  private _tap(): void {
    const card = document.createElement(INCIDENT_CARD_TAG) as NotAnotherIncidentCard;
    const show = (): void => {
      card.hass = this.hass;
      this._sheet = ArcDetailSheet.show(this.hass!, { title: this._model!.name ?? this._t('incident.title'), facet: 'messages', controls: [], series: [], entities: [], content: card });
    };
    card.setConfig(this._config);
    card.inWindow(show, this._house, this._issues);
    this._card = card;
    show();
  }

  protected render(): TemplateResult | typeof nothing {
    if (!this._model || !this.hass) return nothing;
    const { icon, tone, title, count, waits } = this._isExample
      ? { icon: 'mdi:home-alert-outline', tone: 'warn', title: this._n('incident.need', 2), count: 2, waits: false }
      : ((s) => ({ ...s, count: s.list.length }))(this._situation());
    const { name, text } = this._model;
    const label = [name, title].filter(Boolean).join(': ');
    // with text: name or number of the day above, the sentence below – it says how many
    const above = text ? name ?? this._soFar() : '';
    return html`<button class="badge ${tone} ${text ? 'text' : count ? '' : 'only'}" title=${label} aria-label=${label} @click=${() => this._tap()}>
      <ha-icon class=${waits ? 'wait' : ''} .icon=${icon}></ha-icon>${text
        ? html`<span class="lines">${above ? html`<small>${above}</small>` : nothing}<span>${title}</span></span>`
        : count ? html`<span>${count}</span>` : nothing}
    </button>`;
  }

  // size, shape and surface of Home Assistant's own badges, so that a theme fits them all
  static styles = css`
    :host { ${colorVars} display: block; }
    .badge {
      display: flex; align-items: center; justify-content: center; gap: 8px; box-sizing: border-box;
      height: var(--ha-badge-size, 36px); min-width: var(--ha-badge-size, 36px); padding: 0 12px 0 10px;
      border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, #e0e0e0));
      border-radius: var(--ha-badge-border-radius, calc(var(--ha-badge-size, 36px) / 2));
      background: var(--ha-card-background, var(--card-background-color, white));
      box-shadow: var(--ha-card-box-shadow, none);
      backdrop-filter: var(--ha-card-backdrop-filter, none);
      -webkit-backdrop-filter: var(--ha-card-backdrop-filter, none);
      color: var(--primary-text-color); font: inherit; font-size: 14px; font-weight: 500; font-variant-numeric: tabular-nums;
      cursor: pointer; -webkit-tap-highlight-color: transparent;
    }
    .only { padding: 0; }
    /* two lines exactly like Home Assistant's */
    .text { padding: 0 12px 0 8px; }
    .text ha-icon { --mdc-icon-size: var(--ha-badge-icon-size, 18px); }
    .lines { display: flex; flex-direction: column; align-items: flex-start; white-space: nowrap; font-size: var(--ha-badge-font-size, var(--ha-font-size-s, 12px)); line-height: 1.2; letter-spacing: 0.1px; }
    .lines small { font-size: var(--ha-font-size-xs, 10px); line-height: 10px; color: var(--secondary-text-color); }
    .badge:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
    ha-icon { --mdc-icon-size: 20px; display: inline-flex; color: var(--secondary-text-color); }
    .ok ha-icon { color: var(--arc-color-ok); }
    .warn ha-icon { color: var(--arc-color-warn); }
    .crit ha-icon { color: var(--arc-color-crit); }
    .wait { animation: i-wait 1.6s ease-in-out infinite; }
    @keyframes i-wait { 50% { opacity: 0.35; } }
    @media (prefers-reduced-motion: reduce) { .wait { animation: none; opacity: 0.6; } }
  `;
}
