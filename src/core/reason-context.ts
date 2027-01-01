// What a reason sentence needs from Home Assistant: the user's number format, short names, relative time.
// Shared by the card and the detail window, so both say the same words (B2, #169).
import type { HomeAssistant } from './types.js';
import { formatNumber, tempUnit } from './format.js';
import { shortName } from './names.js';
import { isRouterTracker } from './devices.js';
import type { ReasonTextContext } from './reason.js';
import { hourText, languageOf, timeText, type Reader } from './day.js';
import { clock } from './clock.js';

/** a moment as a clock time – "23:10"; on another day with the date – "16.12., 23:10" (#209) */
export function clockLabel(t: number, u: Reader, now = clock()): string {
  const today = new Date(now).toDateString() === new Date(t).toDateString();
  return timeText(t, u, undefined, today ? undefined : { day: '2-digit', month: '2-digit' });
}

/** "vor 2 Tagen" – relative to now, in the user's language */
export function formatAgo(t: number, lang: string | undefined): string {
  const min = Math.round((t - clock()) / 60000);
  try {
    const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
    if (Math.abs(min) < 60) return rtf.format(min, 'minute');
    if (Math.abs(min) < 48 * 60) return rtf.format(Math.round(min / 60), 'hour');
    return rtf.format(Math.round(min / 1440), 'day');
  } catch {
    return new Date(t).toLocaleString();
  }
}

/** what the card adds to HA's words (#221): the names given in the card, the number of window contacts of the room */
export interface CardWords {
  names?: ReadonlyMap<string, string>;
  windows?: number;
}

export function reasonContext(hass: HomeAssistant, t: ReasonTextContext['t'], o: CardWords = {}): ReasonTextContext {
  return {
    t,
    num: (n, d = 0) => formatNumber(hass, n, d),
    // the name the user gave it in this card, else HA's short name (#221)
    name: (id) => o.names?.get(id) ?? shortName(hass, id),
    haName: (id) => shortName(hass, id),
    windows: o.windows,
    ago: (ms) => formatAgo(ms, languageOf(hass)),
    time: (ms) => hourText(ms, hass),
    clock: (ms) => clockLabel(ms, hass),
    tempUnit: tempUnit(hass),
    state: (id, st) => {
      const s = hass.states[id];
      // a network device: "connected" / "disconnected" like its circle, not HA's "home" / "away" (#207)
      if (isRouterTracker(id, s)) return t(st === 'home' ? 'ui.connected' : 'ui.disconnected');
      return s && hass.formatEntityState ? hass.formatEntityState(s, st) : st;
    },
  };
}
