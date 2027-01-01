// Asks our cards about the past (#234): creates them without a screen, loads the history they need and lets each say
// what it would have said. No second set of rules – what the incident card lists is what the cards show.
import { AnotherRoomCard } from './room-card.js';
import { NotAnotherDeviceCard } from './device-card.js';
import type { HomeAssistant } from '../core/types.js';
import type { CardConfig } from '../core/dashboard.js';
import type { Reason } from '../core/reason.js';
import { atMoment } from '../core/clock.js';
import { PastData } from '../core/past-data.js';
import { reasonKey, replayCard, type Span } from '../core/replay.js';
import type { Restart } from '../core/incidents.js';
import { restartsAt, suspicious } from '../core/restarts.js';

const HOUR = 3600_000;
/** the rules look back at most this far: "setpoint not held for a day", a window left open */
const LOOK_BACK = 24 * HOUR;
/** the heating season of a day needs the outdoor temperature of the week before */
const SEASON_BACK = 7 * 24 * HOUR;
/** at one go the page is kept busy for this long at most (ms) */
const SLICE = 12;

const TOLD = new Set<string>();
/** something failed that should not: for the browser's console, each thing once per page view */
export function complain(where: string, e: unknown): void {
  const text = `Not Another Incident Card, ${where}: ${e instanceof Error ? e.message : String(e)}`;
  if (TOLD.has(text)) return;
  TOLD.add(text);
  console.error(text, e);
}

/** awaited whenever the page was kept busy long enough */
export type Rest = () => Promise<void>;
const breathe: Rest = () => new Promise((res) => setTimeout(res, 0));

/** calls `rest` when it is time again */
export function paced(rest: Rest = breathe): Rest {
  let since = performance.now();
  return async () => {
    if (performance.now() - since <= SLICE) return;
    await rest();
    since = performance.now();
  };
}

/** what the cards said in a stretch of time */
export interface Stretch {
  spans: Span[];
  restarts: Restart[];
}

/** `entity` + `attribute` pairs anywhere in the cards' configurations: their attributes are part of the picture */
function shownAttributes(x: unknown, out: Set<string>): void {
  if (!x || typeof x !== 'object') return;
  const o = x as Record<string, unknown>;
  if (typeof o.entity === 'string' && typeof o.attribute === 'string') out.add(o.entity);
  for (const v of Object.values(o)) shownAttributes(v, out);
}

/** our cards without a screen, one per configuration – `undefined` where the configuration does not work */
export async function createCards(hass: HomeAssistant, configs: CardConfig[], rest?: Rest): Promise<Array<AnotherRoomCard | undefined>> {
  const pause = paced(rest);
  const out: Array<AnotherRoomCard | undefined> = [];
  for (const config of configs) {
    try {
      const card = config.type === 'custom:not-another-device-card' ? new NotAnotherDeviceCard() : new AnotherRoomCard();
      card.setConfig(config);
      card.prepare(hass);
      out.push(card);
    } catch {
      out.push(undefined);
    }
    await pause();
  }
  return out;
}

export class IncidentSource {
  readonly data: PastData;
  /** cards that failed with what was so back then – the others go on */
  readonly broken = new Set<string>();
  private _related: Array<Set<string>>;
  /** per card: measurements no rule looks at */
  private _shown: Array<Set<string>>;

  /** the configurations must work (`createCards()`) */
  static async create(hass: HomeAssistant, configs: CardConfig[], now = Date.now(), rest?: Rest): Promise<IncidentSource> {
    const attributes = new Set<string>();
    shownAttributes(configs, attributes);
    return new IncidentSource(hass, (await createCards(hass, configs, rest)) as AnotherRoomCard[], attributes, now);
  }

  private constructor(
    private _hass: HomeAssistant,
    readonly cards: AnotherRoomCard[],
    attributes: Set<string>,
    now: number,
  ) {
    const outdoor = this.cards.map((c) => c.outdoorId()).filter((id): id is string => !!id);
    this._related = this.cards.map((c) => new Set([...c.relatedIds(), ...outdoor]));
    this._shown = this.cards.map((c) => c.shownOnly());
    this.data = new PastData(_hass, { ids: this.cards.flatMap((c) => [...c.watchedIds]), attributes, outdoor }, now, SEASON_BACK);
  }

  /** the yellow and red reasons of a card at a moment of the past */
  ask(card: number, t: number, drift = false): Reason[] {
    const states: HomeAssistant['states'] = {};
    for (const id of this._related[card]) {
      const s = this.data.state(id, t);
      if (s) states[id] = s;
    }
    const c = this.cards[card];
    c.hass = { ...this._hass, states };
    return atMoment(t, this.data.history, () => c.incidents(drift));
  }

  /** loads what came since – the cards must be the same */
  async advance(hass: HomeAssistant, now: number): Promise<void> {
    this._hass = hass;
    await this.data.advance(hass, now);
  }

  /** forgets what no later question needs */
  trim(from: number): void {
    this.data.trim(from - LOOK_BACK - HOUR);
  }

  /** what the cards said from `from` to `to` */
  async stretch(from: number, to: number, rest?: Rest): Promise<Stretch> {
    await this.data.load(from - LOOK_BACK);
    const pause = paced(rest);
    const spans: Span[] = [];
    for (let i = 0; i < this.cards.length; i++) {
      const card = this.cards[i];
      const changes = this.data.changes(card.watchedIds, from, to, this._shown[i]);
      const said = async (): Promise<Span[]> => {
        const run = replayCard((t, drift) => this.ask(i, t, drift), changes, i, from, to);
        for (let step = run.next(); ; step = run.next()) {
          if (step.done) return step.value;
          await pause();
        }
      };
      try {
        const first = await said();
        // once more if devices were silent whose usual silence had to be learned first
        spans.push(...((await card.learnSilence()) ? await said() : first));
      } catch (e) {
        complain(card.title, e);
        this.broken.add(card.title);
      }
    }
    // some moments before the stretch as well: devices rarely disappear in the same second
    const restarts = await restartsAt(this._hass, suspicious(this.data.gone(from - 2 * 60_000, to)));
    return { spans, restarts };
  }

  /** which of these messages held all through the day before `from`? Asked every few hours, that is enough for this */
  heldBefore(spans: Span[], from: number): string[] {
    return spans
      .filter((s) => s.from <= from && [24, 18, 12, 6, 1].every((h) => this.ask(s.card, from - h * HOUR + 60_000).some((r) => reasonKey(r, s.card) === s.key)))
      .map((s) => s.key);
  }
}
