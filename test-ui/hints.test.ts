// B2 part 3 (#169): characterisation of the remaining "why is this coloured" rules before they move onto Reason –
// humidity and CO₂ header icons (tone + tooltip), the hint line under the header values (mould risk, airing advice,
// its colour), the climate box and the fridge/freezer advice in the detail window, and the safety banner.
// Written against the card as it was; afterwards the same colours and the same words.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { AnotherRoomCard } from '../src/cards/room-card.js';
import { ArcDetailSheet } from '../src/sheet/detail-sheet.js';

type Any = Record<string, any>;

const NOW = Date.parse('2026-12-14T12:00:00.000Z');
const MIN = 60_000;
// the short CO₂ history is cached per entity – every room gets its own sensor
let serial = 0;

/** a template as plain markup with every value filled in (attributes included) */
function flat(v: unknown): string {
  if (v === null || v === undefined || typeof v === 'symbol' || typeof v === 'boolean' || typeof v === 'function') return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (Array.isArray(v)) return v.map(flat).join('');
  const t = v as Any;
  if (Array.isArray(t.strings) && Array.isArray(t.values)) return t.strings.map((s: string, i: number) => s + (i < t.values.length ? flat(t.values[i]) : '')).join('');
  return '';
}
/** visible text of a template */
const text = (v: unknown): string => flat(v).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
/** classes of the first element with this class */
const classesOf = (v: unknown, cls: string): string => new RegExp(`class="([^"]*\\b${cls}\\b[^"]*)"`).exec(flat(v))?.[1].replace(/\s+/g, ' ').trim() ?? '';

interface Room {
  temp?: number;
  rh?: number;
  co2?: number;
  /** CO₂ readings of the last 20 min (oldest first, one every 5 min) */
  co2History?: number[];
  outdoor?: { temp: number; rh: number };
  season?: 'heating' | 'summer';
  alarms?: Record<string, string>;
  /** a window contact of the room, open for this many minutes */
  windowOpen?: number;
}

function hassOf(states: Any, history: Any = {}): Any {
  for (const [k, s] of Object.entries(states)) states[k] = { entity_id: k, last_changed: new Date(NOW).toISOString(), last_updated: new Date(NOW).toISOString(), attributes: {}, ...(s as Any) };
  return {
    states,
    entities: {},
    devices: {},
    areas: {},
    language: 'de',
    locale: { language: 'de', number_format: 'language', time_format: '24' },
    config: { version: '2026.12.0', unit_system: { temperature: '°C' } },
    user: { is_admin: true },
    formatEntityState: (s: Any) => s.state,
    formatEntityAttributeValue: (s: Any, a: string, v?: unknown) => String(v ?? s.attributes?.[a]),
    formatEntityAttributeName: (_s: Any, a: string) => a,
    callService: async () => undefined,
    callWS: async (msg: Any) => (msg.type === 'history/history_during_period' ? Object.fromEntries((msg.entity_ids ?? []).map((id: string) => [id, history[id] ?? []])) : {}),
  };
}

function room(r: Room): Any {
  const co2 = `sensor.co2_${++serial}`;
  const states: Any = {
    'climate.wz': { state: 'heat', attributes: { friendly_name: 'Thermostat', current_temperature: r.temp ?? 21, temperature: 21, hvac_action: 'idle', hvac_modes: ['off', 'heat'] } },
  };
  if (r.rh !== undefined) states['sensor.rh'] = { state: String(r.rh), attributes: { device_class: 'humidity', unit_of_measurement: '%', friendly_name: 'Feuchte' } };
  if (r.co2 !== undefined) states[co2] = { state: String(r.co2), attributes: { device_class: 'carbon_dioxide', unit_of_measurement: 'ppm', friendly_name: 'CO2' } };
  if (r.outdoor) states['weather.home'] = { state: 'cloudy', attributes: { temperature: r.outdoor.temp, humidity: r.outdoor.rh, friendly_name: 'Zuhause' } };
  for (const [id, dc] of Object.entries(r.alarms ?? {})) states[id] = { state: 'on', attributes: { device_class: dc, friendly_name: id.split('.')[1] } };
  if (r.windowOpen !== undefined) states['binary_sensor.fenster'] = { state: 'on', last_changed: new Date(NOW - r.windowOpen * MIN).toISOString(), attributes: { device_class: 'window', friendly_name: 'Fenster' } };
  const history = r.co2History ? { [co2]: r.co2History.map((v, i, a) => ({ s: String(v), lu: (NOW - (a.length - 1 - i) * 5 * MIN) / 1000 })) } : {};
  const card: Any = new AnotherRoomCard();
  card.setConfig({
    type: 'custom:not-another-room-card',
    name: 'Wohnzimmer',
    header: [{ channels: [{ climate: 'climate.wz' }] }, ...(r.rh !== undefined ? ['sensor.rh'] : []), ...(r.co2 !== undefined ? [co2] : [])],
    elements: Object.keys(r.alarms ?? {}),
    season: r.season ?? 'heating',
    outdoor: r.outdoor ? 'weather.home' : false,
    ...(r.windowOpen !== undefined ? { windows: ['binary_sensor.fenster'] } : {}),
  });
  card.hass = hassOf(states, history);
  card._co2 = co2;
  return card;
}

/** twice: the first call starts loading the short CO₂ history */
async function twice<T>(f: () => T): Promise<T> {
  f();
  await new Promise((res) => setTimeout(res, 0));
  await new Promise((res) => setTimeout(res, 0));
  return f();
}

function withClock(name: string, fn: () => Promise<void> | void): void {
  test(name, async () => {
    mock.timers.enable({ apis: ['Date'], now: NOW });
    try {
      await fn();
    } finally {
      mock.timers.reset();
    }
  });
}

const header = (card: Any, entity: string): [Any, Any] => [card._model.header.find((h: Any) => h.entity === entity), card.hass.states[entity]];

withClock('humidity icon (#186): green inside 40–60 %, amber when too humid for the walls or below 35 %', () => {
  const tone = (rh: number) => {
    const c = room({ rh });
    return c._comfortTone(...header(c, 'sensor.rh'));
  };
  assert.deepEqual(tone(50), ['tone-ok', 'Luftfeuchte 50 % – im Komfortbereich 40–60 %']);
  assert.deepEqual(tone(37), [undefined, 'Luftfeuchte 37 % – etwas trocken (unter 40 %)']);
  assert.deepEqual(tone(33), ['tone-warn', 'Luftfeuchte 33 % – zu trocken (unter 35 %)']);
  // without an outdoor value the room air decides: above 60 % the mould risk is raised → amber
  assert.deepEqual(tone(66), ['tone-warn', 'Luftfeuchte 66 % – zu feucht (über 60 %) · Schimmelrisiko erhöht']);
  // well insulated, mild outside: 62 % with a low mould risk is a quiet note
  const c = room({ rh: 62, outdoor: { temp: 12, rh: 70 } });
  c._model.surfaceFactor = 0.87;
  assert.deepEqual(c._comfortTone(...header(c, 'sensor.rh')), [undefined, 'Luftfeuchte 62 % – etwas feucht (über 60 %), Schimmelrisiko gering']);
});

withClock('CO₂ icon: green below 1000, advice only up to 15 min above 2000, then amber – never red', async () => {
  const tone = async (co2: number, co2History?: number[]) => {
    const c = room({ co2, co2History });
    return twice(() => c._comfortTone(...header(c, c._co2)));
  };
  assert.deepEqual(await tone(800), ['tone-ok', 'CO₂ 800 ppm – Luft gut (unter 1000 ppm)']);
  assert.deepEqual(await tone(1200), [undefined, 'CO₂ 1.200 ppm – Luft verbraucht, kurz lüften']);
  assert.deepEqual(await tone(2300, [1500, 2300]), [undefined, 'CO₂ 2.300 ppm – Luft schlecht, lüften']);
  assert.deepEqual(await tone(2400, [2200, 2300, 2350, 2400, 2400]), ['tone-warn', 'CO₂ 2.400 ppm seit über 15 min – Luft schlecht, jetzt lüften']);
});

withClock('hint line (#193): only yellow/red and advice – quiet when all is fine; mould from room air or the coldest wall', async () => {
  const eqL = (got: unknown, want: unknown) => (process.env.RECORD === '1' ? console.log('LINE', JSON.stringify(got)) : assert.deepEqual(got, want));
  const line = async (r: Room) => {
    const c = room(r);
    const t = await twice(() => c._insightLine());
    return [classesOf(t, 'r-insight'), text(t)];
  };
  // all fine: no line at all ("mould risk low" stays in the detail window)
  eqL(await line({ rh: 55 }), ['', '']);
  eqL(await line({ rh: 65 }), ['r-insight risk-raised', 'Schimmelrisiko erhöht']);
  eqL(await line({ rh: 72 }), ['r-insight risk-high', 'Schimmelrisiko hoch']);
  // cold outside: the coldest wall decides – and airing helps: −5 °C / 80 % would be 14 % at 21 °C (#205)
  eqL(await line({ rh: 60, outdoor: { temp: -5, rh: 80 } }), ['r-insight risk-high', 'Schimmelrisiko hoch · Lüften hilft – Außenluft wäre hier 14 %']);
  eqL(await line({ rh: 50, outdoor: { temp: 2, rh: 80 } }), ['', '']);
  // CO₂: advice with minutes from the outdoor temperature; sustained bad air is a message (amber)
  eqL(await line({ rh: 50, co2: 1200, outdoor: { temp: 3, rh: 80 } }), ['r-insight risk-low', 'Luft verbraucht – kurz lüften (3–5 min Stoßlüften)']);
  eqL(await line({ rh: 50, co2: 2400, co2History: [2200, 2300, 2350, 2400, 2400] }), ['r-insight risk-raised', 'Luft schlecht – jetzt lüften']);
  eqL(await line({ rh: 50, co2: 2300, co2History: [1500, 2300] }), ['r-insight risk-low', 'Luft schlecht – jetzt lüften']);
  // humid and stale: one advice for both
  eqL(await line({ rh: 66, co2: 1200, outdoor: { temp: 10, rh: 70 } }), ['r-insight risk-raised', 'Schimmelrisiko erhöht · CO₂ und Feuchte hoch – lüften (10–15 min Stoßlüften)']);
  // summer too: a raised mould risk is a message (#193 – before, the summer line showed airing only)
  eqL(await line({ rh: 72, co2: 1200, season: 'summer' }), ['r-insight risk-high', 'Schimmelrisiko hoch · CO₂ und Feuchte hoch – lüften']);
  eqL(text(await twice(() => room({ rh: 72, season: 'summer' })._insightLine())), 'Schimmelrisiko hoch');
});

withClock('open window (#199): no airing tips while it is open – "close it" when the outside air is wetter; long open from 1.5 × the airing time', async () => {
  const eqL = (got: unknown, want: unknown) => (process.env.RECORD === '1' ? console.log('LINE', JSON.stringify(got)) : assert.deepEqual(got, want));
  const line = async (r: Room) => {
    const c = room(r);
    const t = await twice(() => c._insightLine());
    return [classesOf(t, 'r-insight'), text(t)];
  };
  const boxOf = (r: Room) => {
    const c = room(r);
    const sheet: Any = Object.create(ArcDetailSheet.prototype);
    Object.defineProperty(sheet, 'hass', { value: c.hass });
    return text(sheet._renderInsight(c._headerSheet('control').climate));
  };
  // humid room, dry cold air outside: airing helps – but the window is open already (test round #411: bedroom)
  eqL(await line({ rh: 60, outdoor: { temp: -5, rh: 80 } }), ['r-insight risk-high', 'Schimmelrisiko hoch · Lüften hilft – Außenluft wäre hier 14 %']);
  eqL(await line({ rh: 60, outdoor: { temp: -5, rh: 80 }, windowOpen: 5 }), ['r-insight risk-high', 'Schimmelrisiko hoch']);
  assert.match(boxOf({ rh: 60, outdoor: { temp: -5, rh: 80 }, windowOpen: 5 }), /Fenster offen – die Feuchte sinkt, draußen ist die Luft trockener/);
  // stale air: no "air briefly" while the window is open
  eqL(await line({ rh: 50, co2: 1200, outdoor: { temp: 3, rh: 80 }, windowOpen: 2 }), ['', '']);
  // summer, the air outside holds more water: 25 °C / 80 % would be over 100 % at 20 °C – it would condense
  eqL(await line({ temp: 20, rh: 70, season: 'summer', outdoor: { temp: 25, rh: 80 } }), ['r-insight risk-high', 'Schimmelrisiko hoch · Nicht lüften – Außenluft würde hier kondensieren']);
  eqL(await line({ temp: 20, rh: 70, season: 'summer', outdoor: { temp: 25, rh: 80 }, windowOpen: 5 }), ['r-insight risk-high', 'Schimmelrisiko hoch · Fenster schließen – Außenluft würde hier kondensieren']);
  // … and with a number below 100 % (22 °C / 70 % outside: 79 % at 20 °C)
  eqL(await line({ temp: 20, rh: 70, season: 'summer', outdoor: { temp: 22, rh: 70 } }), ['r-insight risk-high', 'Schimmelrisiko hoch · Nicht lüften – Außenluft wäre hier 79 %']);
  eqL(await line({ temp: 20, rh: 70, season: 'summer', outdoor: { temp: 22, rh: 70 }, windowOpen: 5 }), ['r-insight risk-high', 'Schimmelrisiko hoch · Fenster schließen – Außenluft wäre hier 79 %']);
  assert.match(boxOf({ temp: 20, rh: 70, season: 'summer', outdoor: { temp: 25, rh: 80 }, windowOpen: 5 }), /Fenster schließen – draußen ist die Luft feuchter/);
  // heating season at 8 °C outside: quiet up to 23 min, yellow from 24 (was 30)
  eqL(await line({ rh: 50, outdoor: { temp: 8, rh: 88 }, windowOpen: 23 }), ['', '']);
  eqL(await line({ rh: 50, outdoor: { temp: 8, rh: 88 }, windowOpen: 24 }), ['r-insight risk-raised', 'Fenster seit 24 min offen – kühlt aus']);
});

withClock('detail window climate box: tone (unheated never red), mould and wall humidity', () => {
  const box = (r: Room & { unheated?: boolean }) => {
    const c = room(r);
    const sheet: Any = Object.create(ArcDetailSheet.prototype);
    Object.defineProperty(sheet, 'hass', { value: c.hass });
    const t = sheet._renderInsight({ temp: { entity: 'climate.wz', attribute: 'current_temperature' }, rh: { entity: 'sensor.rh' }, outdoor: r.outdoor ? 'weather.home' : false, unheated: r.unheated });
    return [classesOf(t, 'insight'), text(t)];
  };
  const eq = (got: unknown, want: unknown) => (process.env.RECORD === '1' ? console.log('BOX', JSON.stringify(got)) : assert.deepEqual(got, want));
  eq(box({ rh: 50 }), ['insight ok', 'Luftfeuchte 50 % – im Komfortbereich 40–60 % Taupunkt 10,2 °C · Schimmelrisiko gering']);
  eq(box({ rh: 35 }), ['insight ok', 'Luftfeuchte 35 % – etwas trocken (unter 40 %) Taupunkt 5,0 °C · Schimmelrisiko gering']);
  eq(box({ rh: 65 }), ['insight warn', 'Luftfeuchte 65 % – zu feucht (über 60 %) Taupunkt 14,2 °C · Schimmelrisiko erhöht']);
  eq(box({ rh: 72 }), ['insight crit', 'Luftfeuchte 72 % – zu feucht (über 60 %) Taupunkt 15,8 °C · Schimmelrisiko hoch']);
  eq(box({ rh: 72, unheated: true }), [
    'insight warn',
    'Luftfeuchte 72 % – zu feucht (über 60 %) Taupunkt 15,8 °C · Schimmelrisiko hoch · unbeheizter Raum Hilft: Luftentfeuchter · lüften nur, wenn es draußen kühler und trockener ist · zeitweise heizen, z. B. mobiler Heizlüfter (kostet Strom)',
  ]);
  // the tip in numbers (#205): the outside air at room temperature, and the amount of water behind it
  eq(box({ rh: 60, outdoor: { temp: -5, rh: 80 } }), ['insight crit', 'Luftfeuchte 60 % – im Komfortbereich 40–60 % Taupunkt 12,9 °C · Schimmelrisiko hoch · an kalten Wandstellen ~98 % Lüften senkt die Feuchte – draußen ist die Luft trockener Draußen −5,0 °C und 80 % – bei 21,0 °C im Raum wären das 14 %, weniger als jetzt (60 %). Entscheidend ist die Wassermenge: draußen 2,7 g/m³, drinnen 11,0 g/m³.']);
});

withClock('detail window fridge/freezer advice: amber only when too warm', () => {
  const advice = (zones: Array<[string, number, number, string?]>) => {
    const states: Any = {};
    for (const [id, max, cur] of zones) states[id] = { state: 'cool', attributes: { friendly_name: id.split('.')[1], max_temp: max, current_temperature: cur, hvac_modes: ['cool', 'off'] } };
    const sheet: Any = Object.create(ArcDetailSheet.prototype);
    Object.defineProperty(sheet, 'hass', { value: hassOf(states) });
    const t = sheet._renderColdAdvice(zones.map(([entity, , , label]) => ({ entity, kind: 'climate', ...(label ? { label } : {}) })));
    return [classesOf(t, 'insight'), text(t)];
  };
  assert.deepEqual(advice([['climate.kuehl', 10, 5]]), ['insight ok', 'kuehl: im empfohlenen Bereich Empfehlung: Kühlschrank höchstens 7 °C, besser unter 5 °C · Gefrieren −18 °C']);
  assert.deepEqual(advice([['climate.kuehl', 10, 8, 'Kühlschrank'], ['climate.gefrier', -14, -22]]), [
    'insight warn',
    'Kühlschrank: wärmer als empfohlen (max. 7 °C) gefrier: kälter als nötig – −18 °C reichen Empfehlung: Kühlschrank höchstens 7 °C, besser unter 5 °C · Gefrieren −18 °C',
  ]);
  assert.deepEqual(advice([['climate.kuehl', 10, 2], ['climate.gefrier', -14, -15]]), [
    'insight warn',
    'kuehl: kälter als nötig – jedes Grad weniger kostet rund 6 % mehr Strom gefrier: wärmer als −18 °C Empfehlung: Kühlschrank höchstens 7 °C, besser unter 5 °C · Gefrieren −18 °C',
  ]);
});

withClock('fridge/freezer with their setpoint (#186): set warmer on purpose is a note, not holding it is amber', () => {
  const advice = (zones: Array<[string, number, number, number]>) => {
    const states: Any = {};
    for (const [id, max, cur, set] of zones) states[id] = { state: 'cool', attributes: { friendly_name: id.split('.')[1], max_temp: max, current_temperature: cur, temperature: set, hvac_modes: ['cool', 'off'] } };
    const sheet: Any = Object.create(ArcDetailSheet.prototype);
    Object.defineProperty(sheet, 'hass', { value: hassOf(states) });
    const t = sheet._renderColdAdvice(zones.map(([entity]) => ({ entity, kind: 'climate' })));
    return [classesOf(t, 'insight'), text(t)];
  };
  // Miele: fridge zone set to 8 °C on purpose and holding it
  assert.deepEqual(advice([['climate.kuehl', 9, 8.3, 8]]), [
    'insight ok',
    'kuehl: Sollwert 8 °C – empfohlen höchstens 7 °C Empfehlung: Kühlschrank höchstens 7 °C, besser unter 5 °C · Gefrieren −18 °C',
  ]);
  // not holding it (door open, cooling fault)
  assert.deepEqual(advice([['climate.kuehl', 9, 9.6, 8], ['climate.gefrier', -15, -18.5, -18]]), [
    'insight warn',
    'kuehl: 9,6 °C – hält den Sollwert 8 °C nicht (Tür offen oder Kühlung prüfen) gefrier: −18 °C eingehalten Empfehlung: Kühlschrank höchstens 7 °C, besser unter 5 °C · Gefrieren −18 °C',
  ]);
});

withClock('safety banner: most severe first, where, how many more', () => {
  const c = room({ alarms: { 'binary_sensor.wasser_bad': 'moisture', 'binary_sensor.rauch_flur': 'smoke' } });
  const t = c.render();
  const banner = /<button class="alarm-banner"[\s\S]*?<\/button>/.exec(flat(t))?.[0] ?? '';
  assert.equal(text(banner), 'Rauch rauch_flur +1');
  const one = room({ alarms: { 'binary_sensor.co_keller': 'carbon_monoxide' } });
  assert.equal(text(/<button class="alarm-banner"[\s\S]*?<\/button>/.exec(flat(one.render()))?.[0] ?? ''), 'Kohlenmonoxid co_keller');
});

// ---------- #193 Teil A: kinds of room, frost, comfort range, "+n", tap → messages ----------

/** a card from a config and plain states (each state gets the defaults of hassOf) */
function space(cfg: Any, states: Any): Any {
  const card: Any = new AnotherRoomCard();
  card.setConfig({ type: 'custom:not-another-room-card', name: 'Raum', season: 'heating', outdoor: false, ...cfg });
  card.hass = hassOf(states);
  return card;
}
const temp = (v: number, unit = '°C'): Any => ({ state: String(v), attributes: { device_class: 'temperature', unit_of_measurement: unit, friendly_name: 'Temperatur' } });
const hum = (v: number): Any => ({ state: String(v), attributes: { device_class: 'humidity', unit_of_measurement: '%', friendly_name: 'Feuchte' } });
const lineOf = async (c: Any): Promise<[string, string]> => {
  const t = await twice(() => c._insightLine());
  return [classesOf(t, 'r-insight'), text(t)];
};

withClock('cellar without heating: frost for the pipes on the temperature value and in the line – no heating sentences', async () => {
  const c = space({ header: ['sensor.t'] }, { 'sensor.t': temp(2.5) });
  assert.equal(c._roomKind(), 'unheated', 'auto: no thermostat → unheated');
  assert.deepEqual(c._comfortTone(...header(c, 'sensor.t')), ['tone-warn', 'Frostgefahr: 2,5 °C – Wasserleitungen können einfrieren']);
  assert.deepEqual(await lineOf(c), ['r-insight risk-raised', 'Frostgefahr – Leitungen schützen']);
  const red = space({ header: ['sensor.t'] }, { 'sensor.t': temp(0.5) });
  assert.deepEqual(await lineOf(red), ['r-insight risk-high', 'Frostgefahr – Leitungen schützen']);
  // 8 °C in a cellar is normal: quiet (no comfort range of its own)
  assert.deepEqual(await lineOf(space({ header: ['sensor.t'] }, { 'sensor.t': temp(8) })), ['', '']);
  // °F: the limits stay in °C, the sentence in the unit HA shows
  const f = space({ header: ['sensor.t'] }, { 'sensor.t': temp(36, '°F') });
  assert.deepEqual(f._comfortTone(...header(f, 'sensor.t')), ['tone-warn', 'Frostgefahr: 36,0 °F – Wasserleitungen können einfrieren']);
});

withClock('airing explained (#205): the garage – 81 % outside, 86 % inside, and still "don\'t air"', async () => {
  // test round 16.12.2026: garage 5.7 °C / 86 %, outside 8 °C / 81 % – correct, but looks wrong without the number
  const garage = (lang = 'de', unit = '°C'): Any => {
    const f = unit === '°F';
    const c = space({ header: ['sensor.t', 'sensor.rh'], outdoor: 'weather.home' }, {
      'sensor.t': temp(f ? 42.26 : 5.7, unit),
      'sensor.rh': hum(86),
      'weather.home': { state: 'cloudy', attributes: { temperature: f ? 46.4 : 8, temperature_unit: unit, humidity: 81, friendly_name: 'Zuhause' } },
    });
    c.hass = { ...c.hass, language: lang, locale: { ...c.hass.locale, language: lang }, config: { ...c.hass.config, unit_system: { temperature: unit } } };
    return c;
  };
  const boxText = (c: Any): string => {
    const sheet: Any = Object.create(ArcDetailSheet.prototype);
    Object.defineProperty(sheet, 'hass', { value: c.hass });
    return text(sheet._renderInsight(c._headerSheet('control').climate));
  };
  assert.deepEqual(await lineOf(garage()), ['r-insight risk-raised', 'Schimmelrisiko hoch · Nicht lüften – Außenluft wäre hier 95 %']);
  assert.match(boxText(garage()), /Nicht lüften – draußen ist die Luft feuchter, sie würde sich an den kalten Wänden niederschlagen Draußen 8,0 °C und 81 % – bei 5,7 °C im Raum wären das 95 %, mehr als jetzt \(86 %\)\. Entscheidend ist die Wassermenge: draußen 6,7 g\/m³, drinnen 6,1 g\/m³\./);
  // English
  assert.deepEqual((await lineOf(garage('en')))[1], 'Mould risk high · Do not air – outside air would be 95 % in here');
  assert.match(boxText(garage('en')), /Outside 8\.0 °C and 81 % – at 5\.7 °C in the room that would be 95 %, more than now \(86 %\)\. What counts is the amount of water: 6\.7 g\/m³ outside, 6\.1 g\/m³ inside\./);
  // °F: the same verdict and the same percentages, temperatures as HA shows them
  assert.deepEqual(await lineOf(garage('de', '°F')), ['r-insight risk-raised', 'Schimmelrisiko hoch · Nicht lüften – Außenluft wäre hier 95 %']);
  assert.match(boxText(garage('de', '°F')), /Draußen 46,4 °F und 81 % – bei 42,3 °F im Raum wären das 95 %, mehr als jetzt \(86 %\)/);
});

withClock('°F system (#202): comfort_temp written in °F; one written in °C is reported, not silently used', async () => {
  const fahrenheit = (cfg: Any, v: number): Any => {
    const c = space(cfg, { 'sensor.t': temp(v, '°F') });
    c.hass = { ...c.hass, config: { ...c.hass.config, unit_system: { temperature: '°F' } } };
    return c;
  };
  // [41, 64] °F = 5–17.8 °C: 67.1 °F (19.5 °C) is above it
  const cellar = fahrenheit({ header: ['sensor.t'], comfort_temp: [41, 64] }, 67.1);
  assert.deepEqual(await lineOf(cellar), ['r-insight risk-raised', 'Zu warm: 67,1 °F – Komfort bis 64,0 °F']);
  assert.equal(cellar._tempSettings().issues.length, 0);
  // the same YAML in °C on a °F system: a visible configuration issue, the comfort rule falls back to 20–24 °C
  const wrong = fahrenheit({ header: ['sensor.t'], comfort_temp: [5, 18] }, 67.1);
  assert.deepEqual(wrong._tempSettings().issues.map((i: Any) => i.key), ['config.comfort_range']);
  assert.match(text(wrong._renderIssues(wrong._model)), /„comfort_temp“ muss zwischen 32 und 95 °F liegen – in der Einheit von Home Assistant\./);
  assert.deepEqual(await lineOf(wrong), ['', ''], 'no own range: the unheated cellar stays quiet');
});

withClock('own comfort range in an unheated room counts as written; a heated room without thermostat 3 / 5 K below', async () => {
  const cellar = space({ header: ['sensor.t'], comfort_temp: [5, 18] }, { 'sensor.t': temp(19.5) });
  assert.deepEqual(await lineOf(cellar), ['r-insight risk-raised', 'Zu warm: 19,5 °C – Komfort bis 18,0 °C']);
  const living = (t: number) => space({ header: ['sensor.t'], room_type: 'heated' }, { 'sensor.t': temp(t) });
  assert.deepEqual(await lineOf(living(17.5)), ['', ''], 'summer-proof: 2.5 K below is still fine');
  assert.deepEqual(await lineOf(living(16.5)), ['r-insight risk-raised', 'Zu kühl: 16,5 °C – Komfort ab 20,0 °C']);
  assert.deepEqual(await lineOf(living(14.5)), ['r-insight risk-high', 'Zu kühl: 14,5 °C – Komfort ab 20,0 °C']);
  // above the range: the heat rule (one sentence, with its tips)
  const hot = living(31);
  assert.equal(hot._comfortTone(...header(hot, 'sensor.t'))[0], 'tone-crit');
  assert.match((await lineOf(hot))[1], /^Hitze \(31,0°\)/);
});

withClock('outdoor: no indoor rules (frost, mould); devices say nothing in the line', async () => {
  const st = { 'sensor.t': temp(1), 'sensor.rh': hum(90) };
  assert.deepEqual(await lineOf(space({ header: ['sensor.t', 'sensor.rh'], room_type: 'outdoor' }, st)), ['', '']);
  // the same values as a cellar: frost first (red), then the mould risk – at most amber without heating
  assert.deepEqual(await lineOf(space({ header: ['sensor.t', 'sensor.rh'] }, st)), ['r-insight risk-high', 'Frostgefahr – Leitungen schützen · Schimmelrisiko hoch']);
});

withClock('at most two statements, the rest as "+n"; a tap opens the messages; hints switch parts off', async () => {
  const st = { 'sensor.t': temp(0.5), 'sensor.rh': hum(90), 'binary_sensor.kf': { state: 'on', last_changed: new Date(NOW - 40 * MIN).toISOString(), attributes: { device_class: 'window', friendly_name: 'Kellerfenster' } }, 'weather.home': { state: 'snowy', attributes: { temperature: -3, humidity: 80, friendly_name: 'Zuhause' } } };
  const c = space({ header: ['sensor.t', 'sensor.rh'], elements: ['binary_sensor.kf'], outdoor: 'weather.home' }, st);
  const [cls, t] = await lineOf(c);
  assert.equal(cls, 'r-insight risk-high');
  // red frost, then the window (to do now), then the mould risk behind "+1" – no airing tip, the window is open (#199)
  assert.equal(t, 'Frostgefahr – Leitungen schützen · Fenster seit 40 min offen – Frost draußen +1');
  // the window circle says the same (unheated: only at frost outside)
  const win = c._model.elements.find((e: Any) => e.entity === 'binary_sensor.kf');
  assert.equal(c._elColor(win, st['binary_sensor.kf']), 'warn');
  // tap → the header's detail window on "Meldungen"
  let opened: Any;
  c._openSheet = (req: Any) => (opened = req);
  const tpl: Any = c._insightLine();
  const click = tpl.values.find((v: unknown) => typeof v === 'function');
  click({ stopPropagation() {} });
  assert.equal(opened.facet, 'messages');
  // only the mould risk allowed: no frost, no window – and no airing tip while the window is open (#199)
  assert.deepEqual(await lineOf(space({ header: ['sensor.t', 'sensor.rh'], elements: ['binary_sensor.kf'], outdoor: 'weather.home', hints: ['mould'] }, st)), ['r-insight risk-raised', 'Schimmelrisiko hoch']);
  st['binary_sensor.kf'] = { ...st['binary_sensor.kf'], state: 'off' };
  assert.deepEqual(await lineOf(space({ header: ['sensor.t', 'sensor.rh'], elements: ['binary_sensor.kf'], outdoor: 'weather.home', hints: ['mould'] }, st)), ['r-insight risk-raised', 'Schimmelrisiko hoch · Lüften hilft – Außenluft wäre hier 62 %']);
});

// ---------- #194 Teil B: outdoor card ----------

withClock('outdoor card: quiet on a calm day; gusts and UV from the weather entity, frost tonight from the forecast', async () => {
  const wx = `weather.terrasse_${++serial}`;
  const st: Any = {
    'sensor.t': temp(4),
    [wx]: { state: 'cloudy', attributes: { temperature: 4, temperature_unit: '°C', humidity: 80, wind_gust_speed: 30, wind_speed_unit: 'km/h', uv_index: 1, precipitation_unit: 'mm', friendly_name: 'Wetter' } },
  };
  const forecast = Array.from({ length: 14 }, (_, i) => ({ datetime: new Date(NOW + i * 60 * MIN).toISOString(), temperature: i === 10 ? -2 : 4, precipitation: 0, precipitation_probability: 10, wind_gust_speed: 30, uv_index: 1 }));
  const c = space({ header: ['sensor.t'], room_type: 'outdoor', outdoor: wx }, st);
  c.hass.callWS = async (msg: Any) => (msg.service === 'get_forecasts' ? { response: { [wx]: { forecast } } } : {});
  // frost tonight is a tip (neutral), the temperature value stays without colour
  assert.deepEqual(await lineOf(c), ['r-insight risk-low', 'Frost ab 22 Uhr bis −2,0 °C – Pflanzen schützen']);
  assert.deepEqual(c._comfortTone(...header(c, 'sensor.t')), []);
  // a gusty, sunny afternoon: messages first
  st[wx].attributes.wind_gust_speed = 70;
  st[wx].attributes.uv_index = 6;
  const g = space({ header: ['sensor.t'], room_type: 'outdoor', outdoor: wx }, st);
  g.hass.callWS = c.hass.callWS;
  assert.deepEqual(await lineOf(g), ['r-insight risk-raised', 'Böen bis 70 km/h · UV-Index 6 – Sonnenschutz +1']);
});

withClock('outdoor card with an official warning: the warning speaks, the own wind limit is silent; tap → messages', async () => {
  const wx = `weather.balkon_${++serial}`;
  const st: Any = {
    [wx]: { state: 'windy', attributes: { temperature: 8, temperature_unit: '°C', wind_gust_speed: 80, wind_speed_unit: 'km/h', friendly_name: 'Wetter' } },
    'sensor.dwd_warnstufe': { state: '2', attributes: { warning_count: 1, warning_1_level: 2, warning_1_headline: 'Amtliche WARNUNG vor STURMBÖEN', warning_1_end: new Date(NOW + 5 * 60 * MIN).toISOString(), friendly_name: 'Warnstufe' } },
  };
  const c = space({ header: [], room_type: 'outdoor', outdoor: wx, warnings: ['sensor.dwd_warnstufe'] }, st);
  c.hass.callWS = async () => ({ response: { [wx]: { forecast: [] } } });
  assert.deepEqual(await lineOf(c), ['r-insight risk-raised', 'Amtliche WARNUNG vor STURMBÖEN']);
  // the detail window has the full sentence with its end
  const said = c._headerReasons().filter((r: Any) => r.code.startsWith('weather.')).map((r: Any) => c._reasonText(r));
  assert.deepEqual(said, ['Amtliche WARNUNG vor STURMBÖEN – bis 17 Uhr']);
  // the warning entity is watched
  assert.ok(c._watched?.has?.('sensor.dwd_warnstufe') ?? [...c._cardIds].includes('sensor.dwd_warnstufe'));
  // the DWD integration down (unavailable or not set up yet): the own limits speak again
  st['sensor.dwd_warnstufe'] = { state: 'unavailable', attributes: { friendly_name: 'Warnstufe' } };
  const down = space({ header: [], room_type: 'outdoor', outdoor: wx, warnings: ['sensor.dwd_warnstufe'] }, st);
  down.hass.callWS = c.hass.callWS;
  assert.deepEqual(await lineOf(down), ['r-insight risk-raised', 'Böen bis 80 km/h']);
  delete st['sensor.dwd_warnstufe'];
  const missing = space({ header: [], room_type: 'outdoor', outdoor: wx, warnings: ['sensor.dwd_warnstufe'] }, st);
  missing.hass.callWS = c.hass.callWS;
  assert.deepEqual(await lineOf(missing), ['r-insight risk-raised', 'Böen bis 80 km/h']);
});
