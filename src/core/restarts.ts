// When Home Assistant restarted (#234). At the start it writes "unavailable" for every entity whose integration is not
// ready yet – a minute later all is well. Only the logbook knows that this was a restart and no outage.
import type { HomeAssistant } from './types.js';
import type { Restart } from './incidents.js';

const MIN = 60_000;
/** that many entities gone within two minutes are worth a look into the logbook */
const MANY = 3;

/** moments at which several entities disappeared together (sorted, ms) */
export function suspicious(gone: number[]): number[] {
  const list = [...gone].sort((a, b) => a - b);
  const out: number[] = [];
  for (let i = 0; i < list.length; ) {
    let n = i;
    while (n < list.length && list[n] - list[i] <= 2 * MIN) n++;
    if (n - i >= MANY) out.push(list[i]);
    i = n;
  }
  return out;
}

/** asks the logbook around these moments – short stretches, a whole day would be large */
export async function restartsAt(hass: HomeAssistant, moments: number[]): Promise<Restart[]> {
  const found = await Promise.all(
    moments.map(async (t): Promise<Restart[]> => {
      try {
        const list = await hass.callWS<Array<{ when: number; domain?: string; message?: string }>>({
          type: 'logbook/get_events',
          start_time: new Date(t - 15 * MIN).toISOString(),
          end_time: new Date(t + 2 * MIN).toISOString(),
        });
        const own = (Array.isArray(list) ? list : []).filter((e) => e.domain === 'homeassistant');
        const starts = own.filter((e) => e.message === 'started').map((e) => e.when * 1000);
        const stops = own.filter((e) => e.message === 'stopped').map((e) => e.when * 1000);
        return starts.map((to) => ({ from: Math.max(...stops.filter((s) => s < to), -Infinity), to })).map((r) => ({ from: Number.isFinite(r.from) ? r.from : r.to, to: r.to }));
      } catch {
        return []; // no logbook: the outages stay in the list
      }
    }),
  );
  const seen = new Set<number>();
  return found.flat().filter((r) => !seen.has(r.to) && seen.add(r.to));
}
