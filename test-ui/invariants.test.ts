// #201: invariants over a state grid – rules that must hold in every state of a room, checked on reason codes and
// severities (not on words). Every violation is collected and reported per invariant with up to three examples;
// accepted exceptions live in ACCEPTED, each with its reason. Thorough before fast (user, 16.12.2026).
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { AnotherRoomCard } from '../src/cards/room-card.js';
import { NotAnotherDeviceCard } from '../src/cards/device-card.js';
import { readChannel } from '../src/core/channel.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { type Any, NOW, MIN, HOUR, flat, text, classesOf, hassOf, settle, sheetFor } from './helpers.js';

// ---------- the grid ----------

type Kind = 'thermostat' | 'heated' | 'unheated';
type Season = 'heating' | 'transition' | 'summer' | 'unknown';
type Out = 'cold' | 'mild' | 'warm' | 'none' | 'unavailable' | 'custom';
type Win = 'closed' | 'open5' | 'open40' | 'closed10';
type Heat = 'below' | 'at' | 'above' | 'cold07' | 'cold15' | 'warm07' | 'warm15';
type Rule = 'low' | 'mid' | 'high' | 'state_ok' | 'state_crit';

interface Case {
  grid: string;
  kind: Kind;
  season: Season;
  /** room temperature in °C, null = unavailable */
  temp: number | null;
  /** relative humidity in %, null = unavailable */
  rh: number | null;
  out: Out;
  /** out = 'custom': outdoor temperature (°C) and humidity (%) – the airing grids (#205) */
  outdoor?: [number, number];
  win: Win;
  /**
   * thermostat rooms: below = heating towards a setpoint 2 K higher · at = at the setpoint · above = resting 2 K above ·
   * cold07/cold15 = resting 0.7/1.5 K below the setpoint · warm07/warm15 = heating 0.7/1.5 K above it (the small
   * deviations around the 0.5 K / 1 K limits, for °C vs °F – #202)
   */
  heat?: Heat;
  /** CO₂ in ppm (2400 = sustained for 20 min), undefined = no sensor */
  co2?: number;
  hints?: 'all' | 'none';
  unit?: '°C' | '°F';
  lang?: 'de' | 'en';
  alarm?: 'smoke' | 'moisture';
  rule?: Rule;
}

const KINDS: Kind[] = ['thermostat', 'heated', 'unheated'];
const SEASONS: Season[] = ['heating', 'transition', 'summer', 'unknown'];
const TEMPS: Array<number | null> = [4, 17, 21, 28, 31, null];
const RHS: Array<number | null> = [30, 50, 65, 75, null];
const OUTS: Out[] = ['cold', 'mild', 'warm', 'none', 'unavailable'];
const WINS: Win[] = ['closed', 'open5', 'open40', 'closed10'];
const HEATS: Heat[] = ['below', 'at', 'above'];
/** setpoint minus room temperature (K) and whether the thermostat heats */
const HEAT_SET: Record<Heat, [number, boolean]> = { below: [2, true], at: [0, false], above: [-2, false], cold07: [0.7, false], cold15: [1.5, false], warm07: [-0.7, true], warm15: [-1.5, true] };
const OUT_VALUES: Record<'cold' | 'mild' | 'warm', [number, number]> = { cold: [-5, 80], mild: [8, 88], warm: [25, 80] };

/** every combination of the given values; thermostat rooms once per heating state */
function* cross(grid: string, d: { kinds?: Kind[]; seasons?: Season[]; temps?: Array<number | null>; rhs?: Array<number | null>; outs?: Out[]; wins?: Win[]; heats?: Heat[] }, extra: Partial<Case> = {}): Generator<Case> {
  for (const kind of d.kinds ?? KINDS)
    for (const season of d.seasons ?? SEASONS)
      for (const temp of d.temps ?? TEMPS)
        for (const rh of d.rhs ?? RHS)
          for (const out of d.outs ?? OUTS)
            for (const win of d.wins ?? WINS)
              for (const heat of kind === 'thermostat' ? (d.heats ?? HEATS) : [undefined])
                yield { grid, kind, season, temp, rh, out, win, ...(heat ? { heat } : {}), ...extra };
}

/** unrealistic weather for the season – a violation only there has a lower priority */
const unrealistic = (k: Case): boolean => (k.season === 'summer' && k.out === 'cold') || (k.season === 'heating' && k.out === 'warm');

const KIND_DE: Record<Kind, string> = { thermostat: 'Thermostat', heated: 'beheizt ohne Thermostat', unheated: 'unbeheizt' };
const SEASON_DE: Record<Season, string> = { heating: 'Heizsaison', transition: 'Übergang', summer: 'Sommer', unknown: 'Saison unbekannt' };
const OUT_DE: Record<Out, string> = { cold: 'außen −5 °C/80 %', mild: 'außen 8 °C/88 %', warm: 'außen 25 °C/80 %', none: 'kein Außenwert', unavailable: 'Außenwert nicht verfügbar', custom: 'außen' };
const WIN_DE: Record<Win, string> = { closed: 'Fenster zu', open5: 'Fenster 5 min offen', open40: 'Fenster 40 min offen', closed10: 'Fenster vor 10 min geschlossen' };
const HEAT_DE: Record<Heat, string> = {
  below: 'heizt unter Sollwert',
  at: 'am Sollwert',
  above: 'ruht über Sollwert',
  cold07: 'ruht 0,7 K unter Sollwert',
  cold15: 'ruht 1,5 K unter Sollwert',
  warm07: 'heizt 0,7 K über Sollwert',
  warm15: 'heizt 1,5 K über Sollwert',
};

function describe(k: Case): string {
  return [
    KIND_DE[k.kind],
    SEASON_DE[k.season],
    k.temp === null ? 'Temperatur nicht verfügbar' : `${k.temp} °C${k.heat ? ` (${HEAT_DE[k.heat]})` : ''}`,
    k.rh === null ? 'Feuchte nicht verfügbar' : `${k.rh} %`,
    k.out === 'custom' && k.outdoor ? `außen ${k.outdoor[0]} °C/${k.outdoor[1]} %` : OUT_DE[k.out],
    WIN_DE[k.win],
    ...(k.co2 ? [`CO₂ ${k.co2}${k.co2 >= 2400 ? ' anhaltend' : ''}`] : []),
    ...(k.hints === 'none' ? ['keine Hinweise'] : []),
    ...(k.unit === '°F' ? ['°F'] : []),
    ...(k.lang === 'en' ? ['englisch'] : []),
    ...(k.alarm ? [`Alarm ${k.alarm}`] : []),
    ...(k.rule ? [`Farbregel ${k.rule}`] : []),
  ].join(' · ');
}

// ---------- one card per state ----------

let serial = 0;
const toF = (c: number): number => Math.round((c * 1.8 + 32) * 10) / 10;

function build(k: Case): Any {
  const id = ++serial;
  const unit = k.unit ?? '°C';
  const tv = (c: number): number => (unit === '°F' ? toF(c) : c);
  const st: Any = {};
  const header: unknown[] = [];
  const elements: unknown[] = [];
  const history: Any = {};
  if (k.kind === 'thermostat') {
    if (k.temp === null) st['climate.raum'] = { state: 'unavailable', attributes: { friendly_name: 'Thermostat' } };
    else {
      const [off, heating] = HEAT_SET[k.heat ?? 'at'];
      st['climate.raum'] = { state: 'heat', attributes: { friendly_name: 'Thermostat', current_temperature: tv(k.temp), temperature: tv(k.temp + off), hvac_action: heating ? 'heating' : 'idle', hvac_modes: ['off', 'heat'] } };
    }
    header.push({ channels: [{ climate: 'climate.raum' }] });
  } else {
    const a = { device_class: 'temperature', unit_of_measurement: unit, friendly_name: 'Temperatur' };
    st['sensor.temperatur'] = k.temp === null ? { state: 'unavailable', attributes: a } : { state: String(tv(k.temp)), attributes: a };
    header.push('sensor.temperatur');
  }
  const rhA = { device_class: 'humidity', unit_of_measurement: '%', friendly_name: 'Feuchte' };
  st['sensor.feuchte'] = k.rh === null ? { state: 'unavailable', attributes: rhA } : { state: String(k.rh), attributes: rhA };
  header.push('sensor.feuchte');
  if (k.co2) {
    // the short CO₂ history is cached per entity – every case gets its own sensor
    const co2 = `sensor.co2_${id}`;
    st[co2] = { state: String(k.co2), attributes: { device_class: 'carbon_dioxide', unit_of_measurement: 'ppm', friendly_name: 'CO2' } };
    header.push(co2);
    const series = k.co2 >= 2400 ? [k.co2 - 200, k.co2 - 100, k.co2 - 50, k.co2, k.co2] : [k.co2];
    history[co2] = series.map((v, i, all) => ({ s: String(v), lu: (NOW - (all.length - 1 - i) * 5 * MIN) / 1000 }));
  }
  if (k.out === 'unavailable') st['weather.wetter'] = { state: 'unavailable', attributes: { friendly_name: 'Wetter' } };
  else if (k.out !== 'none') {
    const [t, h] = k.outdoor ?? OUT_VALUES[k.out as 'cold' | 'mild' | 'warm'];
    st['weather.wetter'] = { state: 'cloudy', attributes: { temperature: tv(t), temperature_unit: unit, humidity: h, friendly_name: 'Wetter' } };
  }
  const open = k.win === 'open5' || k.win === 'open40';
  const ago = { closed: 3 * HOUR, open5: 5 * MIN, open40: 40 * MIN, closed10: 10 * MIN }[k.win];
  st['binary_sensor.fenster'] = { state: open ? 'on' : 'off', last_changed: new Date(NOW - ago).toISOString(), attributes: { device_class: 'window', friendly_name: 'Fenster' } };
  elements.push('binary_sensor.fenster');
  if (k.alarm) {
    st['binary_sensor.melder'] = { state: 'on', attributes: { device_class: k.alarm, friendly_name: 'Melder' } };
    elements.push('binary_sensor.melder');
  }
  if (k.rule === 'state_ok' || k.rule === 'state_crit') {
    st['binary_sensor.pumpe'] = { state: k.rule === 'state_crit' ? 'on' : 'off', attributes: { friendly_name: 'Pumpe' } };
    elements.push({ entity: 'binary_sensor.pumpe', color: { state: { on: 'crit', off: 'ok' } } });
  } else if (k.rule) {
    st['sensor.leistung'] = { state: String({ low: 500, mid: 3450, high: 5200 }[k.rule]), attributes: { device_class: 'power', unit_of_measurement: 'W', friendly_name: 'Leistung' } };
    elements.push({ entity: 'sensor.leistung', color: { steps: [{ from: 0, color: 'ok' }, { from: 3000, color: 'warn' }, { from: 5000, color: 'crit' }] } });
  }
  const card: Any = new AnotherRoomCard();
  card.setConfig({
    type: 'custom:not-another-room-card',
    name: 'Raum',
    header,
    elements,
    season: k.season === 'summer' ? 'summer' : 'heating',
    outdoor: k.out === 'none' ? false : 'weather.wetter',
    room_type: k.kind === 'thermostat' ? 'auto' : k.kind,
    ...(k.hints === 'none' ? { hints: [] } : {}),
  });
  card.hass = hassOf(st, { history, unit, language: k.lang ?? 'de' });
  // the season is given: its detection from the outdoor history is tested in season.test.ts
  card._season = () => (k.season === 'unknown' ? undefined : k.season);
  return card;
}

// ---------- what the card says ----------

interface Shown {
  entity: string;
  sev?: string;
  tip?: string;
}
interface Circle {
  entity: string;
  color?: string;
  reason?: Any;
  problem: boolean;
  visible: boolean;
}
interface Snap {
  reasons: Any[];
  headers: Shown[];
  circles: Circle[];
  line: { cls: string; markup: string; messages: Any[]; tips: string[]; items: string[]; colours: Violation[] };
  msgs: { own: string[]; box: boolean; text: string };
  /** the sentence of each line message, as the card says it */
  said: Map<Any, string>;
  /** the outside air's humidity at room temperature, as the card worked it out (#205) */
  here?: number;
  render?: string;
  texts: string[];
}

const RANK: Record<string, number> = { ok: 0, paused: 0, info: 1, warn: 2, crit: 3 };
const loud = (s?: string): boolean => s === 'warn' || s === 'crit';
const TONE_SEV: Record<string, string> = { 'tone-ok': 'ok', 'tone-warn': 'warn', 'tone-crit': 'crit' };
const RISK: Record<string, string> = { ok: 'low', info: 'low', paused: 'low', warn: 'raised', crit: 'high' };
const worst = (list: Array<string | undefined>): string | undefined =>
  list.reduce<string | undefined>((w, s) => (s !== undefined && (w === undefined || RANK[s] > RANK[w]) ? s : w), undefined);
const unavailable = (s: Any): boolean => !s || s.state === 'unavailable' || s.state === 'unknown';

/** the statements of the hint line with their colour class (#235) */
const statements = (markup: string): { cls: string; text: string }[] =>
  [...markup.matchAll(/<span class="st ([a-z]+)">([^<]*)<\/span>/g)].map((x) => ({ cls: x[1], text: x[2].trim() }));

/** 28 – every statement has its own colour: reasons their severity, an update blue, other advice grey (#235) */
function colourCheck(markup: string, { messages, tips, updates }: Any): Violation[] {
  const want = [...messages.map((r: Any) => r.severity), ...tips.map((t: string) => (updates?.includes(t) ? 'upd' : 'tip'))].slice(0, 2);
  const got = statements(markup).map((x) => x.cls);
  const v: Violation[] = got.join() === want.join() ? [] : [['28', `Farben ${got.join(', ')} statt ${want.join(', ')}`]];
  // the small card says only the first one: a yellow or red whenever there is one, the other ones counted
  if (messages.length && !['warn', 'crit'].includes(got[0])) v.push(['28', `kleine Karte zeigt „${got[0]}“ statt Gelb/Rot`]);
  const n = Number(/data-n="?\+(\d+)/.exec(markup)?.[1] ?? 0);
  if (n !== Math.max(0, messages.length - 1)) v.push(['28', `kleine Karte +${n} statt +${Math.max(0, messages.length - 1)}`]);
  return v;
}

async function snap(card: Any, withRender = false): Promise<Snap> {
  const lineTpl = await settle(() => card._insightLine());
  const states = card.hass.states;
  const lineItems = card._lineItems();
  const { messages, tips } = lineItems;
  const reasons: Any[] = card._headerReasons();
  const headers: Shown[] = card._model.header.map((h: Any): Shown => {
    if (h.kind === 'channel') {
      const [cls, tip] = card._regulationTone(h, readChannel(states, h.channel));
      return { entity: h.channel.climate, sev: TONE_SEV[cls], tip };
    }
    const s = states[h.entity];
    if (!s) return { entity: h.entity };
    const [cls, tip] = card._comfortTone(h, s);
    const rule = card._ruleColor(h.color, s, h.attribute);
    return { entity: h.entity, sev: worst([TONE_SEV[cls], loud(rule) ? rule : undefined]), tip };
  });
  const circles: Circle[] = card._model.elements
    .filter((el: Any) => el.kind === 'value')
    .map((el: Any): Circle => {
      const s = states[el.entity];
      const live = !unavailable(s);
      return {
        entity: el.entity,
        color: live ? card._elColor(el, s) : undefined,
        reason: live ? card._valueReason(el, card._colorRule(el), s) : undefined,
        problem: card._status(el).problem,
        visible: card._visible(el),
      };
    });
  const req = card._headerSheet('messages');
  const sheet = sheetFor(card, req, 'messages');
  const m = sheet._messages();
  const box = !!req.climate && sheet._climateInMessages(m);
  const msgText = text(sheet._renderMessages(m));
  const markup = flat(lineTpl);
  const items = statements(markup).map((x) => x.text);
  const render = withRender ? flat(card.render()) : undefined;
  const texts = [
    text(lineTpl),
    msgText,
    ...headers.map((h) => h.tip ?? ''),
    ...reasons.map((r) => card._reasonText(r)),
    ...circles.map((c) => (c.reason ? card._reasonText(c.reason) : '')),
    ...(render ? [text(render)] : []),
  ].filter(Boolean);
  const said = new Map<Any, string>(messages.map((r: Any) => [r, text(card._reasonText(r))]));
  const here: number | undefined = card._roomClimate()?.outsideHere;
  return { reasons, headers, circles, line: { cls: classesOf(lineTpl, 'r-insight'), markup, messages, tips, items, colours: colourCheck(markup, lineItems) }, msgs: { own: m.own.map((x: Any) => x.code), box, text: msgText }, said, here, render, texts };
}

// ---------- the invariants ----------

const KEYS = new Set([...Object.keys(de), ...Object.keys(en)]);
const AIRING_TIPS = ['line.airing_helps', 'line.airing_worse', 'line.airing_worse_condense', 'air.advice_stale', 'air.advice_bad', 'air.advice_humid', 'airing.now', 'airing.now_until', 'airing.from', 'airing.from_tomorrow'];
const tipPrefix = (dict: Record<string, string>, key: string): string => dict[key].split('{')[0].trim();
const isAiringTip = (tip: string, lang: 'de' | 'en'): boolean => AIRING_TIPS.some((k) => tip.startsWith(tipPrefix(lang === 'en' ? en : de, k)));

type Violation = [id: string, detail: string];

/** the invariants of #201 for one state; numbers as in the issue */
function check(k: Case, s: Snap): Violation[] {
  const v: Violation[] = [];
  const codes = s.reasons.map((r) => r.code);
  const open = k.win === 'open5' || k.win === 'open40';
  const lang = k.lang ?? 'de';
  // 1 – no yellow or red without a reason with text
  for (const h of s.headers) if (loud(h.sev) && !h.tip?.trim()) v.push(['1', `Kopfwert ${h.entity} ${h.sev} ohne Satz`]);
  for (const c of s.circles) {
    if (!loud(c.color)) continue;
    const why = c.reason ?? s.reasons.find((r) => r.entity === c.entity);
    if (!why) v.push(['1', `Kreis ${c.entity} ${c.color} ohne Grund`]);
    else if (RANK[why.severity] !== RANK[c.color!]) v.push(['1', `Kreis ${c.entity} ${c.color}, Grund ${why.code} ${why.severity}`]);
  }
  // 2 – every yellow/red message of the room colours a header value or a circle at least as strongly
  const shown = Math.max(...s.headers.map((h) => RANK[h.sev ?? 'ok']), ...s.circles.map((c) => RANK[c.color ?? 'ok'] ?? 0), 0);
  for (const r of s.reasons) {
    if (!loud(r.severity) || r.code.startsWith('safety.')) continue;
    const circle = s.circles.find((c) => c.entity === r.entity);
    if (RANK[r.severity] > shown && !(circle && RANK[circle.color ?? 'ok'] >= RANK[r.severity]))
      v.push(['2', `${r.code} ${r.severity}, aber höchstens ${Object.keys(RANK).find((x) => RANK[x] === shown)} angezeigt`]);
  }
  // 3 – silence when everything is in its comfort range
  const calm = k.temp === 21 && k.rh === 50 && k.win === 'closed' && (!k.co2 || k.co2 < 1000) && (k.kind !== 'thermostat' || k.heat === 'at') && !k.alarm && (!k.rule || k.rule === 'low' || k.rule === 'state_ok');
  if (calm) {
    if (s.line.items.length) v.push(['3', `Zeile „${s.line.items.join(' · ')}“`]);
    for (const r of s.reasons) if (loud(r.severity)) v.push(['3', `${r.code} ${r.severity}`]);
  }
  // 4 – every yellow/red statement of the line is shown under "Meldungen" (as its sentence, or in the humidity box)
  for (const r of s.line.messages) {
    if (!loud(r.severity)) continue;
    const inBox = s.msgs.box && /^climate\.(humidity|mould)_/.test(r.code);
    if (!s.msgs.text.includes(s.said.get(r) ?? '\u0000') && !inBox) v.push(['4', `${r.code} in der Zeile, nicht unter „Meldungen“`]);
  }
  // 5 – at most two statements, the rest as "+n" with the right n; red before yellow before advice
  const total = s.line.messages.length + s.line.tips.length;
  const more = Number(/class="more">\+(\d+)</.exec(s.line.markup)?.[1] ?? 0);
  if (s.line.items.length !== Math.min(2, total)) v.push(['5', `${s.line.items.length} Einträge statt ${Math.min(2, total)}`]);
  v.push(...s.line.colours);
  if (total && more !== total - Math.min(2, total)) v.push(['5', `+${more} statt +${total - Math.min(2, total)}`]);
  const sevs = s.line.messages.map((r) => RANK[r.severity]);
  if (sevs.some((x, i) => i && x > sevs[i - 1])) v.push(['5', `Reihenfolge ${s.line.messages.map((r) => r.severity).join(', ')}`]);
  // 6 – the line's colour is its most severe entry
  if (total) {
    const want = `risk-${RISK[worst(s.line.messages.map((r) => r.severity)) ?? 'ok']}`;
    if (!s.line.cls.split(' ').includes(want)) v.push(['6', `Zeile „${s.line.cls}“ statt ${want}`]);
  }
  // 7 – nothing twice
  const texts = [...s.line.messages.map((r) => r.code), ...s.line.tips];
  if (new Set(texts).size !== texts.length) v.push(['7', `doppelt: ${texts.join(', ')}`]);
  const lineCodes = s.line.messages.map((r) => r.code);
  if (lineCodes.includes('climate.humidity_humid') && lineCodes.some((c) => c.startsWith('climate.mould_'))) v.push(['7', '„zu feucht“ neben Schimmelrisiko']);
  // 8 – no airing advice while a window is open; never "helps" and "do not air" together
  for (const tip of s.line.tips) if (open && isAiringTip(tip, lang)) v.push(['8', `Lüft-Tipp „${tip}“ bei offenem Fenster`]);
  const dict = lang === 'en' ? en : de;
  const tipOf = (keys: string[]): string | undefined => s.line.tips.find((t) => keys.some((key) => t.startsWith(tipPrefix(dict, key))));
  const helps = tipOf(['line.airing_helps']);
  const worse = tipOf(['line.airing_worse', 'line.airing_worse_condense', 'line.airing_close', 'line.airing_close_condense']);
  if (helps && worse) v.push(['8', '„Lüften hilft“ und „Nicht lüften“ zugleich']);
  // 19 (#205) – the airing tip and its number agree: "helps" below the room's humidity, "don't air" / "close" above it,
  // "would condense" only from 100 %; the detail window says the same number and "more"/"less" the same way
  if (k.rh !== null && (helps || worse)) {
    const tip = (helps ?? worse)!;
    const n = Number(/(\d+) %/.exec(tip)?.[1] ?? NaN);
    const condense = [tipPrefix(dict, 'line.airing_worse_condense'), tipPrefix(dict, 'line.airing_close_condense')].some((p) => tip.startsWith(p));
    if (helps && !(n < k.rh)) v.push(['19', `„${tip}“ bei ${k.rh} % im Raum`]);
    if (worse && !condense && !(n > k.rh)) v.push(['19', `„${tip}“ bei ${k.rh} % im Raum`]);
    if (condense && !(s.here !== undefined && Math.round(s.here) >= 100)) v.push(['19', `„${tip}“, aber Außenluft hier ${s.here?.toFixed(1)} %`]);
    if (!condense && s.here !== undefined && n !== Math.round(s.here)) v.push(['19', `„${tip}“, gerechnet ${s.here.toFixed(1)} %`]);
    if (s.msgs.box) {
      const more = lang === 'en' ? 'more than now' : 'mehr als jetzt';
      const less = lang === 'en' ? 'less than now' : 'weniger als jetzt';
      if (helps && s.msgs.text.includes(more)) v.push(['19', `„${tip}“, im Detailfenster „${more}“`]);
      if (worse && s.msgs.text.includes(less)) v.push(['19', `„${tip}“, im Detailfenster „${less}“`]);
      const said = /(?:wären das|would be) (\d+) %/.exec(s.msgs.text)?.[1];
      if (!condense && said !== undefined && Number(said) !== n) v.push(['19', `Zeile ${n} %, Detailfenster ${said} %`]);
    }
  }
  // 9 – one regulation statement at a time; window statements only with the window in that state
  const reg = codes.filter((c) => c.startsWith('regulation.') && c !== 'regulation.heat');
  if (reg.length > 1) v.push(['9', `Ampel doppelt: ${reg.join(', ')}`]);
  for (const c of codes) {
    if (/^regulation\.window_(heating|open|setback|long)$/.test(c) && !open) v.push(['9', `${c} bei ${WIN_DE[k.win]}`]);
    if (c === 'regulation.window_closed' && k.win !== 'closed10') v.push(['9', `${c} bei ${WIN_DE[k.win]}`]);
  }
  // 10 – no traffic light without a thermostat; no heating frost in an unheated room
  if (k.kind !== 'thermostat') for (const c of codes) if (c.startsWith('regulation.') && !(k.kind === 'heated' && c === 'regulation.heat')) v.push(['10', `${c} ohne Thermostat`]);
  if (k.kind === 'unheated' && codes.includes('climate.frost_heating')) v.push(['10', 'Heizungs-Frost im unbeheizten Raum']);
  // 11 – summer: no "window open too long"
  if (k.season === 'summer' && codes.includes('regulation.window_long')) v.push(['11', 'regulation.window_long im Sommer']);
  // 12 – no broken text
  for (const t of s.texts) {
    const bad = /NaN|undefined|\bnull\b|\{[a-z_]+\}/.exec(t);
    if (bad) v.push(['12', `„${bad[0]}“ in „${t.slice(0, 90)}“`]);
    for (const w of t.match(/\b[a-z][a-z_]*\.[a-z_.]+[a-z]\b/g) ?? []) if (KEYS.has(w)) v.push(['12', `Schlüssel „${w}“ im Text`]);
  }
  // 13 – English: no German words left
  if (lang === 'en') for (const t of s.texts) if (/[äöüÄÖÜß]/.test(t)) v.push(['13', `deutsch im englischen Text: „${t.slice(0, 90)}“`]);
  // 16 – every yellow or red circle shows in mini mode
  for (const c of s.circles) if (loud(c.color) && !(c.problem && c.visible)) v.push(['16', `Kreis ${c.entity} ${c.color} im Mini-Modus nicht sichtbar`]);
  // 17 – a safety alarm: red room, banner on top
  if (k.alarm) {
    if (s.reasons[0]?.code?.startsWith('safety.') !== true || s.reasons[0].severity !== 'crit') v.push(['17', `erster Grund ${s.reasons[0]?.code ?? '–'}`]);
    if (!s.render?.includes('alarm-banner')) v.push(['17', 'kein Banner']);
    if (!/radial-card[^"]*\balarm\b/.test(s.render ?? '')) v.push(['17', 'Karte nicht rot']);
  }
  return v;
}

// 18 – more of the bad never makes it milder (per family, along one axis)
const FAMILIES: Record<string, (code: string) => boolean> = {
  Schimmel: (c) => c.startsWith('climate.mould_') || c === 'climate.humidity_humid',
  Kälte: (c) => c.startsWith('climate.frost_') || c === 'climate.temp_low',
  Wärme: (c) => c === 'regulation.heat' || c === 'climate.temp_high',
  Fenster: (c) => c === 'regulation.window_long' || c === 'climate.window_frost',
};
const AXES: Array<{ family: string; dim: keyof Case; order: unknown[] }> = [
  { family: 'Schimmel', dim: 'rh', order: [30, 50, 65, 75] },
  { family: 'Kälte', dim: 'temp', order: [31, 28, 21, 17, 4] },
  { family: 'Wärme', dim: 'temp', order: [4, 17, 21, 28, 31] },
  { family: 'Fenster', dim: 'win', order: ['closed', 'open5', 'open40'] },
];
type Scores = Record<string, number>;
function scores(s: Snap): Scores {
  const all = [...s.reasons, ...s.circles.map((c) => c.reason).filter(Boolean)];
  return Object.fromEntries(Object.entries(FAMILIES).map(([f, is]) => [f, Math.max(0, ...all.filter((r) => is(r.code)).map((r) => RANK[r.severity]))]));
}
const keyWithout = (k: Case, dim: keyof Case): string => JSON.stringify({ ...k, [dim]: '*' });

// ---------- collecting and reporting ----------

interface Accepted {
  inv: string;
  when: (k: Case, detail: string) => boolean;
  why: string;
  since: string;
}
/** violations decided as intended or known and planned (with the user) – each with its reason */
const ACCEPTED: Accepted[] = [
  // #202 (°F in thermostat rooms) fixed on 16.12.2026 – no exceptions open
];

class Report {
  readonly byInv = new Map<string, { count: number; unreal: number; examples: string[]; kinds: Map<string, [number, string]> }>();
  readonly timing: string[] = [];
  add(id: string, k: Case | string, detail: string): void {
    const kc = typeof k === 'string' ? undefined : k;
    if (kc && ACCEPTED.some((a) => a.inv === id && a.when(kc, detail))) return;
    const e = this.byInv.get(id) ?? { count: 0, unreal: 0, examples: [], kinds: new Map<string, [number, string]>() };
    e.count++;
    // the kind of violation: room kind + the detail without numbers and quoted texts
    const kind = `${kc ? `${KIND_DE[kc.kind]}: ` : ''}${detail.split('\n')[0].replace(/„[^“]*“/g, '„…“').replace(/-?\d+([.,]\d+)?/g, '#')}`;
    const seen = e.kinds.get(kind);
    e.kinds.set(kind, [(seen?.[0] ?? 0) + 1, seen?.[1] ?? (typeof k === 'string' ? k : describe(k))]);
    if (kc && unrealistic(kc)) e.unreal++;
    if (e.examples.length < 3) e.examples.push(`${typeof k === 'string' ? k : describe(k)}\n      → ${detail}`);
    this.byInv.set(id, e);
  }
  print(): string {
    const ids = [...this.byInv.keys()].sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
    const lines = ids.map((id) => {
      const e = this.byInv.get(id)!;
      const kinds = [...e.kinds].sort((a, b) => b[1][0] - a[1][0]).slice(0, 15).map(([d, [n, ex]]) => `   ${String(n).padStart(5)} × ${d}\n           z. B. ${ex}`);
      return `Invariante ${id}: ${e.count} Verstöße${e.unreal === e.count ? ' (nur in unrealistischen Kombinationen)' : e.unreal ? ` (davon ${e.unreal} unrealistisch)` : ''}\n${kinds.join('\n')}\n${e.examples.map((x) => `   • ${x}`).join('\n')}`;
    });
    return [...this.timing, ...lines].join('\n');
  }
}

async function run(report: Report, label: string, cases: Iterable<Case>, opts: { render?: (k: Case) => boolean; scores?: Map<string, Scores> } = {}): Promise<Map<Case, Snap>> {
  const t0 = performance.now();
  let n = 0;
  const out = new Map<Case, Snap>();
  for (const k of cases) {
    n++;
    let s: Snap;
    try {
      s = await snap(build(k), opts.render?.(k) ?? false);
    } catch (e) {
      report.add('12', k, `Ausnahme: ${(e as Error).message}`);
      continue;
    }
    for (const [id, detail] of check(k, s)) report.add(id, k, detail);
    out.set(k, s);
  }
  report.timing.push(`${label}: ${n} Fälle in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  return out;
}

function monotony(report: Report, snaps: Map<Case, Snap>): void {
  const index = new Map<string, Map<unknown, [Case, Scores]>>();
  for (const [k, s] of snaps) {
    const sc = scores(s);
    for (const a of AXES) {
      const key = `${a.family}|${keyWithout(k, a.dim)}`;
      const row = index.get(key) ?? new Map();
      row.set(k[a.dim], [k, sc]);
      index.set(key, row);
    }
  }
  for (const a of AXES)
    for (const [key, row] of index) {
      if (!key.startsWith(`${a.family}|`)) continue;
      let prev: [Case, Scores] | undefined;
      for (const x of a.order) {
        const cur = row.get(x);
        if (!cur) continue;
        if (prev && cur[1][a.family] < prev[1][a.family]) {
          const name = (v: unknown): string => (a.dim === 'win' ? WIN_DE[v as Win] : a.dim === 'rh' ? `${v} %` : `${v} °C`);
          report.add('18', cur[0], `${a.family}: ${name(prev[0][a.dim])} → ${name(x)} wird milder (${prev[1][a.family]} → ${cur[1][a.family]})`);
        }
        prev = cur;
      }
    }
}

// ---------- the outdoor card ----------

type Wx = 'calm' | 'gusts' | 'frost_tonight' | 'ice' | 'rain_soon' | 'uv';
type Warn = 'none' | 'active' | 'unavailable';
const OWN_LIMITS: Partial<Record<Wx, string>> = { gusts: 'weather.gusts', ice: 'weather.ice', frost_tonight: 'weather.frost_tonight' };

async function outdoorCase(report: Report, wx: Wx, warn: Warn, lang: 'de' | 'en'): Promise<void> {
  const id = `weather.terrasse_${++serial}`;
  const now = { calm: 8, gusts: 8, frost_tonight: 4, ice: -1, rain_soon: 8, uv: 20 }[wx];
  const st: Any = {
    [id]: { state: wx === 'ice' ? 'snowy' : 'cloudy', attributes: { temperature: now, temperature_unit: '°C', humidity: 80, wind_gust_speed: wx === 'gusts' ? 75 : 20, wind_speed_unit: 'km/h', uv_index: wx === 'uv' ? 7 : 1, precipitation_unit: 'mm', friendly_name: 'Wetter' } },
  };
  const forecast = Array.from({ length: 14 }, (_, i) => ({
    datetime: new Date(NOW + i * HOUR).toISOString(),
    temperature: wx === 'frost_tonight' && i >= 8 ? -2 : now,
    precipitation: wx === 'rain_soon' && i === 1 ? 2 : 0,
    precipitation_probability: wx === 'rain_soon' && i >= 1 ? 90 : 10,
    wind_gust_speed: wx === 'gusts' ? 75 : 20,
    uv_index: wx === 'uv' ? 7 : 1,
    condition: wx === 'rain_soon' && i >= 1 ? 'rainy' : 'cloudy',
  }));
  if (warn === 'active') st['sensor.warnstufe'] = { state: '2', attributes: { warning_count: 1, warning_1_level: 2, warning_1_headline: 'Amtliche WARNUNG vor STURMBÖEN', warning_1_end: new Date(NOW + 5 * HOUR).toISOString(), friendly_name: 'Warnstufe' } };
  if (warn === 'unavailable') st['sensor.warnstufe'] = { state: 'unavailable', attributes: { friendly_name: 'Warnstufe' } };
  const card: Any = new AnotherRoomCard();
  card.setConfig({ type: 'custom:not-another-room-card', name: 'Terrasse', season: 'heating', room_type: 'outdoor', outdoor: id, header: [{ outdoor: 'temperature' }, { outdoor: 'humidity' }], ...(warn !== 'none' ? { warnings: ['sensor.warnstufe'] } : {}) });
  card.hass = hassOf(st, { language: lang, forecast: { [id]: forecast } });
  const label = `Außenkarte · ${wx} · Warn-Sensor ${warn}${lang === 'en' ? ' · englisch' : ''}`;
  let s: Snap;
  try {
    s = await snap(card);
  } catch (e) {
    report.add('12', label, `Ausnahme: ${(e as Error).message}`);
    return;
  }
  const codes = s.reasons.map((r) => r.code);
  // 9 – outdoors: no mould, no humidity message, no airing advice
  for (const c of codes) if (c.startsWith('climate.') || c.startsWith('regulation.')) report.add('9', label, `${c} draußen`);
  for (const tip of s.line.tips) if (isAiringTip(tip, lang)) report.add('9', label, `Lüft-Tipp „${tip}“ draußen`);
  for (const h of s.headers) if (h.sev) report.add('9', label, `Kopfwert ${h.entity} gefärbt (${h.sev})`);
  // 14 – an official warning speaks for wind, ice and frost – but only while it answers
  const own = OWN_LIMITS[wx];
  if (own) {
    const has = codes.includes(own) || s.line.tips.some((t) => t.length && own === 'weather.frost_tonight');
    if (warn === 'active' && codes.includes(own)) report.add('14', label, `${own} trotz amtlicher Warnung`);
    if (warn !== 'active' && !has) report.add('14', label, `${own} fehlt`);
  }
  if (warn === 'active' && !codes.includes('weather.warning')) report.add('14', label, 'amtliche Warnung fehlt');
  // 5–7, 12, 13 on the line and the texts
  const total = s.line.messages.length + s.line.tips.length;
  const more = Number(/class="more">\+(\d+)</.exec(s.line.markup)?.[1] ?? 0);
  if (total && more !== total - Math.min(2, total)) report.add('5', label, `+${more} statt +${total - Math.min(2, total)}`);
  if (total) {
    const want = `risk-${RISK[worst(s.line.messages.map((r) => r.severity)) ?? 'ok']}`;
    if (!s.line.cls.split(' ').includes(want)) report.add('6', label, `Zeile „${s.line.cls}“ statt ${want}`);
  }
  for (const t of s.texts) {
    const bad = /NaN|undefined|\bnull\b|\{[a-z_]+\}/.exec(t);
    if (bad) report.add('12', label, `„${bad[0]}“ in „${t.slice(0, 90)}“`);
    for (const w of t.match(/\b[a-z][a-z_]*\.[a-z_.]+[a-z]\b/g) ?? []) if (KEYS.has(w)) report.add('12', label, `Schlüssel „${w}“ im Text`);
    if (lang === 'en' && /[äöüÄÖÜß]/.test(t) && !t.includes('STURMBÖEN')) report.add('13', label, `deutsch im englischen Text: „${t.slice(0, 90)}“`);
  }
}

// ---------- the test ----------

test('#201 invariants: every state of the grid', async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const report = new Report();
  try {
    // core: room kind × season × temperature × humidity × outdoor × window (thermostat rooms × heating state)
    const core = await run(report, 'Kern', cross('Kern', {}));
    monotony(report, core);
    // CO₂ × humidity × window × outdoor × season × room kind (temperature 21 °C, at the setpoint)
    const co2: Case[] = [];
    for (const c of [800, 1200, 2400]) for (const k of cross('CO₂', { temps: [21], rhs: [30, 50, 65, 75], heats: ['at'] }, { co2: c })) co2.push(k);
    await run(report, 'CO₂', co2);
    // hint switches off: a cut through the core
    await run(report, 'Hinweise aus', cross('Hinweise aus', { seasons: ['heating', 'summer'], temps: [4, 21, 31], rhs: [50, 75], outs: ['cold', 'none'], wins: ['closed', 'open40'], heats: ['below', 'at'] }, { hints: 'none' }));
    // °F: the same reason codes as in °C (15)
    // with the small deviations around the 0.5 K / 1 K limits (#202)
    const cut = { seasons: ['heating', 'summer'] as Season[], temps: [4, 17, 21, 28, 31], rhs: [50, 75], outs: ['cold', 'warm'] as Out[], wins: ['closed', 'open40'] as Win[], heats: ['below', 'at', 'cold07', 'cold15', 'warm07', 'warm15'] as Heat[] };
    const celsius = await run(report, '°C (Vergleich)', cross('°C', cut));
    const fahrenheit = await run(report, '°F', cross('°F', cut, { unit: '°F' }));
    const sig = (s: Snap): string => [...s.reasons.map((r) => `${r.code}:${r.severity}`).sort(), `tips:${s.line.tips.length}`].join(' ');
    const byKey = new Map([...celsius].map(([k, s]) => [JSON.stringify({ ...k, grid: '' }), s]));
    for (const [k, s] of fahrenheit) {
      const c = byKey.get(JSON.stringify({ ...k, grid: '', unit: undefined }));
      if (c && sig(c) !== sig(s)) report.add('15', k, `°C: ${sig(c)}\n        °F: ${sig(s)}`);
    }
    // airing (#205): outdoor temperature × outdoor humidity × room temperature × room humidity × window, de/en/°F
    const airing: Case[] = [];
    const airingCut = { kinds: ['thermostat', 'unheated'] as Kind[], seasons: ['heating', 'summer'] as Season[], temps: [6, 14, 21], rhs: [35, 62, 70, 86], outs: ['custom'] as Out[], wins: ['closed', 'open5'] as Win[], heats: ['at'] as Heat[] };
    for (const t of [-5, 8, 15, 25])
      for (const h of [50, 81, 95])
        for (const extra of [{}, { lang: 'en' as const }, { unit: '°F' as const }]) for (const k of cross('Lüften', airingCut, { outdoor: [t, h], ...extra })) airing.push(k);
    await run(report, 'Lüften', airing);
    // … and right at the limits: outdoor air at room temperature, 6/5/4 points drier, 2/3/4 points wetter
    const edges: Case[] = [];
    for (const temp of [6, 14, 21])
      for (const rh of [62, 70, 86])
        for (const d of [-6, -5, -4, 2, 3, 4]) for (const k of cross('Lüften Grenzen', { ...airingCut, temps: [temp], rhs: [rh] }, { outdoor: [temp, rh + d] })) edges.push(k);
    await run(report, 'Lüften Grenzen', edges);
    // English
    await run(report, 'Englisch', cross('Englisch', { seasons: ['heating', 'summer'], temps: [4, 21, 31, null], rhs: [30, 75, null], outs: ['cold', 'warm', 'unavailable'], wins: ['open5', 'open40', 'closed10'], heats: ['below', 'above'] }, { lang: 'en' }));
    // colour rules on circles
    const rules: Case[] = [];
    for (const rule of ['low', 'mid', 'high', 'state_ok', 'state_crit'] as Rule[]) for (const k of cross('Farbregeln', { kinds: ['thermostat', 'unheated'], seasons: ['heating', 'summer'], temps: [21], rhs: [50], outs: ['mild'], wins: ['closed', 'open40'], heats: ['at'] }, { rule })) rules.push(k);
    await run(report, 'Farbregeln', rules);
    // safety alarm over a cut through the core
    const alarms: Case[] = [];
    for (const alarm of ['smoke', 'moisture'] as const) for (const k of cross('Alarm', { seasons: ['heating'], temps: [4, 21, 31], rhs: [50, 75], outs: ['mild'], wins: ['closed', 'open40'], heats: ['below', 'at'] }, { alarm })) alarms.push(k);
    await run(report, 'Sicherheitsalarm', alarms, { render: () => true });
    // the outdoor card
    const t0 = performance.now();
    let n = 0;
    for (const wx of ['calm', 'gusts', 'frost_tonight', 'ice', 'rain_soon', 'uv'] as Wx[])
      for (const warn of ['none', 'active', 'unavailable'] as Warn[])
        for (const lang of ['de', 'en'] as const) {
          n++;
          await outdoorCase(report, wx, warn, lang);
        }
    report.timing.push(`Außenkarte: ${n} Fälle in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  } finally {
    mock.timers.reset();
  }
  const out = report.print();
  console.log(`\n#201 Invarianten\n${out}`);
  assert.equal(report.byInv.size, 0, `Invarianten verletzt:\n${out}`);
});

// ---------- network devices (#207) ----------

type Place = 'element' | 'device';
type Track = 'home' | 'not_home' | 'unavailable';
interface NetCase {
  /** the router tracker is a circle of the card, or only the connection of a cloud device on the card */
  place: Place;
  track: Track;
  paused: boolean;
  rule: boolean;
  lang: 'de' | 'en';
}
const netDescribe = (k: NetCase): string =>
  [k.place === 'element' ? 'Tracker als Kreis' : 'Cloud-Gerät mit Tracker', `Tracker ${k.track}`, k.paused ? 'pausiert' : '', k.rule ? 'Farbregel' : '', k.lang === 'en' ? 'englisch' : ''].filter(Boolean).join(' · ');

function netCard(k: NetCase): Any {
  const tracker = `device_tracker.netz_${++serial}`;
  const st: Any = {
    [tracker]: { state: k.track, attributes: { source_type: 'router', friendly_name: 'Netzgerät' } },
    'sensor.cloud_wert': { state: '42', attributes: { device_class: 'power', unit_of_measurement: 'W', friendly_name: 'Cloud-Wert' } },
  };
  const hass = hassOf(st, { language: k.lang });
  hass.entities = {
    [tracker]: { entity_id: tracker, device_id: 'netz', platform: 'unifi' },
    'sensor.cloud_wert': { entity_id: 'sensor.cloud_wert', device_id: k.place === 'device' ? 'netz' : 'andere', platform: 'cloud' },
  };
  hass.devices = { netz: { id: 'netz', name: 'Netzgerät', ...(k.paused ? { labels: ['erwartet_offline'] } : {}) }, andere: { id: 'andere', name: 'Anderes' } };
  hass.labels = { erwartet_offline: { label_id: 'erwartet_offline', name: 'Erwartet offline' } };
  const card: Any = new AnotherRoomCard();
  const el = k.rule ? { entity: tracker, color: { state: { not_home: 'crit', home: 'ok' } } } : tracker;
  card.setConfig({ type: 'custom:not-another-room-card', name: 'Raum', outdoor: false, header: ['sensor.cloud_wert'], elements: k.place === 'element' ? [el] : [] });
  card.hass = hass;
  card._syncRegistry();
  return card;
}

/** 20 – a network device that left the network is disconnected everywhere, with one word; paused stays grey */
function netCheck(k: NetCase, card: Any): Violation[] {
  const v: Violation[] = [];
  const dev = card._health().find((d: Any) => d.device?.id === 'netz');
  const disconnected = k.track === 'not_home' && !k.paused;
  const markup = flat(card.render());
  const flip = /class="(?:ear|flip) lvl-(\w+)"/.exec(markup)?.[1];
  const ids = [...new Set([...card._cardIds])];
  const footer = sheetFor(card, { entities: ids, onDevice: () => undefined, health: (x: string[]) => card._health(x) })._involved().find((d: Any) => d.device?.id === 'netz');
  if (disconnected) {
    if (dev?.level !== 'crit') v.push(['20', `Rückseite ${dev?.level ?? '–'} statt rot`]);
    if (!dev?.reasons.some((r: Any) => r.code === 'device.disconnected')) v.push(['20', `Gründe ${dev?.reasons.map((r: Any) => r.code).join(', ') || '–'}`]);
    if (flip !== 'crit') v.push(['20', `Dreh-Symbol ${flip ?? '–'} statt rot`]);
    if (footer?.level !== 'crit') v.push(['20', `Fußzeile ${footer?.level ?? '–'} statt rot`]);
  } else if (k.track === 'not_home' && dev?.level === 'crit') v.push(['20', 'pausiert, aber rot']);
  if (k.track === 'home' && dev?.level !== 'ok') v.push(['20', `verbunden, aber ${dev?.level}`]);
  // one word: never HA's presence words for a network device
  const texts = [text(markup), ...(dev ? [text(card._renderDevice(dev))] : []), ...card._model.elements.flatMap((e: Any) => (card._elementRequest(e).reasons ?? []).map((r: Any) => text(card._reasonText(r))))];
  for (const t of texts) {
    const bad = /\bnot_home\b|Abwesend|\b[Aa]way\b/.exec(t);
    if (bad) v.push(['20', `„${bad[0]}“ in „${t.slice(0, 80)}“`]);
  }
  return v;
}

test('#207 invariant 20: disconnected is disconnected everywhere', () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const report = new Report();
  try {
    let n = 0;
    for (const place of ['element', 'device'] as Place[])
      for (const track of ['home', 'not_home', 'unavailable'] as Track[])
        for (const paused of [false, true])
          for (const rule of [false, true])
            for (const lang of ['de', 'en'] as const) {
              const k: NetCase = { place, track, paused, rule, lang };
              n++;
              for (const [id, detail] of netCheck(k, netCard(k))) report.add(id, netDescribe(k), detail);
            }
    report.timing.push(`Netzwerkgerät: ${n} Fälle`);
  } finally {
    mock.timers.reset();
  }
  const out = report.print();
  console.log(`\n#207 Invariante 20\n${out}`);
  assert.equal(report.byInv.size, 0, `Invarianten verletzt:\n${out}`);
});

// ---------- devices: services and "unstable" (#209) ----------

type Avail = 'up' | 'down10' | 'down120';
interface DevCase {
  kind: 'local' | 'service';
  avail: Avail;
  /** short outages (15 min each) in the last 24 h */
  outages: 0 | 1 | 2 | 4;
  paused: boolean;
  lang: 'de' | 'en';
}
const devDescribe = (k: DevCase): string =>
  [k.kind === 'service' ? 'Dienst' : 'Gerät', { up: 'erreichbar', down10: 'seit 10 min weg', down120: 'seit 2 h weg' }[k.avail], `${k.outages} kurze Ausfälle`, k.paused ? 'pausiert' : '', k.lang === 'en' ? 'englisch' : ''].filter(Boolean).join(' · ');

function devCard(k: DevCase): Any {
  const id = `sensor.geraet_${++serial}`;
  const down = k.avail !== 'up';
  const since = NOW - (k.avail === 'down120' ? 120 : 10) * MIN;
  const st: Any = { [id]: { state: down ? 'unavailable' : '42', ...(down ? { last_changed: new Date(since).toISOString() } : {}), attributes: { unit_of_measurement: 'W', friendly_name: 'Wert' } } };
  // the recorder: available all day, k.outages short drops of 15 min, two hours apart
  const t0 = (NOW - 20 * HOUR) / 1000;
  const hist: Any[] = [{ s: '40', lu: t0 }];
  for (let i = 0; i < k.outages; i++) hist.push({ s: 'unavailable', lu: t0 + (i * 2 + 1) * 3600 }, { s: '41', lu: t0 + (i * 2 + 1) * 3600 + 15 * 60 });
  if (down) hist.push({ s: 'unavailable', lu: since / 1000 });
  const hass = hassOf(st, { language: k.lang, history: { [id]: hist } });
  hass.entities = { [id]: { entity_id: id, device_id: 'geraet', platform: k.kind === 'service' ? 'dwd_weather_warnings' : 'zha' } };
  hass.devices = { geraet: { id: 'geraet', name: 'Gerät', manufacturer: 'Hersteller', ...(k.kind === 'service' ? { entry_type: 'service' } : {}), ...(k.paused ? { labels: ['erwartet_offline'] } : {}) } };
  hass.labels = { erwartet_offline: { label_id: 'erwartet_offline', name: 'Erwartet offline' } };
  const card: Any = new AnotherRoomCard();
  card.setConfig({ type: 'custom:not-another-room-card', name: 'Raum', outdoor: false, header: [id] });
  card.hass = hass;
  card._syncRegistry();
  return card;
}

/** 21 – a service never colours · 22 – "unstable" only from two outages, in the right number */
function devCheck(k: DevCase, card: Any, dev: Any): Violation[] {
  const v: Violation[] = [];
  const markup = flat(card.render());
  const flip = /class="(?:ear|flip) lvl-(\w+)"/.exec(markup)?.[1];
  const footer = sheetFor(card, { entities: [...card._cardIds], onDevice: () => undefined, health: (x: string[]) => card._health(x) })._involved()[0];
  const row = flat(card._renderDevice(dev));
  if (k.kind === 'service') {
    if (dev.level !== 'ok') v.push(['21', `Rückseite ${dev.level}`]);
    if (flip !== 'ok') v.push(['21', `Dreh-Symbol ${flip ?? '–'}`]);
    if (footer?.level !== 'ok') v.push(['21', `Fußzeile ${footer?.level ?? '–'}`]);
    for (const r of dev.reasons) if (r.severity === 'warn' || r.severity === 'crit') v.push(['21', `${r.code} ${r.severity}`]);
    if (dev.reasons.some((r: Any) => r.code === 'device.flaky')) v.push(['21', '„instabil“ bei einem Dienst']);
    card._expanded = 'geraet';
    if (/>Pause</.test(flat(card._renderDevice(dev)))) v.push(['21', 'Pause-Knopf bei einem Dienst']);
    card._expanded = undefined;
    if (k.avail !== 'up' && !k.paused && !/quiet/.test(row)) v.push(['21', 'kein grauer Punkt, obwohl nicht erreichbar']);
  }
  const flaky = dev.reasons.find((r: Any) => r.code === 'device.flaky');
  if (flaky && Number(flaky.values?.outages) < 2) v.push(['22', `„instabil“ bei ${flaky.values?.outages} Ausfall`]);
  if (k.kind === 'local' && k.avail === 'up' && !k.paused && k.outages >= 2 && !flaky) v.push(['22', `${k.outages} kurze Ausfälle, aber nicht „instabil“`]);
  const t = text(row);
  if (/\b1 kurze Ausfälle|\b1 short outages/.test(t)) v.push(['22', `Wortform: „${t.slice(0, 80)}“`]);
  return v;
}

test('#209 invariants 21/22: services never colour, "unstable" from two outages', async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const report = new Report();
  try {
    let n = 0;
    for (const kind of ['local', 'service'] as const)
      for (const avail of ['up', 'down10', 'down120'] as Avail[])
        for (const outages of [0, 1, 2, 4] as const)
          for (const paused of [false, true])
            for (const lang of ['de', 'en'] as const) {
              const k: DevCase = { kind, avail, outages, paused, lang };
              n++;
              const card = devCard(k);
              // the outage history loads in the background – the second answer has it
              const dev = (await settle(() => card._health()))[0];
              for (const [id, detail] of devCheck(k, card, dev)) report.add(id, devDescribe(k), detail);
            }
    report.timing.push(`Geräte: ${n} Fälle`);
  } finally {
    mock.timers.reset();
  }
  const out = report.print();
  console.log(`\n#209 Invarianten 21/22\n${out}`);
  assert.equal(report.byInv.size, 0, `Invarianten verletzt:\n${out}`);
});

// ---------- linked cloud devices (#212) ----------

interface LinkCase {
  linked: boolean;
  track: 'home' | 'not_home' | 'unavailable';
  el: 'value' | 'channel';
  lang: 'de' | 'en';
}

/** 24 – a linked device uses the same connection everywhere: back side (IP, verdict), detail window (reachability, footer) */
function linkCheck(k: LinkCase): Violation[] {
  const v: Violation[] = [];
  const tracker = `device_tracker.client_${++serial}`;
  const st: Any = {
    'climate.cloud': { state: 'cool', attributes: { friendly_name: 'Cloud-Gerät', current_temperature: 5, temperature: 5, hvac_modes: ['cool'] } },
    'switch.cloud': { state: 'on', attributes: { friendly_name: 'Cloud-Schalter' } },
    [tracker]: { state: k.track, attributes: { source_type: 'router', ip: '192.0.2.50', friendly_name: 'Client' } },
  };
  const hass = hassOf(st, { language: k.lang });
  const ent = k.el === 'value' ? 'switch.cloud' : 'climate.cloud';
  hass.entities = {
    'climate.cloud': { entity_id: 'climate.cloud', device_id: 'cloud', platform: 'cloud' },
    'switch.cloud': { entity_id: 'switch.cloud', device_id: 'cloud', platform: 'cloud' },
    [tracker]: { entity_id: tracker, device_id: 'client', platform: 'unifi' },
  };
  hass.devices = { cloud: { id: 'cloud', name: 'Cloud-Gerät' }, client: { id: 'client', name: 'Client' } };
  const link = k.linked ? { link: tracker } : {};
  const el = k.el === 'value' ? { entity: ent, ...link } : { channels: [{ climate: ent }], name: 'Cloud', ...link };
  const card: Any = new AnotherRoomCard();
  card.setConfig({ type: 'custom:not-another-room-card', name: 'Raum', outdoor: false, elements: [el] });
  card.hass = hass;
  card._syncRegistry();
  const health = card._health();
  const dev = health.find((d: Any) => d.device?.id === 'cloud');
  if (health.some((d: Any) => d.device?.id === 'client')) v.push(['24', 'Router-Eintrag als eigenes Gerät auf der Rückseite']);
  card._expanded = 'cloud';
  const back = text(card._renderDevice(dev));
  const m0 = card._model.elements[0];
  const req = m0.kind === 'value' ? card._elementRequest(m0) : card._channelRequest(m0.channels, 'Cloud', m0.signals);
  const uptime = req.series.find((sp: Any) => sp.role === 'uptime');
  const footer = sheetFor(card, req)._involved().find((d: Any) => d.device?.id === 'cloud');
  if (k.linked) {
    if (!/IP 192\.0\.2\.50/.test(back)) v.push(['24', 'keine IP auf der Rückseite']);
    if (uptime?.entity !== tracker) v.push(['24', `Erreichbarkeit aus ${uptime?.entity ?? '–'} statt aus dem Link`]);
    const disc = dev?.reasons.some((r: Any) => r.code === 'device.disconnected');
    if ((k.track === 'not_home') !== !!disc) v.push(['24', `Tracker ${k.track}, getrennt: ${disc ? 'ja' : 'nein'}`]);
  } else {
    if (/IP 192\.0\.2\.50/.test(back)) v.push(['24', 'IP ohne Link']);
    if (uptime?.entity === tracker) v.push(['24', 'Erreichbarkeit aus einem fremden Tracker ohne Link']);
    if (dev?.level !== 'ok') v.push(['24', `ohne Link ${dev?.level}`]);
  }
  if (footer?.level !== dev?.level) v.push(['24', `Fußzeile ${footer?.level ?? '–'}, Rückseite ${dev?.level ?? '–'}`]);
  return v;
}

test('#212 invariant 24: a linked device uses the same connection everywhere', () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const report = new Report();
  try {
    let n = 0;
    for (const linked of [true, false])
      for (const track of ['home', 'not_home', 'unavailable'] as const)
        for (const el of ['value', 'channel'] as const)
          for (const lang of ['de', 'en'] as const) {
            const k: LinkCase = { linked, track, el, lang };
            n++;
            for (const [id, detail] of linkCheck(k)) report.add(id, [linked ? 'mit Link' : 'ohne Link', `Tracker ${track}`, el, lang].join(' · '), detail);
          }
    report.timing.push(`Verknüpfte Geräte: ${n} Fälle`);
  } finally {
    mock.timers.reset();
  }
  const out = report.print();
  console.log(`\n#212 Invariante 24\n${out}`);
  assert.equal(report.byInv.size, 0, `Invarianten verletzt:\n${out}`);
});

// ---------- device card line (#210) ----------

interface CardCase {
  up: boolean;
  battery: 80 | 18 | 5;
  problem: boolean;
  quiet: boolean;
  update: 'none' | 'available' | 'running';
  paused: boolean;
  service: boolean;
  lang: 'de' | 'en';
}
const cardDescribe = (k: CardCase): string =>
  [k.up ? 'erreichbar' : 'nicht erreichbar', `Batterie ${k.battery} %`, k.problem ? 'Problem' : '', k.quiet ? 'still 3 Tage' : '', k.update !== 'none' ? `Update ${k.update}` : '', k.paused ? 'pausiert' : '', k.service ? 'Dienst' : '', k.lang === 'en' ? 'englisch' : ''].filter(Boolean).join(' · ');

async function deviceCard(k: CardCase): Promise<Any> {
  const n = ++serial;
  const seen = new Date(NOW - (k.quiet ? 72 * HOUR : 0)).toISOString();
  const at = { last_changed: seen, last_updated: seen, last_reported: seen };
  const temp = `sensor.t_${n}`;
  const st: Any = {
    [temp]: { state: k.up ? '21.5' : 'unavailable', ...at, attributes: { device_class: 'temperature', unit_of_measurement: '°C', friendly_name: 'Temperatur' } },
    [`sensor.b_${n}`]: { state: String(k.battery), ...at, attributes: { device_class: 'battery', unit_of_measurement: '%', friendly_name: 'Batterie' } },
    [`binary_sensor.p_${n}`]: { state: k.problem ? 'on' : 'off', ...at, attributes: { device_class: 'problem', friendly_name: 'Störung' } },
    [`update.u_${n}`]: { state: k.update === 'none' ? 'off' : 'on', ...at, attributes: { friendly_name: 'Firmware', latest_version: '2.0', ...(k.update === 'running' ? { in_progress: true, update_percentage: 30 } : {}) } },
  };
  const hass = hassOf(st, { language: k.lang });
  hass.entities = {
    [temp]: { entity_id: temp, device_id: 'g', platform: 'zha' },
    [`sensor.b_${n}`]: { entity_id: `sensor.b_${n}`, device_id: 'g', platform: 'zha', entity_category: 'diagnostic' },
    [`binary_sensor.p_${n}`]: { entity_id: `binary_sensor.p_${n}`, device_id: 'g', platform: 'zha', entity_category: 'diagnostic' },
    [`update.u_${n}`]: { entity_id: `update.u_${n}`, device_id: 'g', platform: 'zha', entity_category: 'config' },
  };
  hass.devices = { g: { id: 'g', name: 'Gerät', manufacturer: 'H', model: 'M', ...(k.service ? { entry_type: 'service' } : {}), ...(k.paused ? { labels: ['erwartet_offline'] } : {}) } };
  hass.labels = { erwartet_offline: { label_id: 'erwartet_offline', name: 'Erwartet offline' } };
  const c: Any = new NotAnotherDeviceCard();
  c.setConfig({ type: 'custom:not-another-device-card', device: 'g', header: [temp], info: false });
  c.hass = hass;
  c.shouldUpdate(new Map([['hass', undefined]]));
  c._syncRegistry();
  c._lineItems();
  c.updated(new Map());
  await settle(() => c._lineItems());
  return c;
}

const DEVICE_LINE = /^device\./;

/** 23 – the device card's line and its back side say the same; services and paused devices stay out of the line */
function cardCheck(k: CardCase, c: Any): Violation[] {
  const v: Violation[] = [];
  const lineItems = c._lineItems();
  const { messages, tips } = lineItems;
  const dev = c._health().find((d: Any) => d.device?.id === 'g');
  const tpl = c._insightLine();
  const markup = flat(tpl);
  const items = statements(markup).map((x) => x.text);
  const own = messages.filter((r: Any) => DEVICE_LINE.test(r.code));
  const deviceTips = tips.filter((t: string) => /Update|Updating/.test(t));
  // every statement of the line is a reason of the back side
  for (const r of own) if (!dev?.reasons.some((x: Any) => x.code === r.code && x.entity === r.entity)) v.push(['23', `${r.code} in der Zeile, nicht auf der Rückseite`]);
  // the line's colour is its most severe statement
  if (messages.length) {
    const want = `risk-${RISK[worst(messages.map((r: Any) => r.severity)) ?? 'ok']}`;
    if (!classesOf(tpl, 'r-insight').split(' ').includes(want)) v.push(['23', `Zeile „${classesOf(tpl, 'r-insight')}“ statt ${want}`]);
  }
  // services and paused devices: nothing of theirs in the line
  if ((k.service || k.paused) && (own.length || deviceTips.length)) v.push(['23', `${k.service ? 'Dienst' : 'pausiert'}, aber in der Zeile: ${[...own.map((r: Any) => r.code), ...deviceTips].join(', ')}`]);
  // unreachable says it all
  if (!k.up && !k.service && !k.paused && (own.length !== 1 || own[0].code !== 'device.unavailable' || deviceTips.length)) v.push(['23', `nicht erreichbar, Zeile: ${[...own.map((r: Any) => r.code), ...deviceTips].join(', ')}`]);
  // a low battery explains the silence
  if (own.some((r: Any) => r.code === 'device.stale') && own.some((r: Any) => r.code.startsWith('device.battery'))) v.push(['23', '„still“ neben schwacher Batterie']);
  // at most two statements, the rest as "+n"
  const total = messages.length + tips.length;
  if (items.length !== Math.min(2, total)) v.push(['23', `${items.length} Einträge statt ${Math.min(2, total)}`]);
  v.push(...colourCheck(markup, lineItems));
  // an update alone is advice: no circle, no flip symbol, no line in yellow or red (28)
  if (k.up && k.battery === 80 && !k.problem && !k.quiet && k.update !== 'none') {
    if (dev?.level !== 'ok') v.push(['28', `Update färbt die Rückseite ${dev?.level}`]);
    if (/lvl-(warn|crit)/.test(flat(c.render()))) v.push(['28', 'Update färbt Kreis oder Dreh-Symbol']);
  }
  // yellow / red on the back side ⇒ in the line (when it is not a service or paused)
  if (!k.service && !k.paused && dev && (dev.level === 'warn' || dev.level === 'crit') && !own.length) v.push(['23', `Rückseite ${dev.level}, Zeile ohne Gerätezustand`]);
  for (const t of [text(markup)]) if (/NaN|undefined|\{[a-z_]+\}/.test(t)) v.push(['12', `kaputter Text „${t}“`]);
  return v;
}

test('#210 invariant 23: the device card line and its back side say the same', async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const report = new Report();
  try {
    let n = 0;
    for (const up of [true, false])
      for (const battery of [80, 18, 5] as const)
        for (const problem of [false, true])
          for (const quiet of [false, true])
            for (const update of ['none', 'available', 'running'] as const)
              for (const paused of [false, true])
                for (const service of [false, true])
                  for (const lang of ['de', 'en'] as const) {
                    const k: CardCase = { up, battery, problem, quiet, update, paused, service, lang };
                    n++;
                    for (const [id, detail] of cardCheck(k, await deviceCard(k))) report.add(id, cardDescribe(k), detail);
                  }
    report.timing.push(`Gerätekarte: ${n} Fälle`);
  } finally {
    mock.timers.reset();
  }
  const out = report.print();
  console.log(`\n#210 Invariante 23, #235 Invariante 28\n${out}`);
  assert.equal(report.byInv.size, 0, `Invarianten verletzt:\n${out}`);
});

// ---------- reachable but unknown (#218) ----------

type Kind218 = 'cover' | 'switch' | 'sensor' | 'binary_sensor' | 'tracker';
type State218 = 'normal' | 'unknown' | 'unavailable';
interface Case218 {
  kind: Kind218;
  state: State218;
  paused: boolean;
  rule: boolean;
  /** show_state: false – a circle that shows its name instead of a value */
  named: boolean;
  lang: 'de' | 'en';
}
const NORMAL_218: Record<Kind218, [string, string, Any]> = {
  cover: ['cover.vorhang', 'open', { device_class: 'curtain', friendly_name: 'Vorhang' }],
  switch: ['switch.licht', 'on', { friendly_name: 'Licht' }],
  sensor: ['sensor.leistung', '42', { device_class: 'power', unit_of_measurement: 'W', friendly_name: 'Leistung' }],
  binary_sensor: ['binary_sensor.fenster', 'off', { device_class: 'window', friendly_name: 'Fenster' }],
  tracker: ['device_tracker.geraet', 'home', { source_type: 'router', friendly_name: 'Gerät' }],
};

/**
 * 25 – "offline" in front means exactly what the back side says (#218): a circle is offline, counts as a problem,
 * shows in mini mode and locks its controls only when its device is unavailable there. `unknown` is reachable:
 * quiet, no state text (the name stays where the circle shows its name), controls work.
 */
/** `?disabled=` bindings of a template (flat() drops booleans) */
function disabledOf(v: unknown): boolean[] {
  const t = v as Any;
  if (Array.isArray(v)) return v.flatMap(disabledOf);
  if (!t || !Array.isArray(t.strings) || !Array.isArray(t.values)) return [];
  return t.values.flatMap((x: unknown, i: number) => (/\?disabled=$/.test(t.strings[i]) ? [x === true] : disabledOf(x)));
}

function card218(k: Case218, state: string): Any {
  const [id, normal, attrs] = NORMAL_218[k.kind];
  const hass = hassOf({ [id]: { state, attributes: attrs } }, { language: k.lang });
  hass.entities = { [id]: { entity_id: id, device_id: 'dev', platform: 'test' } };
  hass.devices = { dev: { id: 'dev', name: 'Gerät', ...(k.paused ? { labels: ['erwartet_offline'] } : {}) } };
  hass.labels = { erwartet_offline: { label_id: 'erwartet_offline', name: 'Erwartet offline' } };
  const el: Any = { entity: id, name: 'Kreisname', ...(k.rule ? { color: { state: { [normal]: 'ok' }, default: 'crit' } } : {}), ...(k.named ? { show_state: false } : {}) };
  const card: Any = new AnotherRoomCard();
  card.setConfig({ type: 'custom:not-another-room-card', name: 'Raum', outdoor: false, header: [], elements: [el] });
  card.hass = hass;
  card._syncRegistry();
  return card;
}

function check218(k: Case218): Violation[] {
  const v: Violation[] = [];
  const [id, normal] = NORMAL_218[k.kind];
  const card = card218(k, k.state === 'normal' ? normal : k.state);
  const m0 = card._model.elements[0];
  const dev = card._health().find((d: Any) => d.device?.id === 'dev');
  const back = !!dev?.reasons.some((r: Any) => r.code === 'device.unavailable' || r.code === 'device.missing');
  const chip = card._renderElement(m0);
  const front = /\bunavailable\b/.test(classesOf(chip, 'chip'));
  if (front !== back) v.push(['25', `vorne ${front ? 'offline' : 'erreichbar'}, Rückseite ${back ? 'nicht erreichbar' : 'erreichbar'}`]);
  // the rule maps the normal state to green: anything else that counts as a problem must be an outage
  const problem = card._status(m0).problem;
  if (problem !== back) v.push(['25', `Problem ${problem ? 'ja' : 'nein'}, Rückseite ${back ? 'nicht erreichbar' : 'erreichbar'}`]);
  card._overview = true;
  const inMini = /class="chip\b/.test(flat(card.render()));
  card._overview = false;
  if (inMini !== problem) v.push(['25', `Mini-Modus ${inMini ? 'zeigt' : 'versteckt'} den Kreis, Problem ${problem ? 'ja' : 'nein'}`]);
  if (k.state === 'unknown') {
    // no state text – only the name, where the circle shows its name anyway
    const t = text(chip);
    const plain = card218(k, normal);
    const want = text(plain._renderElement(plain._model.elements[0])) === 'Kreisname' ? 'Kreisname' : '';
    if (t !== want) v.push(['25', `unknown: Text „${t}“ statt „${want}“`]);
  }
  const ctl = card._controlFor(id);
  if (ctl) {
    const locked = disabledOf(sheetFor(card, { controls: [ctl] })._renderRow(ctl)).some(Boolean);
    if (locked !== (k.state === 'unavailable')) v.push(['25', `Steuerung ${locked ? 'gesperrt' : 'frei'} bei ${k.state}`]);
  }
  return v;
}

test('#218 invariant 25: offline in front means unavailable on the back side; unknown stays quiet', () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const report = new Report();
  try {
    let n = 0;
    for (const kind of Object.keys(NORMAL_218) as Kind218[])
      for (const state of ['normal', 'unknown', 'unavailable'] as State218[])
        for (const paused of [false, true])
          for (const rule of [false, true])
            for (const named of [false, true])
              for (const lang of ['de', 'en'] as const) {
                const k: Case218 = { kind, state, paused, rule, named, lang };
                n++;
                for (const [id, detail] of check218(k)) report.add(id, [kind, state, paused ? 'pausiert' : '', rule ? 'Farbregel' : '', named ? 'Name statt Wert' : '', lang].filter(Boolean).join(' · '), detail);
              }
    report.timing.push(`Erreichbar oder nicht: ${n} Fälle`);
  } finally {
    mock.timers.reset();
  }
  const out = report.print();
  console.log(`\n#218 Invariante 25\n${out}`);
  assert.equal(report.byInv.size, 0, `Invarianten verletzt:\n${out}`);
});

// ---------- automatic play after a pause (#222) ----------

type Kind222 = 'nas' | 'tv' | 'plug' | 'cloud';
interface Case222 {
  kind: Kind222;
  main: 'on' | 'off' | 'unknown' | 'unavailable';
  tracker: 'home' | 'not_home' | 'unavailable';
  /** the states changed after the pause was set (an HA restart does that to every state) */
  after: boolean;
}

/** a card with one paused device; `paused: false` – the same card with the pause lifted (what the back side would say) */
function card222(k: Case222, paused: boolean): { card: Any; calls: string[] } {
  const changed = new Date(NOW - (k.after ? 1 : 3) * HOUR).toISOString();
  const s = (state: string, attributes: Any): Any => ({ state, last_changed: changed, attributes });
  const router = { source_type: 'router', friendly_name: 'Tracker' };
  const st: Any = {};
  const ents: Any = {};
  const els: Any[] = [];
  const dev = (id: string, device: string): void => void (ents[id] = { entity_id: id, device_id: device, platform: id.startsWith('device_tracker') ? 'unifi' : 'x' });
  if (k.kind === 'nas') {
    // the tracker is the circle, its throughput sensor has a value even while the NAS is off
    st['device_tracker.nas'] = s(k.tracker, router);
    st['sensor.nas_rx'] = s(k.main === 'unavailable' ? 'unavailable' : '0', { unit_of_measurement: 'B/s', friendly_name: 'NAS RX' });
    dev('device_tracker.nas', 'gear');
    dev('sensor.nas_rx', 'gear');
    els.push({ entity: 'device_tracker.nas' }, { entity: 'sensor.nas_rx' });
  } else if (k.kind === 'tv') {
    // the TV's own router entry merged into its device
    st['media_player.tv'] = s(k.main, { friendly_name: 'Fernseher' });
    st['device_tracker.tv'] = s(k.tracker, router);
    dev('media_player.tv', 'gear');
    dev('device_tracker.tv', 'gear');
    els.push({ entity: 'media_player.tv' });
  } else if (k.kind === 'plug') {
    st['switch.pumpe'] = s(k.main, { friendly_name: 'Pumpe' });
    dev('switch.pumpe', 'gear');
    els.push({ entity: 'switch.pumpe' });
  } else {
    // a cloud device, its router entry joined by `link` (#212)
    st['switch.cloud'] = s(k.main, { friendly_name: 'Cloud-Gerät' });
    st['device_tracker.client'] = s(k.tracker, router);
    dev('switch.cloud', 'gear');
    dev('device_tracker.client', 'client');
    els.push({ entity: 'switch.cloud', link: 'device_tracker.client' });
  }
  const hass = hassOf(st);
  hass.entities = ents;
  hass.devices = {
    gear: { id: 'gear', name: 'Gerät', ...(paused ? { labels: ['erwartet_offline'] } : {}), modified_at: (NOW - 2 * HOUR) / 1000 },
    client: { id: 'client', name: 'Client' },
  };
  hass.labels = { erwartet_offline: { label_id: 'erwartet_offline', name: 'Erwartet offline' } };
  const card: Any = new AnotherRoomCard();
  card.setConfig({ type: 'custom:not-another-room-card', name: 'Raum', outdoor: false, elements: els });
  card.hass = hass;
  card._syncRegistry();
  const calls: string[] = [];
  card._togglePause = async (id: string, on: boolean) => void calls.push(`${id}:${on}`);
  return { card, calls };
}

const OUTAGE_222 = new Set(['device.unavailable', 'device.missing', 'device.disconnected']);

/** 26 – automatic play ⇔ the states changed after the pause and the back side, without the pause, shows no outage */
function check222(k: Case222): Violation[] {
  const v: Violation[] = [];
  const { card, calls } = card222(k, true);
  card._autoResume();
  const lifted = card222(k, false).card;
  const out = lifted._health().some((d: Any) => d.device?.id === 'gear' && d.reasons.some((r: Any) => OUTAGE_222.has(r.code)));
  const want = k.after && !out;
  if ((calls.length > 0) !== want) v.push(['26', `${calls.length ? 'fortgesetzt' : 'pausiert geblieben'}, Rückseite ohne Pause ${out ? 'mit Ausfall' : 'ohne Ausfall'}, Änderung ${k.after ? 'nach' : 'vor'} der Pause`]);
  if (calls.length > 1) v.push(['26', `${calls.length}× fortgesetzt`]);
  if (calls.some((c) => !c.endsWith(':false'))) v.push(['26', 'pausiert statt fortgesetzt']);
  return v;
}

test('#222 invariant 26: a paused device resumes only when it is really back', () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const report = new Report();
  try {
    let n = 0;
    let resumed = 0;
    for (const kind of ['nas', 'tv', 'plug', 'cloud'] as Kind222[])
      for (const main of ['on', 'off', 'unknown', 'unavailable'] as const)
        for (const tracker of ['home', 'not_home', 'unavailable'] as const)
          for (const after of [true, false]) {
            const k: Case222 = { kind, main, tracker, after };
            n++;
            const { card, calls } = card222(k, true);
            card._autoResume();
            resumed += calls.length ? 1 : 0;
            for (const [id, detail] of check222(k)) report.add(id, [kind, `Zustand ${main}`, `Tracker ${tracker}`, after ? 'nach Neustart' : 'unverändert'].join(' · '), detail);
          }
    report.timing.push(`Pause und Fortsetzen: ${n} Fälle, ${resumed} fortgesetzt`);
    assert.ok(resumed > 0 && resumed < n, 'the grid holds both outcomes');
  } finally {
    mock.timers.reset();
  }
  const out = report.print();
  console.log(`\n#222 Invariante 26\n${out}`);
  assert.equal(report.byInv.size, 0, `Invarianten verletzt:\n${out}`);
});

// ---------- names in messages (#221) ----------

interface Case221 {
  windows: 1 | 2;
  named: boolean;
  outdoor: number;
  minutes: number;
  heating: boolean;
  lang: 'de' | 'en';
}

/**
 * 27 – messages speak in the card's words (#221): a window sentence names its window in brackets exactly when the
 * room has more than one window contact – by the name given in the card, else by HA's short name – and never by
 * HA's name when the card gave one.
 */
let seen221 = 0;
function check221(k: Case221): Violation[] {
  const v: Violation[] = [];
  const opened = new Date(NOW - k.minutes * MIN).toISOString();
  const st: Any = {
    'climate.raum': { state: 'heat', attributes: { friendly_name: 'Thermostat', current_temperature: 19.5, temperature: 21, hvac_action: k.heating ? 'heating' : 'idle', hvac_modes: ['off', 'heat'] } },
    'binary_sensor.kontakt_tur': { state: 'on', last_changed: opened, attributes: { device_class: 'window', friendly_name: 'Fenster- und Türkontakt Tür' } },
    'weather.home': { state: 'cloudy', attributes: { temperature: k.outdoor, humidity: 80, friendly_name: 'Zuhause' } },
  };
  if (k.windows === 2) st['binary_sensor.zweites'] = { state: 'off', last_changed: opened, attributes: { device_class: 'window', friendly_name: 'Fensterkontakt Zwei' } };
  const hass = hassOf(st, { language: k.lang });
  hass.entities = { 'binary_sensor.kontakt_tur': { entity_id: 'binary_sensor.kontakt_tur', device_id: 'kontakt', platform: 'x' } };
  hass.devices = { kontakt: { id: 'kontakt', name: 'Fenster- und Türkontakt' } };
  const els: Any[] = [{ entity: 'binary_sensor.kontakt_tur', ...(k.named ? { name: 'Nordfenster' } : {}) }];
  if (k.windows === 2) els.push({ entity: 'binary_sensor.zweites' });
  const card: Any = new AnotherRoomCard();
  card.setConfig({ type: 'custom:not-another-room-card', name: 'Raum', header: [{ channels: [{ climate: 'climate.raum' }] }], elements: els, outdoor: 'weather.home', season: 'heating' });
  card.hass = hass;
  card._syncRegistry();
  const req = card._headerSheet('messages');
  const reasons = [...(req.reasons ?? []), ...card._model.elements.flatMap((e: Any) => card._elementRequest(e).reasons ?? [])].filter((r: Any) => /window/.test(r.code));
  const want = k.windows > 1 ? (k.named ? 'Nordfenster' : 'Tür') : undefined;
  seen221 += reasons.length;
  for (const r of reasons) {
    const said = [card._reasonText(r), sheetFor(card, req)._reasonText(r)];
    for (const t of said) {
      const br = /\(([^)]*)\)/.exec(t.replace(/\(Farbregel\)|\(colour rule\)/g, ''))?.[1];
      if (br !== want) v.push(['27', `${r.code}: Klammer „${br ?? '–'}“ statt „${want ?? '–'}“ in „${t}“`]);
      if (k.named && /Tür/.test(t)) v.push(['27', `HA-Name trotz Kartenname: „${t}“`]);
    }
  }
  return v;
}

test('#221 invariant 27: messages speak in the card\'s words; a window in brackets only among several', () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const report = new Report();
  try {
    let n = 0;
    seen221 = 0;
    for (const windows of [1, 2] as const)
      for (const named of [false, true])
        for (const outdoor of [-2, 8])
          for (const minutes of [5, 20, 125])
            for (const heating of [false, true])
              for (const lang of ['de', 'en'] as const) {
                const k: Case221 = { windows, named, outdoor, minutes, heating, lang };
                n++;
                for (const [id, detail] of check221(k)) report.add(id, [`${windows} Fenster`, named ? 'mit Namen' : 'ohne Namen', `${outdoor} °C draußen`, `${minutes} min`, heating ? 'heizt' : 'ruht', lang].join(' · '), detail);
              }
    report.timing.push(`Namen in Meldungen: ${n} Fälle, ${seen221} Fenster-Meldungen`);
    assert.ok(seen221 >= n, 'every case says something about its window');
  } finally {
    mock.timers.reset();
  }
  const out = report.print();
  console.log(`\n#221 Invariante 27\n${out}`);
  assert.equal(report.byInv.size, 0, `Invarianten verletzt:\n${out}`);
});

// ---------- setpoint lock while a window is open (#236) ----------

type Kind236 = 'thermostat' | 'two thermostats' | 'target number' | 'fridge';
interface Case236 {
  kind: Kind236;
  /** the room's window contacts (`windows:` and as a circle) */
  contacts: string[];
  season: 'heating' | 'summer';
  unlocked: boolean;
  lang: 'de' | 'en';
}

/** 29 – window open ⇔ the room's setpoint is locked (until released by hand); a locked setpoint never reaches HA */
function check236(k: Case236): Violation[] {
  const v: Violation[] = [];
  const climate = (o: Any = {}): Any => ({ state: 'heat', attributes: { temperature: 12, current_temperature: 19, min_temp: 5, max_temp: 30, hvac_modes: ['heat', 'auto'], friendly_name: 'Thermostat', ...o } });
  const st: Any = {
    'climate.a': climate(),
    'climate.b': climate({ temperature: 13 }),
    'number.soll': { state: '12', attributes: { min: 5, max: 30, step: 0.5, unit_of_measurement: '°C', friendly_name: 'Sollwert' } },
    'sensor.ist': { state: '19', attributes: { device_class: 'temperature', unit_of_measurement: '°C' } },
    'climate.kalt': { state: 'cool', attributes: { temperature: 5, current_temperature: 6, min_temp: 2, max_temp: 9, target_temp_step: 1, hvac_modes: ['cool'], friendly_name: 'Kühlschrank' } },
    ...Object.fromEntries(k.contacts.map((state, i) => [`binary_sensor.w${i}`, { state, attributes: { device_class: 'window', friendly_name: `Fenster ${i}` } }])),
  };
  const hass = hassOf(st, { language: k.lang });
  const calls: Any[] = [];
  hass.callService = async (_d: string, service: string, data: Any) => void calls.push({ service, ...data });
  const card: Any = new AnotherRoomCard();
  const ids = k.contacts.map((_, i) => `binary_sensor.w${i}`);
  card.setConfig({
    type: 'custom:not-another-room-card',
    name: 'Raum',
    season: k.season,
    header: k.kind === 'thermostat' ? [{ channels: [{ climate: 'climate.a' }] }] : k.kind === 'two thermostats' ? [{ channels: [{ climate: 'climate.a' }] }, { channels: [{ climate: 'climate.b' }] }] : k.kind === 'target number' ? [{ channels: [{ current: 'sensor.ist', target: 'number.soll' }] }] : ['sensor.ist'],
    // the first contact as a circle, the others in the room's list
    elements: [...ids.slice(0, 1), ...(k.kind === 'fridge' ? [{ channels: [{ climate: 'climate.kalt' }], name: 'Kühlschrank' }] : [])],
    windows: ids.slice(1),
  });
  card.hass = hass;
  card.shouldUpdate(new Map([['hass', undefined]]));
  card._syncRegistry();
  const req = k.kind === 'fridge' ? card._channelRequest(card._model.elements.at(-1).channels, 'Kühlschrank') : card._headerSheet('control');
  const sheet = sheetFor(card, req);
  Object.defineProperty(sheet, '_unlocked', { value: k.unlocked, writable: true });
  const open = k.contacts.includes('on');
  const want = open && !k.unlocked && k.kind !== 'fridge';
  const controls = req.controls.filter((c: Any) => c.kind === 'climate' || c.kind === 'number');
  if (!controls.length) return [['29', 'kein Sollwert im Fenster']];
  for (const c of controls) {
    // both places with plus/minus: the big setpoint and the compact row
    for (const [where, tpl] of [['groß', c.kind === 'climate' ? sheet._renderDial(c) : undefined], ['Zeile', sheet._renderRow(c)]] as const) {
      if (!tpl) continue;
      const off = disabledOf(tpl).slice(0, 2);
      if (off.some((x) => x !== want)) v.push(['29', `${c.entity} (${where}): Knöpfe ${off.join('/')} statt ${want}`]);
    }
    calls.length = 0;
    sheet._setTarget(c, 20);
    if (calls.length !== (want ? 0 : 1)) v.push(['29', `${c.entity}: ${calls.length} Aufrufe, gesperrt ${want}`]);
  }
  // the note is there exactly when the lock concerns this window – and says which of the two it is
  const tab = flat(sheet._renderControlTab(req, { count: 0, own: [], devices: [] }));
  const said = text(tab);
  const dict: Any = k.lang === 'de' ? de : en;
  const note = open && k.kind !== 'fridge';
  if (said.includes(dict['sheet.window_lock']) !== (note && !k.unlocked)) v.push(['29', `Hinweis „gesperrt“ falsch: „${said}“`]);
  if (said.includes(dict['sheet.unlocked']) !== (note && k.unlocked)) v.push(['29', `Hinweis „dauerhaft“ falsch: „${said}“`]);
  // the way out is a lock symbol: its words are in the tooltip and for screen readers
  const button = tab.includes(`aria-label=${dict['sheet.unlock']} title=${dict['sheet.unlock']}`);
  if (button !== (note && !k.unlocked)) v.push(['29', `Schloss ${button ? 'da' : 'fehlt'}, gesperrt ${note && !k.unlocked}`]);
  // the window opens within the second the taps are collected: nothing is sent
  if (!open && k.contacts.length && k.kind !== 'fridge') {
    calls.length = 0;
    sheet._draft = { c: controls[0], v: 21 };
    sheet.hass = { ...hass, states: { ...hass.states, 'binary_sensor.w0': { ...hass.states['binary_sensor.w0'], state: 'on' } } };
    sheet._flush();
    if (calls.length !== (k.unlocked ? 1 : 0)) v.push(['29', 'Fenster ging während des Sammelns auf, Sollwert trotzdem gesendet']);
  }
  return v;
}

test('#236 invariant 29: window open – the room setpoint is locked, a fridge never', () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const report = new Report();
  try {
    let n = 0;
    for (const kind of ['thermostat', 'two thermostats', 'target number', 'fridge'] as const)
      for (const contacts of [[], ['off'], ['on'], ['unavailable'], ['unknown'], ['off', 'on'], ['unavailable', 'on'], ['off', 'off']])
        for (const season of ['heating', 'summer'] as const)
          for (const unlocked of [false, true])
            for (const lang of ['de', 'en'] as const) {
              n++;
              for (const [id, detail] of check236({ kind, contacts, season, unlocked, lang })) report.add(id, [kind, `Fenster ${contacts.join('+') || 'keins'}`, season, unlocked ? 'entsperrt' : '', lang].filter(Boolean).join(' · '), detail);
            }
    report.timing.push(`Sollwert-Sperre: ${n} Fälle`);
  } finally {
    mock.timers.reset();
  }
  const out = report.print();
  console.log(`\n#236 Invariante 29\n${out}`);
  assert.equal(report.byInv.size, 0, `Invarianten verletzt:\n${out}`);
});

test('#236 the lock is back after closing the window or the sheet; a waiting change is sent on closing', () => {
  const hass = hassOf({
    'climate.a': { state: 'heat', attributes: { temperature: 12, current_temperature: 19, min_temp: 5, max_temp: 30, hvac_modes: ['heat'] } },
    'binary_sensor.w': { state: 'on', attributes: { device_class: 'window' } },
  });
  const calls: Any[] = [];
  hass.callService = async (_d: string, _s: string, data: Any) => void calls.push(data.temperature);
  const c = { kind: 'climate', entity: 'climate.a' };
  const sheet = sheetFor({ hass }, { controls: [c], windowIds: ['binary_sensor.w'], entities: [], series: [] });
  Object.defineProperty(sheet, '_unlocked', { value: true, writable: true });
  sheet._draft = { c, v: 18 };
  sheet._closed();
  assert.deepEqual([calls, sheet._unlocked], [[18], false]);
  sheet._setTarget(c, 12.5);
  assert.deepEqual(calls, [18]);
  // released, then the window closes: the next opening locks again
  sheet._unlocked = true;
  sheet.willUpdate();
  assert.equal(sheet._unlocked, true);
  sheet.hass = { ...hass, states: { ...hass.states, 'binary_sensor.w': { ...hass.states['binary_sensor.w'], state: 'off' } } };
  sheet.willUpdate();
  assert.equal(sheet._unlocked, false);
});

test('#201 invariant 13: German and English have the same keys', () => {
  const missingEn = Object.keys(de).filter((k) => !(k in en));
  const missingDe = Object.keys(en).filter((k) => !(k in de));
  assert.deepEqual({ missingEn, missingDe }, { missingEn: [], missingDe: [] });
});
