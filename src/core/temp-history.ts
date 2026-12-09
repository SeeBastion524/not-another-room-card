// Shared short history of room temperatures for the regulation window: one request per source and window,
// at most every 15 minutes, shared by card and sheet – no timers.
import type { HomeAssistant } from './types.js';
import { parseSeries } from './history.js';

interface Entry {
  at: number;
  pts?: Array<{ t: number; v: number }>;
  pending?: boolean;
}

const CACHE = new Map<string, Entry>();
const WAITING = new Map<string, Set<() => void>>();
const TTL = 15 * 60_000;

/** points of `entity` (or its attribute) for the last `windowMs`; undefined until loaded – `onReady` fires then */
export function recentTemps(
  hass: HomeAssistant,
  entity: string,
  attribute: string | undefined,
  windowMs: number,
  onReady: () => void,
): Array<{ t: number; v: number }> | undefined {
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

type Raw = Record<string, Array<{ s?: string; a?: Record<string, unknown>; lu?: number; lc?: number }>>;

async function load(hass: HomeAssistant, entity: string, attribute: string | undefined, windowMs: number) {
  const end = new Date();
  try {
    const data = await hass.callWS<Raw>({
      type: 'history/history_during_period',
      start_time: new Date(end.getTime() - windowMs - 600_000).toISOString(),
      end_time: end.toISOString(),
      entity_ids: [entity],
      include_start_time_state: true,
      significant_changes_only: false,
      minimal_response: !attribute,
      no_attributes: !attribute,
    });
    return parseSeries(data[entity], attribute).filter((p) => !Number.isNaN(p.v));
  } catch {
    return undefined;
  }
}
