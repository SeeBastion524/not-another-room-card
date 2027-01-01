// What the editors have in common: loading HA's form, the box with notes on the configuration.
import { css, html, nothing, type TemplateResult } from 'lit';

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

export function issuesBox(title: string, issues: string[]): TemplateResult | typeof nothing {
  if (!issues.length) return nothing;
  return html`<div class="issues">
      <div class="it"><ha-icon icon="mdi:alert-outline"></ha-icon>${title}</div>
      <ul>
        ${issues.map((i) => html`<li>${i}</li>`)}
      </ul>
    </div>`;
}

export const issuesStyles = css`
    .issues { border: 1px solid var(--warning-color, #ffa600); border-radius: 10px; padding: 8px 12px; margin-bottom: 16px; font-size: 13px; }
    .it { display: flex; align-items: center; gap: 6px; font-weight: 500; --mdc-icon-size: 18px; color: var(--warning-color, #ffa600); }
    .issues ul { margin: 6px 0 0; padding-left: 20px; }
`;
