// B2 part 2 (#169): characterisation of the header temperature traffic light (tone + sentence) before the
// decision moves from the card into the core. Every branch: base tones, heating-only rules by season, window
// open/closed, catching up for too long ("stuck"), not reaching the setpoint and brief excursions (from the
// short temperature history), summer heat with tips. The fixtures have no history – these cases need it.
// Written against the card as it was; after the move they must give the same tone and the same words.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { AnotherRoomCard } from '../src/cards/room-card.js';

type Any = Record<string, any>;

const NOW = Date.parse('2026-12-14T12:00:00.000Z');
const MIN = 60_000;
const HOUR = 3_600_000;
let serial = 0;

interface Case {
  current: number;
  target: number;
  /** hvac_action of the thermostat */
  action?: 'heating' | 'idle' | 'cooling';
  hvac?: string;
  /** thermostat can cool (hvac_modes with cool) */
  cool?: boolean;
  /** heating season as the card sees it (unknown: no outdoor data – treated like the heating season) */
  season?: 'heating' | 'transition' | 'summer' | 'unknown';
  /** window contact: state and minutes since the last change */
  window?: { on: boolean; minutes: number };
  /** room temperature over the last 2 h (oldest first, one value every 5 min) */
  history?: number[];
  settling?: boolean;
  stuck?: { stuck: boolean; lastAt?: number };
  stuckAfter?: string | false;
  outdoor?: number;
  shade?: boolean;
  semantics?: string;
  /** the system's temperature unit – thermostat and weather values are then given in it (#202) */
  unit?: '°F';
}

function setup(c: Case): { card: Any; h: Any } {
  const id = `climate.raum_${++serial}`;
  const states: Any = {
    [id]: {
      state: c.hvac ?? 'heat',
      attributes: {
        friendly_name: 'Thermostat',
        current_temperature: c.current,
        temperature: c.target,
        hvac_action: c.action ?? 'idle',
        hvac_modes: c.cool ? ['off', 'heat', 'cool'] : ['off', 'heat'],
      },
    },
  };
  if (c.window) {
    states['binary_sensor.fenster'] = {
      state: c.window.on ? 'on' : 'off',
      last_changed: new Date(NOW - c.window.minutes * MIN).toISOString(),
      attributes: { device_class: 'window', friendly_name: 'Fenster Süd' },
    };
  }
  if (c.outdoor !== undefined) states['weather.home'] = { state: 'sunny', attributes: { temperature: c.outdoor, ...(c.unit ? { temperature_unit: c.unit } : {}), humidity: 50, friendly_name: 'Zuhause' } };
  if (c.shade) states['cover.rollo'] = { state: 'open', attributes: { friendly_name: 'Rollo' } };
  for (const [k, s] of Object.entries(states)) states[k] = { entity_id: k, last_changed: new Date(NOW).toISOString(), last_updated: new Date(NOW).toISOString(), ...(s as Any) };
  const history = (c.history ?? []).map((v, i, a) => ({ a: { current_temperature: v }, lu: (NOW - (a.length - 1 - i) * 5 * MIN) / 1000 }));
  const hass: Any = {
    states,
    entities: {},
    devices: {},
    areas: {},
    language: 'de',
    locale: { language: 'de', number_format: 'language', time_format: '24' },
    config: { version: '2026.12.0', unit_system: { temperature: c.unit ?? '°C' } },
    user: { is_admin: true },
    formatEntityState: (s: Any) => s.state,
    formatEntityAttributeValue: (s: Any, a: string, v?: unknown) => String(v ?? s.attributes?.[a]),
    formatEntityAttributeName: (_s: Any, a: string) => a,
    callService: async () => undefined,
    callWS: async (msg: Any) => (msg.type === 'history/history_during_period' && msg.entity_ids?.[0] === id ? { [id]: history } : {}),
  };
  const card: Any = new AnotherRoomCard();
  card.setConfig({
    type: 'custom:not-another-room-card',
    name: 'Raum',
    header: [{ channels: [{ climate: id }], ...(c.semantics ? { deviation_semantics: c.semantics } : {}) }],
    elements: c.shade ? ['cover.rollo'] : [],
    ...(c.window ? { windows: ['binary_sensor.fenster'] } : {}),
    outdoor: c.outdoor !== undefined ? 'weather.home' : false,
    ...(c.stuckAfter !== undefined ? { stuck_after: c.stuckAfter } : {}),
  });
  card.hass = hass;
  // the history-backed lookups stay in the card – here they answer directly
  card._targetChanged = () => c.settling ?? false;
  card._stuck = () => c.stuck;
  card._season = () => (c.season === 'unknown' ? undefined : (c.season ?? 'heating'));
  return { card, h: card._model.header[0] };
}

/** tone and sentence, as the card shows them (second call: the temperature history has loaded) */
async function verdict(c: Case): Promise<[string?, string?]> {
  const { card, h } = setup(c);
  // as the card reads it: thermostats in the system's unit (#202)
  const r = () => card._readChannel(h.channel);
  card._regulationTone(h, r());
  await new Promise((res) => setTimeout(res, 0));
  await new Promise((res) => setTimeout(res, 0));
  return card._regulationTone(h, r());
}

const flat = (v: number): number[] => Array.from({ length: 25 }, () => v);

const CASES: Array<[string, Case, [string?, string?]]> = [
  ['heating off: no traffic light', { current: 18, target: 21, hvac: 'off' }, []],
  ['not a comfort channel: no traffic light', { current: 18, target: 21, semantics: 'limit' }, []],
  ['within 0.5 K: ok', { current: 21.3, target: 21 }, ['tone-ok', 'Regelung hält den Sollwert · +0,3 K Regelabweichung']],
  ['heat+cool device, 0.8 K too warm: amber', { current: 21.8, target: 21, cool: true }, ['tone-warn', 'Zu warm · +0,8 K Regelabweichung']],
  ['heat+cool device, 1.5 K too cold, idle: red', { current: 19.5, target: 21, cool: true }, ['tone-crit', 'Zu kalt · −1,5 K Regelabweichung']],
  ['heating, 1.5 K below: correcting (amber)', { current: 19.5, target: 21, action: 'heating' }, ['tone-warn', 'Heizung regelt nach · −1,5 K Regelabweichung']],
  // #186: nothing the heating could do – green (summer setpoints, night setback)
  ['heating only, warmer and resting: green', { current: 22.5, target: 21 }, ['tone-ok', 'Wärmer als der Sollwert – Heizung ruht · +1,5 K Regelabweichung']],
  ['… setpoint just lowered: says so', { current: 22.5, target: 21, settling: true }, ['tone-ok', 'Sollwert abgesenkt – der Raum kühlt langsam ab · +1,5 K Regelabweichung']],
  ['heating only, warmer although heating: red', { current: 22.5, target: 21, action: 'heating', stuckAfter: false }, ['tone-crit', 'Zu warm, obwohl geheizt wird – Ventil oder Heizkurve prüfen · +1,5 K Regelabweichung']],
  ['heating only, too cold and not heating, season: red', { current: 19.5, target: 21 }, ['tone-crit', 'Zu kalt, die Heizung heizt nicht (Heizsaison) · −1,5 K Regelabweichung']],
  ['… transition time: amber', { current: 19.5, target: 21, season: 'transition' }, ['tone-warn', 'Zu kalt, die Heizung heizt nicht – Übergangszeit · −1,5 K Regelabweichung']],
  ['… summer: nothing to report', { current: 19.5, target: 21, season: 'summer' }, ['tone-ok', 'Kühler als der Sollwert – außerhalb der Heizsaison · −1,5 K Regelabweichung']],
  ['brief excursion in the window: ok', { current: 20.2, target: 21, history: [...flat(21), 20.2] }, ['tone-ok', 'Nur kurz daneben, sonst am Sollwert · −0,8 K Regelabweichung']],
  ['heating for the whole window, flat: not reaching (red)', { current: 19.5, target: 21, action: 'heating', history: flat(19.5), stuckAfter: false }, ['tone-crit', 'Heizt, aber die Temperatur steigt nicht – Vorlauf, Ventil oder Pumpe prüfen · −1,5 K Regelabweichung']],
  ['… but the setpoint just changed: correcting', { current: 19.5, target: 21, action: 'heating', history: flat(19.5), settling: true, stuckAfter: false }, ['tone-warn', 'Heizung regelt nach · −1,5 K Regelabweichung']],
  ['window open while heating: amber', { current: 19.5, target: 21, action: 'heating', window: { on: true, minutes: 12 } }, ['tone-warn', 'Fenster offen – die Heizung läuft! · −1,5 K Regelabweichung']],
  ['window open, resting: ok', { current: 19.5, target: 21, window: { on: true, minutes: 12 } }, ['tone-ok', 'Fenster seit 12 min offen – Heizung ruht']],
  ['window open, resting, setpoint lowered: ok', { current: 19.5, target: 17, window: { on: true, minutes: 20 } }, ['tone-ok', 'Fenster seit 20 min offen – Sollwert abgesenkt, Heizung ruht']],
  // #186/#199: heating season – open longer than 1.5 × the shock-ventilation time (no outdoor value: from 23 min)
  ['window open 2 h in the heating season: amber', { current: 19.5, target: 17, window: { on: true, minutes: 125 } }, ['tone-warn', 'Fenster seit 2 h offen – der Raum kühlt aus']],
  ['… cold outside: from 1.5 × the 3–5 min', { current: 19.5, target: 21, window: { on: true, minutes: 12 }, outdoor: -2 }, ['tone-warn', 'Fenster seit 12 min offen – der Raum kühlt aus, Stoßlüften 3–5 min reicht']],
  ['… in summer an open window stays green', { current: 24, target: 21, season: 'summer', window: { on: true, minutes: 125 } }, ['tone-ok', 'Fenster seit 2 h offen – Sollwert abgesenkt, Heizung ruht']],
  ['window closed 10 min ago, still cold: ok', { current: 19.5, target: 21, window: { on: false, minutes: 10 } }, ['tone-ok', 'Fenster wieder zu – der Raum wärmt sich auf · −1,5 K Regelabweichung']],
  ['window closed long ago: back to normal', { current: 19.5, target: 21, window: { on: false, minutes: 45 } }, ['tone-crit', 'Zu kalt, die Heizung heizt nicht (Heizsaison) · −1,5 K Regelabweichung']],
  ['correcting for 24 h, never reached: red + never', { current: 19.5, target: 21, action: 'heating', stuck: { stuck: true } }, ['tone-crit', 'Erreicht den Sollwert seit 24 h nicht – Heizkurve, Vorlauf oder Ventil prüfen · −1,5 K Regelabweichung · Sollwert im Zeitraum nie erreicht']],
  ['… in the transition time: amber', { current: 19.5, target: 21, action: 'heating', season: 'transition', stuck: { stuck: true, lastAt: NOW - 30 * HOUR } }, ['tone-warn', 'Erreicht den Sollwert seit 24 h nicht – Heizanlage schon im Sommerbetrieb? · −1,5 K Regelabweichung · Sollwert zuletzt erreicht vor 30 Stunden']],
  ['… season unknown (no outdoor data): red like the heating season', { current: 19.5, target: 21, action: 'heating', season: 'unknown', stuck: { stuck: true, lastAt: NOW - 30 * HOUR } }, ['tone-crit', 'Erreicht den Sollwert seit 24 h nicht – Heizkurve, Vorlauf oder Ventil prüfen · −1,5 K Regelabweichung · Sollwert zuletzt erreicht vor 30 Stunden']],
  ['… cooling, stuck: always red', { current: 26.5, target: 24, action: 'cooling', cool: true, season: 'summer', stuckAfter: '12h', stuck: { stuck: true, lastAt: NOW - 20 * HOUR } }, ['tone-crit', 'Erreicht den Sollwert seit 12 h nicht – Heizkurve, Vorlauf oder Ventil prüfen · +2,5 K Regelabweichung · Sollwert zuletzt erreicht vor 20 Stunden']],
  ['correcting, not stuck, last reached 5 h ago: note', { current: 19.5, target: 21, action: 'heating', stuck: { stuck: false, lastAt: NOW - 5 * HOUR } }, ['tone-warn', 'Heizung regelt nach · −1,5 K Regelabweichung · Sollwert zuletzt erreicht vor 5 Stunden']],
  ['correcting, not stuck, reached 2 h ago: no note', { current: 19.5, target: 21, action: 'heating', stuck: { stuck: false, lastAt: NOW - 2 * HOUR } }, ['tone-warn', 'Heizung regelt nach · −1,5 K Regelabweichung']],
  ['summer heat, all tips', { current: 27, target: 26, cool: true, season: 'summer', shade: true, outdoor: 22 }, ['tone-warn', 'Warm (27,0°) – tagsüber verschatten, jetzt lüften – draußen ist es kühler, Kühlen möglich · Zu warm · +1,0 K Regelabweichung']],
  ['summer heat, but red regulation wins: no heat note', { current: 27, target: 24, cool: true, season: 'summer', shade: true, outdoor: 22 }, ['tone-crit', 'Zu warm · +3,0 K Regelabweichung']],
  ['summer heat while cooling, warmer outside', { current: 26.4, target: 26, action: 'cooling', cool: true, season: 'summer', outdoor: 30 }, ['tone-warn', 'Warm (26,4°) – abends oder nachts lüften, kühlt · Regelung hält den Sollwert · +0,4 K Regelabweichung']],
  ['summer heat, heating only, no outdoor', { current: 26.2, target: 21, season: 'summer' }, ['tone-warn', 'Warm (26,2°) – abends oder nachts lüften · Wärmer als der Sollwert – Heizung ruht · +5,2 K Regelabweichung']],
  // #202: °F – the same verdicts as in °C, deviations shown in °F
  ['°F, 0.2 K off: ok', { current: 70.2, target: 69.8, unit: '°F' }, ['tone-ok', 'Regelung hält den Sollwert · +0,4 °F Regelabweichung']],
  ['°F, heat+cool device, 0.8 K too warm: amber (not red)', { current: 71.4, target: 70, cool: true, unit: '°F' }, ['tone-warn', 'Zu warm · +1,4 °F Regelabweichung']],
  ['°F, heating, 1.5 K below: correcting', { current: 67.3, target: 70, action: 'heating', unit: '°F' }, ['tone-warn', 'Heizung regelt nach · −2,7 °F Regelabweichung']],
  // 0.27 °F/h = 0.15 K/h: too slow for a radiator (0.2 K/h) – in °F it would pass as "rising"
  ['°F, heating slowly (0.15 K/h): not reaching', { current: 66.54, target: 70, action: 'heating', history: Array.from({ length: 25 }, (_, i) => 66 + 0.0225 * i), stuckAfter: false, unit: '°F' }, ['tone-crit', 'Heizt, aber die Temperatur steigt nicht – Vorlauf, Ventil oder Pumpe prüfen · −3,5 °F Regelabweichung']],
  ['°F, 77 °F (25 °C) in summer: no heat note', { current: 77, target: 76.5, cool: true, season: 'summer', unit: '°F' }, ['tone-ok', 'Regelung hält den Sollwert · +0,5 °F Regelabweichung']],
  ['°F, summer heat 80.6 °F (27 °C), 68 °F outside', { current: 80.6, target: 79, cool: true, season: 'summer', shade: true, outdoor: 68, unit: '°F' }, ['tone-warn', 'Warm (80,6°) – tagsüber verschatten, jetzt lüften – draußen ist es kühler, Kühlen möglich · Zu warm · +1,6 °F Regelabweichung']],
];

for (const [name, c, want] of CASES) {
  test(`regulation: ${name}`, async () => {
    mock.timers.enable({ apis: ['Date'], now: NOW });
    try {
      const got = await verdict(c);
      if (process.env.RECORD === '1') console.log(JSON.stringify([name, got]));
      assert.deepEqual(got, want);
    } finally {
      mock.timers.reset();
    }
  });
}
