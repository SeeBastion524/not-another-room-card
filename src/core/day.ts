// Calendar days in Home Assistant's time zone (#234): a wall panel's own clock may be set to another one.
// And the one place that decides how a clock time is written (#255).
import type { HomeAssistant } from './types.js';

const FORMATS = new Map<string, Intl.DateTimeFormat>();

function format(timeZone: string | undefined): Intl.DateTimeFormat {
  const key = timeZone ?? '';
  let f = FORMATS.get(key);
  if (!f) {
    const o: Intl.DateTimeFormatOptions = { hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' };
    try {
      f = new Intl.DateTimeFormat('en-US', { ...o, timeZone });
    } catch {
      f = new Intl.DateTimeFormat('en-US', o); // unknown zone name: the browser's own
    }
    FORMATS.set(key, f);
  }
  return f;
}

/** the wall clock at `t` in that zone, written as if it were UTC (ms) */
function wall(t: number, timeZone?: string): number {
  const p: Record<string, number> = {};
  for (const x of format(timeZone).formatToParts(t)) p[x.type] = Number(x.value);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

/** the moment (ms) at which the wall clock of the zone shows `w` */
function momentOf(w: number, timeZone?: string): number {
  // twice: the first guess may lie on the other side of a clock change
  let t = w;
  for (let i = 0; i < 2; i++) t = w - (wall(t, timeZone) - t);
  return t;
}

/** midnight before `t`, or `days` days later (negative: earlier) – days with 23 or 25 hours included */
export function dayStart(t: number, timeZone?: string, days = 0): number {
  const DAY = 86_400_000;
  return momentOf((Math.floor(wall(t, timeZone) / DAY) + days) * DAY, timeZone);
}

/** how far the zone's wall clock is through its day, 0 … 1 – the same axis for days with 23, 24 and 25 hours */
export const dayShare = (t: number, timeZone?: string): number => (wall(t, timeZone) % 86_400_000) / 86_400_000;

const LABELS = new Map<string, Intl.DateTimeFormat>();

/** a date or time – or a range of them – in the user's language and Home Assistant's zone (building a formatter is slow, so each is kept) */
export function dateText(t: number, lang: string | undefined, timeZone: string | undefined, o: Intl.DateTimeFormatOptions, to?: number): string {
  const key = JSON.stringify([lang, timeZone, o]);
  let f = LABELS.get(key);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat(lang, { ...o, timeZone });
    } catch {
      f = new Intl.DateTimeFormat(undefined, o);
    }
    LABELS.set(key, f);
  }
  return to === undefined ? f.format(t) : f.formatRange(t, to);
}

export type Reader = Pick<HomeAssistant, 'language' | 'locale'>;

type Anyone = { language?: string; locale?: { language?: string } } | undefined;
/** the language of the user's profile, else of Home Assistant */
export function languageOf(u: Reader): string;
export function languageOf(u: Anyone): string | undefined;
export function languageOf(u: Anyone): string | undefined {
  return u?.locale?.language ?? u?.language;
}

/** nothing in the profile that would change a word or a time */
export const sameWords = (a: Reader, b: Reader): boolean => a.language === b.language && languageOf(a) === languageOf(b) && a.locale?.time_format === b.locale?.time_format;

const HALF_DAYS = new Map<string | undefined, boolean>();

/** 12 or 24 hours, as chosen in the user's profile: by the language, like the device, or fixed */
function isHalfDay(u: Reader): boolean {
  const chosen = u.locale?.time_format;
  if (chosen === '12' || chosen === '24') return chosen === '12';
  const lang = chosen === 'system' ? undefined : languageOf(u);
  let half = HALF_DAYS.get(lang);
  if (half === undefined) {
    try {
      half = !!new Intl.DateTimeFormat(lang, { hour: 'numeric' }).resolvedOptions().hour12;
    } catch {
      half = false;
    }
    HALF_DAYS.set(lang, half);
  }
  return half;
}

const hours = (u: Reader): Intl.DateTimeFormatOptions => (isHalfDay(u) ? { hour: 'numeric', hourCycle: 'h12' } : { hour: '2-digit', hourCycle: 'h23' });

/** "14:05" or "2:05 PM" – with `date` in front of it, if given */
export const timeText = (t: number, u: Reader, timeZone?: string, date?: Intl.DateTimeFormatOptions): string => dateText(t, languageOf(u), timeZone, { ...date, ...hours(u), minute: '2-digit' });

/** a full hour: "22 Uhr", "10 PM", "22:00" */
export function hourText(t: number, u: Reader): string {
  const text = dateText(t, languageOf(u), undefined, hours(u));
  return /^\d+$/.test(text) ? `${text}:00` : text;
}
