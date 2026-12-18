// What a reason sentence needs from Home Assistant: the user's number format, short names, relative time.
// Shared by the card and the detail window, so both say the same words (B2, #169).
import type { HomeAssistant } from './types.js';
import { formatNumber, tempUnit } from './format.js';
import { shortName } from './names.js';
import { isRouterTracker } from './devices.js';
import type { ReasonTextContext } from './reason.js';
import { hourLabel } from './forecast.js';

/** "vor 2 Tagen" – relative to now, in the user's language */
/** a moment as a clock time – "23:10"; on another day with the date – "16.12., 23:10" (#209) */
export function clockLabel(t: number, lang: string | undefined, now = Date.now()): string {
  const d = new Date(t);
  const today = new Date(now).toDateString() === d.toDateString();
  try {
    return new Intl.DateTimeFormat(lang, { ...(today ? {} : { day: '2-digit', month: '2-digit' }), hour: '2-digit', minute: '2-digit' }).format(d);
  } catch {
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

export function formatAgo(t: number, lang: string | undefined): string {
  const min = Math.round((t - Date.now()) / 60000);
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
    ago: (ms) => formatAgo(ms, hass.locale?.language ?? hass.language),
    time: (ms) => hourLabel(ms, hass.locale?.language ?? hass.language),
    clock: (ms) => clockLabel(ms, hass.locale?.language ?? hass.language),
    tempUnit: tempUnit(hass),
    state: (id, st) => {
      const s = hass.states[id];
      // a network device: "connected" / "disconnected" like its circle, not HA's "home" / "away" (#207)
      if (isRouterTracker(id, s)) return t(st === 'home' ? 'ui.connected' : 'ui.disconnected');
      return s && hass.formatEntityState ? hass.formatEntityState(s, st) : st;
    },
  };
}
