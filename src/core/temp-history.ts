// Shared short history of room temperatures for the regulation window: one request per source and window,
// at most every 15 minutes, shared by card and sheet – no timers.
import type { HomeAssistant } from './types.js';
import { fetchHistory, parseSeries, type RawEntry } from './history.js';
import { inPast, pastEntries } from './clock.js';

interface Entry {
  at: number;
  pts?: Array<{ t: number; v: number }>;
  pending?: boolean;
}

const CACHE = new Map<string, Entry>();
const WAITING = new Map<string, Set<() => void>>();
const TTL = 15 * 60_000;
/** a little more than the window: the point before it */
const LEAD = 600_000;

const points = (e: RawEntry[] | undefined, attribute?: string) => e && parseSeries(e, attribute).filter((p) => !Number.isNaN(p.v));

/** points of `entity` (or its attribute) for the last `windowMs`; undefined until loaded – `onReady` fires then */
export function recentTemps(
  hass: HomeAssistant,
  entity: string,
  attribute: string | undefined,
  windowMs: number,
  onReady: () => void,
): Array<{ t: number; v: number }> | undefined {
  if (inPast()) return points(pastEntries(entity, windowMs + LEAD), attribute);
  const key = `${entity}|${attribute ?? ''}|${windowMs}`;
  const now = Date.now();
  const c = CACHE.get(key);
  if (c && (c.pending || now - c.at < TTL)) {
    if (c.pending) WAITING.get(key)?.add(onReady);
    return c.pts;
  }
  CACHE.set(key, { at: c?.at ?? 0, pts: c?.pts, pending: true });
  WAITING.set(key, new Set([onReady]));
  void load(hass, entity, attribute, windowMs).then((pts) => {
    CACHE.set(key, { at: Date.now(), pts: pts ?? c?.pts });
    const w = WAITING.get(key);
    WAITING.delete(key);
    w?.forEach((f) => f());
  });
  return c?.pts;
}


async function load(hass: HomeAssistant, entity: string, attribute: string | undefined, windowMs: number) {
  const end = new Date();
  try {
    const data = await fetchHistory(hass, [entity], end.getTime() - windowMs - LEAD, end, { attributes: !!attribute });
    return points(data[entity] ?? [], attribute);
  } catch {
    return undefined;
  }
}
