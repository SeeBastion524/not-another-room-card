// Diagnostic export (B3, #179): everything needed to replay a problem of someone else's installation – one card,
// anonymised, in the fixture format of B1. A bug report with it becomes a test case without rewriting:
// save it as test-ui/fixtures/<name>.json and run `UPDATE_FIXTURES=1 npm run test:ui`. Pure, no DOM.
import { anonymize, type AnonReason, type Snapshot } from './anonymize.js';
import type { Reason } from './reason.js';

export interface DiagnoseInput {
  hass: {
    states: Snapshot['states'];
    entities?: Record<string, object>;
    devices?: Record<string, object>;
    areas?: Record<string, object>;
    config?: { version?: string };
    language?: string;
    locale?: { language?: string };
  };
  /** the card's configuration as written by the user */
  config: unknown;
  /** what the card says right now */
  reasons: Reason[];
  /** configuration hints of the card (`path: key`) */
  issues: string[];
  /** card version */
  version: string;
  now: number;
}

export interface DiagnosticExport extends Required<Omit<Snapshot, 'meta'>> {
  meta: Record<string, unknown>;
  issues: string[];
  reasons: AnonReason[];
}

/** GitHub takes at most 65 536 characters in an issue text – above this the export goes into a file */
export const EXPORT_PASTE_LIMIT = 60_000;

export function diagnosticExport(i: DiagnoseInput): DiagnosticExport {
  const cfg = i.config && typeof i.config === 'object' ? (i.config as Record<string, unknown>) : {};
  const a = anonymize(
    {
      meta: { ha: i.hass.config?.version, now: new Date(i.now).toISOString() },
      areas: i.hass.areas as Snapshot['areas'],
      devices: i.hass.devices as Snapshot['devices'],
      entities: i.hass.entities as Snapshot['entities'],
      states: i.hass.states,
      cards: [i.config],
    },
    // network clients only for a card that lists them – otherwise every phone in the house would be in it
    { name: 'export', reasons: i.reasons, clients: cfg.clients !== undefined, gatewayEntities: true, strictIds: true },
  );
  return {
    ...a,
    meta: { ...a.meta, card: i.version, language: i.hass.locale?.language ?? i.hass.language },
    issues: i.issues,
    reasons: a.reasons ?? [],
  };
}
