// An invented house with a history (#234): entries per entity, a recorder that answers like Home Assistant's, and a
// `hass` as it would look at a moment. Shared by the tests of the incident card.
import { lastIndexAt } from '../src/core/clock.js';
import type { RawEntry } from '../src/core/history.js';
import { dayStart } from '../src/core/day.js';
import { type Any, HOUR, MIN, hassOf } from './helpers.js';

export type Entry = RawEntry & { s: string; lu: number };

export class House {
  readonly series: Record<string, Entry[]> = {};
  /** restarts of Home Assistant: stopped, started */
  restarts: Array<[number, number]> = [];
  /** requests asked so far */
  asked: Any[] = [];

  constructor(
    /** what never changes about each entity: attributes, device, integration */
    readonly things: Record<string, { attributes?: Any; device?: string; platform?: string; via?: string }>,
    /** long-term statistics exist for these */
    readonly means: string[] = [],
  ) {
    for (const id in things) this.series[id] = [];
  }

  put(id: string, t: number, s: string, a?: Any): this {
    this.series[id].push({ s, lu: t / 1000, ...(a ? { a } : {}) });
    return this;
  }

  /** a state from `from` to `to`, afterwards what it was before */
  during(ids: string | string[], from: number, to: number, s: string): this {
    for (const id of [ids].flat()) {
      const list = this.series[id];
      const kept = list.filter((e) => e.lu * 1000 < from || e.lu * 1000 >= to);
      const back = list[lastIndexAt(list, to)];
      const attributes = this.attributesAt(id, to);
      kept.push({ s, lu: from / 1000 }, { s: back.s, lu: to / 1000, ...(attributes ? { a: attributes } : {}) });
      this.series[id] = kept.sort((x, y) => x.lu - y.lu);
    }
    return this;
  }

  private attributesAt(id: string, t: number): Any | undefined {
    const list = this.series[id];
    for (let i = lastIndexAt(list, t); i >= 0; i--) if (list[i].a) return list[i].a as Any;
    return undefined;
  }

  states(t: number): Any {
    const out: Any = {};
    for (const [id, list] of Object.entries(this.series)) {
      const i = lastIndexAt(list, t);
      if (i < 0) continue;
      let k = i;
      while (k > 0 && list[k - 1].s === list[i].s) k--;
      out[id] = { entity_id: id, state: list[i].s, attributes: { ...this.things[id].attributes, ...this.attributesAt(id, t) }, last_changed: new Date(list[k].lu * 1000).toISOString(), last_updated: new Date(list[i].lu * 1000).toISOString() };
    }
    return out;
  }

  /** `include_start_time_state`: the state at the start, dated at the start – as the recorder does */
  private answer(m: Any): Any {
    this.asked.push(m);
    const [from, to] = [Date.parse(m.start_time), Date.parse(m.end_time)];
    if (m.type === 'history/history_during_period') {
      return Object.fromEntries(
        m.entity_ids.flatMap((id: string) => {
          const list = this.series[id] ?? [];
          const i = lastIndexAt(list, from);
          const start = i >= 0 ? [{ s: list[i].s, lu: from / 1000, ...(this.attributesAt(id, from) ? { a: this.attributesAt(id, from) } : {}) }] : [];
          const rows = [...start, ...list.slice(i + 1, lastIndexAt(list, to) + 1)].map((e) => (m.no_attributes ? { s: e.s, lu: e.lu } : e));
          return rows.length ? [[id, rows]] : [];
        }),
      );
    }
    if (m.type === 'recorder/statistics_during_period') {
      const out: Any = {};
      for (const id of m.statistic_ids.filter((x: string) => this.means.includes(x))) {
        out[id] = [];
        for (let t = Math.ceil(from / 300_000) * 300_000; t < to; t += 300_000) {
          // a true mean over the period, like the recorder's
          const list = this.series[id];
          const values: number[] = [];
          for (let k = 0; k < 300_000; k += 20_000) {
            const i = lastIndexAt(list, t + k);
            if (i >= 0) values.push(Number(list[i].s));
          }
          if (values.length) out[id].push({ start: t, mean: values.reduce((a, b) => a + b, 0) / values.length });
        }
      }
      return out;
    }
    if (m.type === 'logbook/get_events') {
      const own = this.restarts.flatMap(([a, b]) => [{ when: a / 1000, name: 'Home Assistant', message: 'stopped', domain: 'homeassistant' }, { when: b / 1000, name: 'Home Assistant', message: 'started', domain: 'homeassistant' }]);
      return [...own, { when: from / 1000 + 1, name: 'Licht', message: 'started', domain: 'light' }].filter((e) => e.when * 1000 >= from && e.when * 1000 <= to);
    }
    return {};
  }

  hass(t: number): Any {
    const devices: Any = {};
    const entities: Any = {};
    for (const [id, x] of Object.entries(this.things)) {
      entities[id] = { entity_id: id, ...(x.device ? { device_id: x.device } : {}), ...(x.platform ? { platform: x.platform } : {}) };
      if (x.device) devices[x.device] = { id: x.device, name: x.device, ...devices[x.device], ...(x.via ? { via_device_id: x.via } : {}) };
    }
    return { ...hassOf(this.states(t)), entities, devices, config: { time_zone: 'Europe/Berlin' }, callWS: async (m: Any) => this.answer(m) };
  }
}

// ---------- the invented house: a Wednesday with known events ----------

export const TZ = 'Europe/Berlin';
export const DAY = 24 * HOUR;
/** Wednesday, 16 December 2026, midnight in Berlin */
export const D = dayStart(Date.parse('2026-12-16T12:00:00Z'), TZ);
export const at = (h: number, m = 0, s = 0): number => D + h * HOUR + m * MIN + s * 1000;

const ZIGBEE = ['licht', 'taster', 'stecker', 'lampe', 'fuehler'];
const MIELE = ['spueler', 'waschmaschine', 'trockner', 'ofen'];

export function house(): House {
  const things: Any = {
    'climate.buero': { attributes: { friendly_name: 'Büro', hvac_modes: ['off', 'heat'] }, device: 'thermostat', platform: 'homematicip_local' },
    'binary_sensor.fenster': { attributes: { friendly_name: 'Fenster', device_class: 'window' }, device: 'kontakt', platform: 'homematicip_local' },
    'sensor.feuchte': { attributes: { friendly_name: 'Feuchte', device_class: 'humidity', unit_of_measurement: '%', state_class: 'measurement' }, device: 'thermostat', platform: 'homematicip_local' },
    'binary_sensor.rauch': { attributes: { friendly_name: 'Rauchmelder', device_class: 'smoke' }, device: 'melder', platform: 'homematicip_local' },
    'sensor.kuehlschrank': { attributes: { friendly_name: 'Kühlschrank' }, device: 'kuehlschrank', platform: 'cloud' },
    'sensor.leistung': { attributes: { friendly_name: 'Leistung', device_class: 'power', unit_of_measurement: 'W', state_class: 'measurement' }, device: 'zaehler', platform: 'mqtt' },
    'binary_sensor.bridge': { attributes: { friendly_name: 'Bridge', device_class: 'connectivity' }, device: 'gateway', platform: 'mqtt' },
    'weather.home': { attributes: { friendly_name: 'Zuhause' }, platform: 'met' },
  };
  for (const x of ZIGBEE) things[`switch.${x}`] = { attributes: { friendly_name: x }, device: x, platform: 'mqtt', via: 'gateway' };
  for (const x of MIELE) things[`sensor.${x}`] = { attributes: { friendly_name: x }, device: x, platform: 'miele' };
  const h = new House(things, ['sensor.leistung']);
  for (let t = D - 9 * DAY; t <= D + 2 * DAY; t += 10 * MIN) {
    h.put('climate.buero', t, 'heat', { current_temperature: 21 + (t / (10 * MIN)) % 2 / 10, temperature: 21, hvac_action: 'idle' });
    h.put('sensor.feuchte', t + MIN, String(46 + ((t / (10 * MIN)) % 3)));
    if (t % HOUR === 0) h.put('weather.home', t, 'cloudy', { temperature: 3 + ((t / HOUR) % 2), humidity: 80 });
  }
  for (let t = D - 2 * DAY; t <= D + 2 * DAY; t += 20_000) h.put('sensor.leistung', t, String(200 + (t / 20_000) % 7));
  const early = D - 8 * DAY;
  for (const id of ['binary_sensor.fenster', 'binary_sensor.rauch']) h.put(id, early, 'off');
  h.put('binary_sensor.bridge', early, 'on').put('sensor.kuehlschrank', early, 'in_use');
  for (const x of ZIGBEE) h.put(`switch.${x}`, early, 'on');
  for (const x of MIELE) h.put(`sensor.${x}`, early, 'off');

  h.during('binary_sensor.fenster', at(7), at(7, 35), 'on'); // forgotten
  h.during('binary_sensor.fenster', at(12), at(12, 6), 'on'); // proper airing
  h.during('binary_sensor.fenster', at(23, 30), at(24, 30), 'on'); // over midnight
  h.during('sensor.feuchte', at(8), at(9, 30), '78');
  h.during('sensor.leistung', at(10, 40), at(10, 43), '4100'); // three minutes of yellow: a trifle
  h.during('binary_sensor.rauch', at(19, 1, 10), at(19, 2, 20), 'on'); // between two 5-minute points
  h.during('sensor.kuehlschrank', at(9, 5), at(9, 15), 'unavailable');
  h.during('sensor.kuehlschrank', at(11, 18), at(11, 30), 'unavailable');
  h.during('sensor.kuehlschrank', at(11, 34), at(11, 36), 'unavailable'); // 4 minutes later: the same outage
  h.during('sensor.kuehlschrank', at(12, 45), at(12, 55), 'unavailable');
  h.during('binary_sensor.bridge', at(14, 5), at(14, 40), 'off');
  h.during(ZIGBEE.map((x) => `switch.${x}`), at(14, 5, 20), at(14, 40, 10), 'unavailable');
  h.during(MIELE.map((x) => `sensor.${x}`), at(16), at(16, 6), 'unavailable');
  h.during('sensor.trockner', at(17), at(17, 20), 'unavailable'); // on its own
  h.during('sensor.leistung', at(20), at(20, 30), '4200');
  // Home Assistant restarts at 3:00: at the start only the slow integrations are "unavailable" – the oven a quarter of an hour
  h.restarts.push([at(2, 59, 10), at(3)]);
  h.during([...ZIGBEE.map((x) => `switch.${x}`), 'sensor.spueler', 'sensor.waschmaschine', 'sensor.trockner'], at(3), at(3, 7), 'unavailable');
  // the provider's nightly reconnect: cloud and router gone for a minute
  h.during([...MIELE.map((x) => `sensor.${x}`), ...ZIGBEE.map((x) => `switch.${x}`)], at(4, 12), at(4, 13), 'unavailable');
  h.during('sensor.ofen', at(3), at(3, 15), 'unavailable');
  return h;
}

export const CARDS: Any[] = [
  { type: 'custom:not-another-room-card', name: 'Büro', header: [{ channels: [{ climate: 'climate.buero' }] }, { entity: 'sensor.feuchte' }], windows: ['binary_sensor.fenster'], elements: [{ entity: 'binary_sensor.fenster' }] },
  { type: 'custom:not-another-room-card', name: 'Küche', elements: [{ entity: 'sensor.kuehlschrank' }, ...MIELE.map((x) => ({ entity: `sensor.${x}` }))] },
  { type: 'custom:not-another-room-card', name: 'Keller', elements: [{ entity: 'binary_sensor.rauch' }, { entity: 'sensor.leistung', color: { steps: [{ from: 0, color: 'neutral' }, { from: 4000, color: 'warn' }] } }] },
  { type: 'custom:not-another-room-card', name: 'Flur', elements: ZIGBEE.map((x) => ({ entity: `switch.${x}` })) },
  // the fridge once more: the same device on two cards is one entry
  { type: 'custom:not-another-device-card', entity: 'sensor.kuehlschrank' },
];
