// #234, step 3: the incident card – what it says in each view, what it keeps, what it asks. The house and its known
// Wednesday are those of incidents.test.ts.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dayStart } from '../src/core/day.js';
import { ArcDetailSheet } from '../src/sheet/detail-sheet.js';
import { hassOf as fixtureHass } from './harness.js';
import { CARDS, D, DAY, House, TZ, at, house } from './house.js';
import { type Any, HOUR, MIN, flat, sheetFor, text } from './helpers.js';

// ---------- a page: address, timers and storage ----------
const G = globalThis as Any;
let timers: Array<{ id: number; f: () => void; ms: number }> = [];
let nextTimer = 1;
G.window = {
  setTimeout: (f: () => void, ms: number) => (timers.push({ id: nextTimer, f, ms }), nextTimer++),
  clearTimeout: (id: number) => (timers = timers.filter((t) => t.id !== id)),
};
G.location = { pathname: '/wall-panel/0' };
let store: Any = {};
function freshStorage(): void {
  store = {};
  G.localStorage = Object.defineProperties(store, {
    getItem: { value: (k: string) => store[k] ?? null },
    setItem: { value: (k: string, v: string) => void (store[k] = v) },
    removeItem: { value: (k: string) => void delete store[k] },
  });
}
freshStorage();
/** the windows the card opened last */
let opened: Any[] = [];
let sheetOpen = false;
(ArcDetailSheet as Any).show = (hass: Any, req: Any) => {
  opened.push(req);
  sheetOpen = true;
  return { get isOpen() { return sheetOpen; }, req, hass, requestUpdate: () => undefined };
};
const { NotAnotherIncidentCard } = await import('../src/cards/incident-card.js');
const { CACHE: LINKS } = await import('../src/core/link-quality.js');
const { NotAnotherIncidentBadge } = await import('../src/cards/incident-badge.js');
const { NotAnotherIncidentEditor } = await import('../src/editor/incident-editor.js');
const { incidentExport } = await import('../src/editor/incident-export.js');

let unique = 0;
/** Home Assistant at `t`, with our cards on the dashboard "wall-panel" */
function hassAt(h: House, t: number, cards: Any[], o: Any = {}): Any {
  const hass = h.hass(t);
  const ask = hass.callWS;
  hass.callWS = async (m: Any) => (m.type === 'lovelace/config' ? (o.dashboard ? o.dashboard(m.url_path) : { views: [{ cards }] }) : ask(m));
  if (o.language) hass.language = hass.locale.language = o.language;
  return hass;
}

/** an incident card on the page; `ready`: its diary is written */
async function open(h: House, t: number, config: Any = {}, o: Any = {}, Element: any = NotAnotherIncidentCard): Promise<Any> {
  // never the house of another test
  const cards = [...(o.cards ?? CARDS)].map((c, i) => (i ? c : { ...c, test: unique++ }));
  const c: Any = new Element();
  Object.defineProperty(c, 'isConnected', { value: true, configurable: true });
  c.getRootNode = () => ({});
  c.setConfig({ type: 'custom:not-another-incident-card', ...config });
  c.hass = hassAt(h, t, cards, o);
  LINKS.clear();
  await c._open();
  if (o.settled !== false) await settle(c._house);
  if (o.ready !== false) await c._house.log.update(c.hass);
  return c;
}

/** the cards have loaded what "unstable" needs */
async function settle(house: Any): Promise<void> {
  for (let i = 0; house.settling && i < 200; i++) await new Promise((res) => setTimeout(res, 1));
  assert.ok(!house.settling);
}

async function withNow(t: number, fn: () => Promise<void>): Promise<void> {
  mock.timers.enable({ apis: ['Date'], now: t });
  timers = [];
  opened = [];
  sheetOpen = false;
  try {
    await fn();
  } finally {
    mock.timers.reset();
  }
}
const say = (c: Any): string => text(c.render());
/** the entries on the card: icon, colour, words */
const rows = (v: unknown): string[] => [...flat(v).matchAll(/<button class="inc (\w+)[^>]*>([\s\S]*?)<\/button>/g)].map((m) => `${m[1]} ${m[2].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()}`);
const NOW = at(20, 41);
/** … without the devices that drop out now and then */
const STEADY = CARDS.filter((c: Any) => c.name !== 'Küche' && !/kuehlschrank/.test(JSON.stringify(c)));

test('incident card, now: what the cards say at this moment, since when – and quiet when all is fine', async () => {
  await withNow(at(14, 20), async () => {
    const c = await open(house(), at(14, 20), { name: 'Haus' });
    // five devices behind one gateway are one thing
    assert.match(say(c), /^3 Dinge brauchen dich Haus Jetzt Tag Woche gateway offline seit 14:05 5 Geräte betroffen/);
    // … and what dropped out several times within a day is unstable, without a beginning (1 January 2027)
    assert.deepEqual(rows(c.render()), ['crit gateway offline seit 14:05 5 Geräte betroffen', 'warn kuehlschrank instabil · 4 kurze Ausfälle in 24 h Küche', 'warn ofen instabil · 2 kurze Ausfälle in 24 h Küche']);
    c._leave();
  });
  await withNow(at(14, 50), async () => {
    const c = await open(house(), at(14, 50), {}, { cards: STEADY });
    assert.match(say(c), /^Alles ruhig heute \d Meldungen Jetzt Tag Woche$/);
    assert.match(flat(c.render()), /mdi:home-heart|ok-c/);
    c._leave();
    const en = await open(house(), at(14, 50), {}, { language: 'en', cards: STEADY });
    assert.match(say(en), /^All quiet today \d incidents Now Day Week$/);
    en._leave();
  });
  await withNow(at(2), async () => {
    // before the diary is written: no word about today
    const c = await open(house(), at(2), {}, { ready: false, cards: STEADY });
    assert.equal(say(c), 'Alles ruhig Jetzt Tag Woche');
    assert.equal(c._house.log.at, 0);
    c._leave();
  });
});

test('incident card, day: the known Wednesday – the most severe first, each entry with its lane', async () => {
  await withNow(NOW, async () => {
    const c = await open(house(), NOW, { view: 'day', max: 20 });
    assert.match(say(c), /^9 Meldungen 16\. Dezember Heute Jetzt /);
    assert.deepEqual(rows(c.render()), [
      'crit Rauch 19:01 Keller 1 min',
      'crit trockner nicht erreichbar 17:00 Küche 20 min',
      'crit Miele nicht erreichbar 16:00 4 Geräte betroffen 6 min',
      'crit gateway offline 14:05 5 Geräte betroffen 35 min',
      'crit kuehlschrank nicht erreichbar 09:05 Küche · 3× 34 min',
      'crit Schimmelrisiko hoch 08:00 Büro 1 h 30 min',
      'crit ofen nicht erreichbar 03:00 Küche 15 min',
      'warn Leistung 4.200 W – ab 4.000 W gelb (Farbregel) 20:00 Keller 30 min',
      'warn Fenster zu lange offen – kühlt aus 07:08 Büro 26 min',
    ]);
    // the fridge: three strokes, the part of the day that has not come yet is marked
    const lane = /kuehlschrank nicht erreichbar[\s\S]*?<span class="lane"[^>]*>([\s\S]*?)<\/span>/.exec(flat(c.render()))![1];
    assert.deepEqual([...lane.matchAll(/<i class=(\w+) style="left:([\d.]+)%;width:([\d.]+)%"/g)].map((m) => [m[1], Math.round(Number(m[2])), Number(m[3]) > 0]), [['crit', 38, true], ['crit', 47, true], ['crit', 53, true]]);
    assert.match(lane, /<u style="left:86\.\d+%"/);
    c._leave();
  });
});

test('incident card: more than fits – "+n" in the colour of the most severe hidden one, the window has them all', async () => {
  await withNow(NOW, async () => {
    for (const max of [1, 5, 7, 8, 9]) {
      const c = await open(house(), NOW, { view: 'day', max });
      const out = flat(c.render());
      assert.equal(rows(c.render()).length, max);
      const more = /<button class="more"[^>]*><span class="dot (\w+)-c"><\/span>([^<]*)/.exec(out);
      if (max === 9) assert.equal(more, null);
      else assert.deepEqual([more![1], more![2]], [max < 7 ? 'crit' : 'warn', max === 8 ? '+1 weitere Meldung' : `+${9 - max} weitere Meldungen`]);
      c._openAll(0);
      const req = opened.pop();
      assert.deepEqual([req.title, req.subtitle], ['Mittwoch, 16. Dezember', '9 Meldungen']);
      assert.deepEqual([...flat(req.list()).matchAll(/class="i-sec">([^<]*)/g)].map((m) => m[1]), ['Sicherheit · 1', 'Rot · 6', 'Gelb · 2']);
      assert.equal(rows(req.list()).length, 9);
      // the detail window shows it, without tabs or a device line
      const sheet = text(sheetFor(c, req, undefined).render());
      assert.match(sheet, /^Mittwoch, 16\. Dezember 9 Meldungen Sicherheit · 1 Rauch/);
      c._leave();
    }
  });
});

test('incident card, days: back as far as there is data, the day by its name below the arrows, the date below the number', async () => {
  await withNow(NOW, async () => {
    const c = await open(house(), NOW, { view: 'day' });
    const step = (key: string): RegExpExecArray | null => new RegExp(`<button class="step ${key}" \\?disabled=(\\w*)`).exec(flat(c.render()));
    const off = (key: string): boolean => {
      const d = c._day;
      return key === 'next' ? d === 0 : !c._days[d + 1] || c._days[d + 1].empty;
    };
    assert.ok(step('prev') && step('next') && off('next') && !off('prev'));
    const names: string[] = [];
    const head = (x: Any): string => /<div class="h-s">([^<]*)[\s\S]*?<span>([^<]*)<\/span><\/div>/.exec(flat(x.render()))!.slice(1).join(' | ');
    assert.equal(head(c), '16. Dezember | Heute');
    for (let d = 1; d < 7; d++) {
      assert.ok(!off('prev'));
      c._tap('day', d);
      names.push(head(c));
      assert.match(say(c), /^Keine Meldungen /);
    }
    assert.ok(off('prev'));
    assert.deepEqual(names, ['15. Dezember | Gestern', '14. Dezember | Vorgestern', '13. Dezember | Sonntag', '12. Dezember | Samstag', '11. Dezember | Freitag', '10. Dezember | Donnerstag']);
    // back to today: a tap on the tab
    c._tap('day');
    assert.equal(head(c), '16. Dezember | Heute');
    c._leave();
    const en = await open(house(), NOW, { view: 'day' }, { language: 'en' });
    assert.deepEqual([0, 1, 2, 3].map((d) => (en._tap('day', d), head(en))), ['December 16 | Today', 'December 15 | Yesterday', 'December 14 | 2 days ago', 'December 13 | Sunday']);
    en._leave();
  });
});

test('incident card, week: a line per day with counts, what comes often below', async () => {
  await withNow(at(24 + 12), async () => {
    const h = house();
    h.during('sensor.kuehlschrank', at(-30), at(-29), 'unavailable');
    const c = await open(h, at(24 + 12), { view: 'week' });
    const out = say(c);
    // Thursday: the window left open over midnight; Wednesday: the known day, Monday evening: the fridge
    assert.match(out, /^11 Meldungen 11\.\s?–\s?17\. Dezember Jetzt Tag Woche Heute Heute 1 Mittwoch Mi 7 2 Dienstag Di ruhig Montag Mo 1 Sonntag So ruhig Samstag Sa ruhig Freitag Fr ruhig 0 6 12 18 24 Tipp auf einen Tag öffnet seine Liste Am häufigsten kuehlschrank nicht erreichbar · Küche 4×$/);
    assert.match(flat(c.render()), /aria-label=Mittwoch, Rot 7, Gelb 2 /);
    // a tap on a day opens its list
    c._tap('day', 1);
    assert.match(say(c), /^9 Meldungen 16\. Dezember Gestern Jetzt/);
    c._leave();
  });
});

test('incident card: a day not worked out yet is "loading", never "quiet"; no data is named', async () => {
  await withNow(NOW, async () => {
    const c = await open(house(), NOW, { view: 'week' }, { ready: false });
    assert.match(say(c), /^Einen Moment … 10\.\s?–\s?16\. Dezember · 0 von 7 Tagen geladen/);
    assert.ok(!say(c).includes('ruhig') && !say(c).includes('Keine'));
    c._tap('day');
    assert.match(say(c), /^Einen Moment … 16\. Dezember Heute Jetzt Tag Woche (Schaue|Suche|Ich blicke|Sortiere|Blättere) .* …$/);
    c._leave();
    // the history reaches back to Tuesday noon only
    const h = house();
    const start = at(-12);
    const all = house();
    for (const id in h.series) h.series[id] = [{ ...all.series[id].filter((e) => e.lu * 1000 <= start).pop()!, lu: start / 1000 }, ...h.series[id].filter((e) => e.lu * 1000 > start)];
    const d = await open(h, NOW, { view: 'week' });
    assert.match(say(d), /^9 Meldungen 15\.\s?–\s?16\. Dezember /);
    assert.match(say(d), /Daten gibt es ab 15\. Dez\., 12:00/);
    d._tap('day', 1);
    assert.equal(d._days[1].empty, false);
    assert.equal(d._days[2].empty, true);
    d._tap('week');
    assert.match(flat(d.render()), /<b style="left:0\.00%;width:50\.00%" title=Keine Daten>/);
    d._leave();
    // nothing at all
    const none = await open(house(), NOW, { view: 'day' }, { ready: false });
    none.hass.callWS = async () => ({});
    await none._house.log.update(none.hass);
    assert.match(say(none), /^Keine Daten 16\. Dezember Heute /);
    none._leave();
  });
});

test('incident card: the diary is kept – a new page view asks only for what came since, with the same result', async () => {
  freshStorage();
  const h = house();
  const lists = (c: Any): string => JSON.stringify(c._house.days().map((d: Any) => [d.from, d.incidents.map((i: Any) => [i.key, i.times.map((t: Any) => [Math.round(t.from / MIN), Math.round(t.to / MIN)]), i.lasting])]));
  let first = '';
  await withNow(NOW, async () => {
    const c = await open(h, NOW);
    first = Object.keys(store)[0];
    assert.equal(Object.keys(store).length, 1);
    assert.ok(store[first].length < 60_000, `${store[first].length}`);
    // no names, no texts: codes and values
    assert.ok(!store[first].includes('nicht erreichbar'));
    c._leave();
  });
  await withNow(NOW + 70 * MIN, async () => {
    const { IncidentLog } = await import('../src/cards/incident-log.js');
    const configs = [...CARDS] as Any[];
    const hass = hassAt(h, NOW + 70 * MIN, configs) as any;
    h.asked = [];
    const log = new IncidentLog(configs as any, first.slice(first.indexOf(':') + 1));
    // what is kept shows at once
    assert.ok(log.day(0, hass).incidents.length === 9 && log.day(6, hass).until > log.day(6, hass).from);
    await log.update(hass);
    const from = Math.min(...h.asked.filter((m) => m.no_attributes).map((m) => Date.parse(m.start_time)));
    assert.ok(from >= NOW - 25 * HOUR, new Date(from).toISOString());
    const anew = await open(h, NOW + 70 * MIN);
    assert.equal(lists({ _house: { days: () => [0, 1, 2, 3, 4, 5, 6].map((d) => log.day(d, hass)) } }), lists(anew));
    // half an hour later in the same view: only the last minutes
    h.asked = [];
    await log.update({ ...hassAt(h, NOW + 100 * MIN, configs), entities: hass.entities, devices: hass.devices } as any, NOW + 100 * MIN);
    assert.ok(Math.min(...h.asked.filter((m) => m.start_time).map((m) => Date.parse(m.start_time))) >= NOW + 55 * MIN);
    anew._leave();
  });
  // damaged or blocked storage: worked out again
  store[first] = '{"days": 5';
  await withNow(NOW, async () => {
    const c = await open(house(), NOW);
    assert.equal(c._house.days()[0].incidents.length, 9);
    c._leave();
  });
});

test('incident card: over midnight – yesterday is completed, today begins', async () => {
  const h = house();
  await withNow(at(23, 50), async () => {
    const cards = CARDS as Any[];
    const c = await open(h, at(23, 50), { view: 'day' });
    assert.equal(c._house.days()[0].incidents.find((i: Any) => i.key.startsWith('regulation.window_long')).times.length, 2);
    for (const t of [at(24, 3), at(24, 40)]) {
      mock.timers.setTime(t);
      await c._house.log.update(hassAt(h, t, cards), t);
      c._refresh();
      const [today, yesterday] = c._house.days();
      assert.equal(yesterday.incidents.length, 9);
      assert.equal(new Date(yesterday.incidents.find((i: Any) => i.key.startsWith('regulation.window_long')).times[1].to).toISOString(), new Date(at(24) - 1).toISOString());
      // three minutes are not enough for yellow, half an hour is
      assert.equal(today.incidents.length, t > at(24, 10) ? 1 : 0);
    }
    c._leave();
  });
});

test('incident card: what has been so for days is one line at the end and does not count – unless it is a safety alarm', async () => {
  const h = new House({ 'sensor.a': { attributes: { friendly_name: 'A' }, device: 'kiste' }, 'sensor.b': { attributes: { friendly_name: 'B' } }, 'binary_sensor.w': { attributes: { friendly_name: 'Leck', device_class: 'moisture' } } });
  h.put('sensor.a', D - 9 * DAY, 'gut').put('sensor.a', D - 3 * DAY, 'unavailable').put('sensor.b', D - 9 * DAY, 'gut').put('sensor.b', at(10), 'schlecht').put('binary_sensor.w', D - 9 * DAY, 'off');
  const cards = [
    { type: 'custom:not-another-room-card', name: 'Keller', elements: [{ entity: 'sensor.a' }, { entity: 'binary_sensor.w' }] },
    { type: 'custom:not-another-room-card', name: 'Garage', elements: [{ entity: 'sensor.b', color: { state: { schlecht: 'warn' } } }] },
  ];
  await withNow(at(9), async () => {
    const c = await open(h, at(9), {}, { cards });
    assert.equal(say(c), 'Nichts Neues heute noch nichts Jetzt Tag Woche Dauerhaft kiste nicht erreichbar · Keller');
    c._tap('day');
    assert.match(say(c), /^Keine Meldungen 16\. Dezember Heute Jetzt Tag Woche Dauerhaft kiste nicht erreichbar · Keller$/);
    c._leave();
  });
  await withNow(at(12), async () => {
    const c = await open(h, at(12), {}, { cards });
    assert.match(say(c), /^1 Ding braucht dich heute 1 Meldung .* B: schlecht \(Farbregel\) seit 10:00 Garage Dauerhaft kiste nicht erreichbar · Keller$/);
    c._leave();
  });
  h.put('binary_sensor.w', D - 4 * DAY, 'on');
  await withNow(at(12), async () => {
    const c = await open(h, at(12), {}, { cards });
    assert.match(say(c), /^2 Dinge brauchen dich .* Wasser seit Samstag Keller/);
    c._leave();
  });
});

test('incident card: paused by now – gone from now and from the past', async () => {
  await withNow(NOW, async () => {
    const h = house();
    const c = await open(h, NOW, { view: 'day', max: 20 });
    assert.ok(say(c).includes('kuehlschrank nicht erreichbar'));
    const hass = hassAt(h, NOW, CARDS as Any[]);
    hass.devices = { ...hass.devices, kuehlschrank: { ...hass.devices.kuehlschrank, labels: ['erwartet_offline'] } };
    c._house.push(hass);
    assert.ok(!say(c).includes('kuehlschrank') && /^8 Meldungen/.test(say(c)));
    c._leave();
  });
});

test('incident card: the tab "now" has a dot in the other views while something is going on', async () => {
  await withNow(at(14, 20), async () => {
    const c = await open(house(), at(14, 20));
    const dot = (): string | undefined => /role="tab"[^>]*>Jetzt<span class="dot (\w+)-c" title=([^>]*)>/.exec(flat(c.render()))?.slice(1).join(' ');
    assert.equal(dot(), undefined);
    c._tap('week');
    assert.equal(dot(), 'crit 3 Dinge brauchen dich');
    c._leave();
  });
  await withNow(at(14, 50), async () => {
    const c = await open(house(), at(14, 50), { view: 'week' }, { cards: STEADY });
    assert.ok(!/Jetzt<span class="dot/.test(flat(c.render())));
    c._leave();
  });
});

test('incident card: untouched for two minutes it goes back to its start view – not while a window is open', async () => {
  await withNow(NOW, async () => {
    const c = await open(house(), NOW);
    const back = (): Any => timers.find((t) => t.ms === 2 * MIN);
    const fire = (): void => {
      const t = back();
      timers = timers.filter((x) => x !== t);
      t.f();
    };
    c._touched();
    assert.equal(back(), undefined);
    c._tap('day', 2);
    assert.equal(timers.filter((t) => t.ms === 2 * MIN).length, 1);
    // every touch starts the two minutes anew
    const before = back().id;
    c._touched();
    assert.ok(back().id !== before && timers.filter((t) => t.ms === 2 * MIN).length === 1);
    c._openAll(2);
    fire();
    assert.deepEqual([c._view, c._day], ['day', 2]);
    sheetOpen = false;
    fire();
    assert.deepEqual([c._view, c._day], ['now', 0]);
    // the start view itself, but another day: also back
    const d = await open(house(), NOW, { view: 'day' });
    d._tap('day', 3);
    fire();
    assert.deepEqual([d._view, d._day], ['day', 0]);
    c._leave();
    d._leave();
  });
});

test('incident card: a tap opens the device\'s window or the room\'s – messages for now, the history for the past', async () => {
  await withNow(at(17, 10), async () => {
    const c = await open(house(), at(17, 10), { max: 20 });
    const [dryer] = c._now;
    c._openIncident(dryer, undefined);
    let r = opened.pop();
    assert.deepEqual([r.title, r.subtitle, r.facet, r.page, r.hours], ['trockner', 'Küche', 'messages', 'trockner', undefined]);
    assert.match(text(sheetFor(c, r, 'messages').render()), /trockner nicht erreichbar .* Geräteseite ↗/);
    // an admin only: the page of the device
    c.hass.user = { is_admin: false };
    assert.ok(!text(sheetFor(c, r, 'messages').render()).includes('Geräteseite ↗'));
    const list = c._days[0].incidents;
    const of = (key: string): Any => list.find((i: Any) => i.key.startsWith(key));
    c._openIncident(of('climate.mould'), 0);
    r = opened.pop();
    assert.deepEqual([r.title, r.subtitle, r.facet, r.page, r.hours], ['Raumklima', 'Büro', 'history', undefined, undefined]);
    // a window open too long is about the room as well, although the contact is a circle of its own
    c._openIncident(of('regulation.window_long'), 0);
    assert.equal(opened.pop().title, 'Raumklima');
    // yesterday or earlier: a range that reaches back to it
    c._openIncident(of('climate.mould'), 2);
    assert.equal(opened.pop().hours, 72);
    // a device named in the room's window: its own window, and the way back
    r.onDevice('thermostat');
    const dev = opened.pop();
    assert.deepEqual([dev.page, typeof dev.back], ['thermostat', 'function']);
    dev.back();
    assert.equal(opened.pop().title, 'Raumklima');
    // one cause for several devices: which – and from there to each
    c._openIncident(of('gateway'), 0);
    r = opened.pop();
    assert.deepEqual([r.title, r.subtitle, rows(r.list()).length], ['gateway offline', '5 Geräte betroffen', 5]);
    assert.ok(rows(r.list()).every((x) => /^crit \w+ nicht erreichbar Flur$/.test(x)));
    c._openReason(of('gateway').devices[0].card, of('gateway').devices[0].reason, 0, r.back);
    assert.equal(opened.pop().facet, 'history');
    c._leave();
  });
});

test('incident card: which cards – another dashboard, several, by name; what does not fit is said', async () => {
  await withNow(NOW, async () => {
    const issues = (c: Any): string[] => c._issues.map((i: Any) => `${i.path} ${i.key}`);
    const names = (c: Any): string[] => c._house.cards.map((x: Any) => x.title);
    let c = await open(house(), NOW, { exclude: ['Küche', 'keller'] }, { ready: false });
    assert.deepEqual([names(c), issues(c)], [['Büro', 'Flur', 'kuehlschrank'], []]);
    c._leave();
    c = await open(house(), NOW, { include: ['Flur', 'Bad'] }, { ready: false });
    assert.deepEqual([names(c), issues(c)], [['Flur'], ['include incident.unknown_card']]);
    assert.match(say(c), /Konfiguration prüfen \(1\) include Keine Karte heißt „Bad“\. Es gibt: Büro, Küche, Keller, Flur, kuehlschrank\./);
    c._leave();
    // two dashboards, the same card on both counts once; a third does not exist
    const asked: Any[] = [];
    const dashboard = (p: any): Any => {
      asked.push(p);
      if (p === 'weg') throw new Error('config_not_found');
      return { views: [{ cards: p === null ? [CARDS[1], CARDS[2]] : [{ type: 'vertical-stack', cards: [CARDS[2], CARDS[3]] }] }] };
    };
    c = await open(house(), NOW, { dashboard: ['lovelace', '/phone/0', 'weg'] }, { ready: false, dashboard });
    assert.deepEqual([asked, names(c), issues(c)], [[null, 'phone', 'weg'], ['Küche', 'Keller', 'Flur'], ['dashboard incident.dashboard_missing']]);
    c._leave();
    for (const [answer, key] of [[{ views: [] }, 'no_cards'], [{ strategy: { type: 'home' } }, 'generated'], [undefined, 'generated']] as Array<[Any, string]>) {
      c = await open(house(), NOW, {}, { ready: false, dashboard: () => { if (!answer) throw new Error('config_not_found'); return answer; } });
      assert.deepEqual(issues(c), [`dashboard incident.${key}`]);
      assert.match(say(c), /^Keine Karten gefunden Konfiguration prüfen \(1\)/);
      c._leave();
    }
    // a card with a mistake is named and left out
    c = await open(house(), NOW, {}, { ready: false, cards: [...CARDS, { type: 'custom:not-another-device-card', name: 'Kaputt' }] });
    assert.deepEqual([names(c).length, issues(c), c._issues[0].params.name], [5, ['dashboard incident.broken'], 'Kaputt']);
    c._leave();
  });
});

test('incident card: only the cards concerned are asked again, a starting Home Assistant says nothing', async () => {
  await withNow(NOW, async () => {
    const h = house();
    const c = await open(h, NOW);
    const asked: string[] = [];
    for (const x of c._house.cards) {
      const incidents = x.incidents.bind(x);
      x.incidents = (): Any => (asked.push(x.title), incidents());
    }
    const next = (states: Any, o: Any = {}): Any => (c.hass = { ...c.hass, ...o, states: { ...c.hass.states, ...states } });
    const st = (id: string, state: string): Any => ({ [id]: { ...c.hass.states[id], state, last_changed: new Date(Date.now()).toISOString() } });
    c._house.push(next(st('light.fremd', 'on')));
    assert.deepEqual(asked, []);
    const round = c._round;
    c._house.push(next(st('switch.licht', 'unavailable')));
    assert.deepEqual(asked, ['Flur']);
    assert.ok(c._round > round && /^2 Dinge brauchen dich/.test(say(c)));
    // half of the house unavailable while Home Assistant starts
    const before = say(c);
    c._house.push(next({ ...st('switch.taster', 'unavailable'), ...st('switch.lampe', 'unavailable') }, { config: { ...c.hass.config, state: 'STARTING' } }));
    assert.equal(say(c), before);
    // rules turn by time as well: after a minute every card is asked, two at a time
    asked.length = 0;
    mock.timers.setTime(NOW + 2 * MIN);
    for (let i = 0; i < 3; i++) c._house.push(next(st('light.fremd', String(i)), { config: { ...c.hass.config, state: 'RUNNING' } }));
    assert.ok(new Set(asked).size === 5 && asked.length <= 7, asked.join());
    c._leave();
  });
});

test('incident card: when the diary is written – at once for who looks at it, now and then in the background', async () => {
  await withNow(NOW, async () => {
    const h = house();
    const c = await open(h, NOW);
    const writes: number[] = [];
    c._house.log.update = async () => {
      writes.push(Date.now() - NOW);
      c._house.log.at = Date.now();
    };
    let n = 0;
    const later = (min: number, state?: string): number => {
      mock.timers.setTime(NOW + min * MIN);
      c.hass = { ...c.hass, states: { ...c.hass.states, 'light.fremd': { state: String(n++) }, ...(state ? { 'sensor.kuehlschrank': { ...c.hass.states['sensor.kuehlschrank'], state } } : {}) } };
      const before = writes.length;
      c._house.push(c.hass);
      return writes.length - before;
    };
    assert.deepEqual([later(10), later(16), later(30), later(32)], [0, 1, 0, 1]);
    // opened: what is older than five minutes is brought up to date, after news one minute is enough
    c._tap('day');
    assert.equal(writes.length, 2);
    assert.deepEqual([later(34), later(37.5), later(38, 'unavailable'), later(38.6), later(40)], [0, 1, 0, 1, 0]);
    // nobody there: nothing
    c._leave();
    assert.equal(later(90), 0);
  });
});

test('incident card: two on a page with the same selection share one house', async () => {
  await withNow(NOW, async () => {
    const h = house();
    const cards = [{ ...CARDS[0], test: 'shared' }, ...CARDS.slice(1)];
    const hass = hassAt(h, NOW, cards);
    const make = async (config: Any): Promise<Any> => {
      const c: Any = new NotAnotherIncidentCard();
      Object.defineProperty(c, 'isConnected', { value: true });
      c.setConfig({ type: 'x', ...config });
      c.hass = hass;
      await c._open();
      return c;
    };
    const [a, b, other] = await Promise.all([make({}), make({ view: 'week', max: 3 }), make({ exclude: 'Flur' })]);
    assert.ok(a._house === b._house && a._house !== other._house);
    // a card built anew after switching pages finds it again
    a._leave();
    b._leave();
    assert.equal((await make({}))._house, a._house);
  });
});

test('incident card: the history cannot be loaded – it says so and tries again', async () => {
  await withNow(NOW, async () => {
    const h = house();
    const c = await open(h, NOW, { view: 'day' }, { ready: false });
    const { callWS } = c.hass;
    c.hass.callWS = async () => Promise.reject(new Error('lost'));
    await c._house.log.update(c.hass);
    assert.match(say(c), /^Keine Daten 16\. Dezember Heute Jetzt Tag Woche Der Verlauf ließ sich nicht laden/);
    c.hass.callWS = callWS;
    await c._house.log.update(c.hass);
    assert.match(say(c), /^9 Meldungen/);
    assert.ok(!say(c).includes('ließ sich nicht laden'));
    c._leave();
  });
});

test('incident card: every fixture, every view, both languages – no raw keys, no "undefined"', async () => {
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'test-ui', 'fixtures');
  let entries = 0;
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json') && !f.endsWith('.expected.json'))) {
    const f = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    const now = Date.parse(f.meta.now);
    await withNow(now, async () => {
      for (const language of ['de', 'en']) {
        const hass: Any = fixtureHass(f);
        hass.language = hass.locale.language = language;
        hass.config.time_zone = TZ;
        hass.callWS = async (m: Any) =>
          m.type === 'lovelace/config'
            ? { views: [{ cards: f.cards }] }
            : m.type === 'history/history_during_period'
              ? Object.fromEntries(m.entity_ids.filter((id: string) => hass.states[id]).map((id: string) => [id, [{ s: hass.states[id].state, lu: Date.parse(hass.states[id].last_updated) / 1000, lc: Date.parse(hass.states[id].last_changed) / 1000, ...(m.no_attributes ? {} : { a: hass.states[id].attributes }) }]]))
              : {};
        const c: Any = new NotAnotherIncidentCard();
        Object.defineProperty(c, 'isConnected', { value: true });
        c.setConfig({ type: 'x', max: 3 });
        c.hass = hass;
        await c._open();
        await c._house.log.update(hass);
        for (const view of ['now', 'day', 'week']) {
          c._tap(view);
          const out = say(c);
          assert.ok(!/undefined|NaN|null|\{\w+\}|\[object|incident\.|reason\.|line\./.test(out), `${file} ${view}: ${out}`);
          if (language === 'en') assert.ok(!/Meldung|nicht |Ding|Dauerhaft|ruhig|Batterie|Schimmel|betroffen|Fenster /.test(out), `${file} ${view}: ${out}`);
        }
        const all = [...c._now, ...c._days[0].incidents];
        entries += all.length;
        for (const i of all) {
          const w = c._words(i);
          assert.ok(w.text && w.icon.startsWith('mdi:'), `${file}: ${i.key}`);
          c._openIncident(i, undefined);
          const r = opened.pop();
          assert.ok(r.title && !/undefined|\{/.test(text(sheetFor(c, r, r.list ? undefined : 'messages').render())), `${file}: ${i.key}`);
        }
        // now = what the cards themselves say
        const said = new Set(c._now.flatMap((i: Any) => (i.devices ?? [i]).map((x: Any) => x.reason.code)));
        for (const code of c._house.cards.flatMap((x: Any) => x.incidents().map((r: Any) => r.code))) assert.ok(said.has(code) || code === 'rule.color' || code.startsWith('device.'), `${file}: ${code}`);
        c._leave();
      }
    });
  }
  assert.ok(entries > 40, `${entries}`);
});

// ---------- step 3, after the first test in the house: no jumping, name optional, the badge ----------

/** two rooms: "A" has been gone for days, "B" turned bad at 10:00 */
function twoRooms(): { h: House; cards: Any[] } {
  const h = new House({ 'sensor.a': { attributes: { friendly_name: 'A' }, device: 'kiste' }, 'sensor.b': { attributes: { friendly_name: 'B' } }, 'binary_sensor.s': { attributes: { friendly_name: 'S', device_class: 'smoke' } } });
  h.put('sensor.a', D - 9 * DAY, 'gut').put('sensor.a', D - 3 * DAY, 'unavailable').put('sensor.b', D - 9 * DAY, 'gut').put('sensor.b', at(10), 'schlecht').put('binary_sensor.s', D - 9 * DAY, 'off');
  const room = (name: string, ...elements: Any[]): Any => ({ type: 'custom:not-another-room-card', name, elements });
  return { h, cards: [room('Keller', { entity: 'sensor.a' }), room('Garage', { entity: 'sensor.b', color: { state: { schlecht: 'warn' } } }, { entity: 'binary_sensor.s' })] };
}

test('incident card: a new day is not in the diary yet – what was so all day yesterday stays "lasting", nothing jumps', async () => {
  const { h, cards } = twoRooms();
  const LASTING = /Dauerhaft kiste nicht erreichbar · Keller$/;
  let c: Any;
  await withNow(at(9), async () => {
    c = await open(h, at(9), {}, { cards });
    assert.match(say(c), /^Nichts Neues heute noch nichts/);
  });
  await withNow(at(23, 50), async () => {
    await c._house.log.update({ ...hassAt(h, at(23, 50), cards), entities: c.hass.entities, devices: c.hass.devices });
  });
  // the page stays open over midnight, the diary is written a little later
  await withNow(at(24, 1), async () => {
    c.hass = { ...hassAt(h, at(24, 1), cards), entities: c.hass.entities, devices: c.hass.devices };
    c._house.log.at = Date.now();
    c._house.push(c.hass);
    c._refresh();
    assert.equal(c._days[0].until, c._days[0].from);
    // no word about today – B, which began this morning, is news and since yesterday
    assert.match(say(c), /^1 Ding braucht dich Jetzt Tag Woche B: schlecht \(Farbregel\) seit gestern Garage Dauerhaft/);
    assert.match(say(c), LASTING);
    // the first minutes, then more and more of the day: the same all the time. B held from 10:00 on only
    for (const min of [2, 9, 14, 21, 47]) {
      mock.timers.setTime(at(24, min));
      await c._house.log.update({ ...c.hass }, at(24, min));
      c._refresh();
      assert.match(say(c), /^1 Ding braucht dich .* B: schlecht/, `0:${min}`);
      assert.match(say(c), LASTING, `0:${min}`);
    }
    c._leave();
  });
});

test('incident card: opened on another day or with half of yesterday – the diary knows enough', async () => {
  const { h, cards } = twoRooms();
  const { IncidentLog } = await import('../src/cards/incident-log.js');
  // written the day before at 21:00 the last time, the device was off since
  for (const [written, ok] of [[at(-3), true], [at(-14), false]] as Array<[number, boolean]>) {
    freshStorage();
    await withNow(written, async () => {
      // the day before that is not known: only the length of what is known says so
      const log: Any = new IncidentLog(cards as any, 'k');
      await log.update(hassAt(h, written, cards) as any);
      const y = [...log._days.values()].find((d: Any) => d.from === dayStart(written, TZ));
      y.before = undefined;
      log._save();
    });
    await withNow(at(8), async () => {
      const log = new IncidentLog(cards as any, 'k');
      const [today, yesterday] = [0, 1].map((d) => log.day(d, hassAt(h, at(8), cards) as any));
      assert.equal(today.until, today.from);
      assert.deepEqual(yesterday.incidents.map((i: Any) => !!i.lasting), [ok]);
    });
  }
});

test('incident card: the very first time nobody knows what is lasting – no number, a sentence; an alarm does not wait', async () => {
  freshStorage();
  const { h, cards } = twoRooms();
  await withNow(at(12), async () => {
    const c = await open(h, at(12), { name: 'Haus' }, { cards, ready: false });
    // neither "2 things need you" nor a list that will be sorted anew in a moment; no dot at the tab either
    assert.match(say(c), /^Einen Moment … [^…]+ … Jetzt Tag Woche$/);
    assert.deepEqual(rows(c.render()), []);
    c._tap('week');
    assert.ok(!/Jetzt<span class="dot/.test(flat(c.render())));
    c._tap('now');
    // the next sentence if it takes longer, seven in all, then from the start
    const seen = new Set<string>();
    for (let i = 0; i < 9; i++) {
      seen.add(/class="joke">([^<]*)/.exec(flat(c.render()))![1]);
      c.renderRoot = { querySelector: () => ({}) };
      c.updated();
      const t = timers.filter((x) => x.ms === 4000);
      assert.equal(t.length, 1);
      timers = timers.filter((x) => x !== t[0]);
      t[0].f();
    }
    assert.equal(seen.size, 7);
    assert.ok([...seen].every((x) => / …$/.test(x)));
    c.renderRoot = { querySelector: () => null };
    c.updated();
    // smoke: at once, without a joke – and only that
    c._house.push((c.hass = { ...c.hass, states: { ...c.hass.states, 'binary_sensor.s': { ...c.hass.states['binary_sensor.s'], state: 'on' } } }));
    assert.match(say(c), /^1 Ding braucht dich Haus Jetzt Tag Woche Rauch Garage$/);
    // worked out: everything in its place
    while (c._house.log.busy) await new Promise((res) => setTimeout(res, 5));
    assert.match(say(c), /^2 Dinge brauchen dich Haus Jetzt .*Rauch .*B: schlecht .*Dauerhaft kiste nicht erreichbar · Keller$/);
    assert.ok(!timers.some((x) => x.ms === 4000));
    c._leave();
    // the history cannot be loaded: better everything than nothing
    freshStorage();
    const d = await open(h, at(12), {}, { cards, ready: false });
    d.hass.callWS = async () => Promise.reject(new Error('lost'));
    await d._house.log.update(d.hass);
    assert.match(say(d), /^2 Dinge brauchen dich/);
    d._leave();
  });
  // nothing at all to report: no need to wait
  await withNow(at(12), async () => {
    freshStorage();
    const c = await open(h, at(12), {}, { cards: [{ type: 'custom:not-another-room-card', name: 'Bad', elements: [{ entity: 'binary_sensor.s' }] }], ready: false });
    assert.equal(say(c), 'Alles ruhig Jetzt Tag Woche');
    c._leave();
  });
});

test('incident card: with and without a name – the line below is never empty without need', async () => {
  const { h, cards } = twoRooms();
  const line = (c: Any): string => /<div class="h-s">([^<]*)/.exec(flat(c.render()))![1];
  await withNow(at(9), async () => {
    const [a, b] = [await open(h, at(9), { name: 'Haus' }, { cards }), await open(h, at(9), {}, { cards })];
    assert.deepEqual([line(a), line(b)], ['Haus · heute noch nichts', 'heute noch nichts']);
    a._leave();
    b._leave();
  });
  await withNow(at(12), async () => {
    const [a, b] = [await open(h, at(12), { name: 'Haus' }, { cards }), await open(h, at(12), {}, { cards })];
    assert.deepEqual([line(a), line(b)], ['Haus', 'heute 1 Meldung']);
    // as narrow as a room card
    assert.equal(a.getGridOptions().min_columns, 4);
    a._leave();
    b._leave();
  });
});

test('incident badge: a house in the colour of the most severe message, a number only when something needs you', async () => {
  const { h, cards } = twoRooms();
  const look = (b: Any): string => {
    const m = /<button class="badge (\w*) (\w*)" title=(.*?) aria-label=[\s\S]*?<ha-icon class=(\w*) .icon=([\w:-]+)><\/ha-icon>(?:<span>(\d+)<\/span>)?/.exec(flat(b.render()))!;
    return m.slice(1).map((x) => x ?? '').join('|');
  };
  await withNow(at(9), async () => {
    freshStorage();
    // lasting ones only: grey, not green – and grey while nobody knows
    const b = await open(h, at(9), {}, { cards, ready: false }, NotAnotherIncidentBadge);
    assert.equal(look(b), '|only|Einen Moment …|wait|mdi:home-outline|');
    await b._house.log.update(b.hass);
    assert.equal(look(b), '|only|Nichts Neues||mdi:home-outline|');
    const state = (id: string, s: string): void => b._house.push((b.hass = { ...b.hass, states: { ...b.hass.states, [id]: { ...b.hass.states[id], state: s } } }));
    state('sensor.b', 'schlecht');
    assert.equal(look(b), 'warn||1 Ding braucht dich||mdi:home-alert-outline|1');
    state('binary_sensor.s', 'on');
    assert.equal(look(b), 'crit||2 Dinge brauchen dich||mdi:home-alert-outline|2');
    state('binary_sensor.s', 'off');
    state('sensor.b', 'gut');
    state('sensor.a', 'gut');
    assert.equal(look(b), 'ok|only|Alles ruhig||mdi:home-heart|');
    b._leave();
    const named = await open(h, at(9), { name: 'Haus' }, { cards, language: 'en' }, NotAnotherIncidentBadge);
    assert.equal(look(named), '|only|Haus: Nothing new||mdi:home-outline|');
    named._leave();
    // nothing to ask: another symbol, the window says why
    const none = await open(h, at(9), {}, { cards: [], ready: false, dashboard: () => ({ views: [] }) }, NotAnotherIncidentBadge);
    assert.equal(look(none), '|only|Keine Karten gefunden||mdi:home-off-outline|');
    none._leave();
  });
});

test('incident badge: with text – two lines like the badges of Home Assistant, the sentence says how many', async () => {
  const { h, cards } = twoRooms();
  const lines = (b: Any): string[] => {
    const out = flat(b.render());
    assert.match(out, /class="badge \w* text"/);
    return [/<small>([^<]*)/.exec(out)?.[1] ?? '', /<span class="lines">[\s\S]*<span>([^<]*)<\/span><\/span>/.exec(out)![1]];
  };
  await withNow(at(12), async () => {
    freshStorage();
    const b = await open(h, at(12), { text: true }, { cards, ready: false }, NotAnotherIncidentBadge);
    // nobody knows today yet: one line, not an empty one above it
    assert.deepEqual(lines(b), ['', 'Einen Moment …']);
    assert.ok(!flat(b.render()).includes('<small>'));
    await b._house.log.update(b.hass);
    assert.deepEqual(lines(b), ['heute 1 Meldung', '1 Ding braucht dich']);
    // the number is in the sentence, not once more beside it
    assert.ok(!/<span>1<\/span>/.test(flat(b.render())));
    b._leave();
    const named = await open(h, at(12), { text: true, name: 'Haus' }, { cards, language: 'en' }, NotAnotherIncidentBadge);
    assert.deepEqual(lines(named), ['Haus', '1 thing needs you']);
    named._leave();
  });
  await withNow(at(9), async () => {
    const b = await open(h, at(9), { text: true }, { cards }, NotAnotherIncidentBadge);
    assert.deepEqual(lines(b), ['heute noch nichts', 'Nichts Neues']);
    b._leave();
  });
});

test('incident badge: in the picker it is an example – nothing is asked or loaded for it', async () => {
  await withNow(NOW, async () => {
    const h = house();
    const b: Any = new NotAnotherIncidentBadge();
    b.getRootNode = () => ({ host: { localName: 'hui-badge-picker' } });
    b.setConfig({ type: 'custom:not-another-incident-badge' });
    const asked: string[] = [];
    b.hass = { ...hassAt(h, NOW, CARDS as Any[]), callWS: async (m: Any) => (asked.push(m.type), {}) };
    assert.equal(b.shouldUpdate(new Map([['hass', undefined]])), true);
    await new Promise((res) => setTimeout(res, 5));
    assert.deepEqual([asked, b._house, timers.length], [[], undefined, 0]);
    assert.match(flat(b.render()), /class="badge warn " [\s\S]*mdi:home-alert-outline><\/ha-icon><span>2<\/span>/);
    // added to the page it is the real one
    b.getRootNode = () => ({ host: { localName: 'hui-badge' } });
    b.shouldUpdate(new Map([['hass', undefined]]));
    await new Promise((res) => setTimeout(res, 5));
    assert.deepEqual(asked, ['lovelace/config']);
  });
});

test('incident badge: a tap opens the card itself – same house, and back to the same place from a device', async () => {
  G.document = { createElement: () => Object.defineProperty(new NotAnotherIncidentCard(), 'isConnected', { value: true, configurable: true }) };
  await withNow(NOW, async () => {
    const b = await open(house(), NOW, { name: 'Haus', max: 3, view: 'now' }, {}, NotAnotherIncidentBadge);
    b._tap();
    const req = opened.pop();
    const card: Any = req.content;
    assert.ok(req.content instanceof NotAnotherIncidentCard);
    assert.equal(req.title, 'Haus');
    // it does not look for the cards again
    assert.equal(card._house, b._house);
    card._enter();
    assert.match(say(card), /^1 Ding braucht dich Haus Jetzt Tag Woche 3 Geräte instabil kurze Ausfälle in den letzten 24 h$/);
    // in the window no card of its own: a glass theme would draw a second frame (31.12.2026)
    assert.match(flat(card.render()), /^\s*<div class="box win"/);
    assert.ok(!flat(card.render()).includes('<ha-card'));
    assert.equal(b._house._watchers.size, 2);
    // a look at the day, from there to a device: the window is the device's now, the card waits
    card._tap('day', 0);
    assert.equal(rows(card.render()).length, 3);
    card._openIncident(card._days[0].incidents[1], 0);
    const dev = opened.pop();
    assert.deepEqual([dev.title, typeof dev.back], ['trockner', 'function']);
    card.disconnectedCallback();
    assert.equal(b._house._watchers.size, 1);
    dev.back();
    const again = opened.pop();
    assert.equal(again.content, card);
    card._enter();
    assert.deepEqual([card._view, card._day], ['day', 0]);
    // all entries of the day: also with a way back to the card
    card._openAll(0);
    assert.equal(typeof opened.pop().back, 'function');
    // untouched: the start view, although the window around it is open
    card._touched();
    timers.find((t) => t.ms === 2 * MIN)!.f();
    assert.equal(card._view, 'now');
    // new states reach the card in the window
    const next = { ...b.hass, states: { ...b.hass.states, 'switch.licht': { ...b.hass.states['switch.licht'], state: 'unavailable' } } };
    const old = b.hass;
    b.hass = next;
    b.shouldUpdate(new Map([['hass', old]]));
    assert.equal(card.hass, next);
    assert.match(say(card), /^2 Dinge brauchen dich/);
    // the next tap starts anew
    b._tap();
    assert.ok(opened.pop().content !== card);
    card._leave();
    b._leave();
  });
});

test('detail window: the card alone in it, just a button to close; a closed window keeps nothing at work', () => {
  const sheet: Any = new ArcDetailSheet();
  const content = { me: 'card' };
  sheet.hass = house().hass(NOW);
  sheet.req = { title: 'Meldungen', facet: 'messages', controls: [], series: [], entities: [], content };
  const out = flat(sheet.render());
  assert.match(out, /<div class="surface own">/);
  assert.match(out, /aria-label=Schließen/);
  assert.ok(!out.includes('<header>') && !out.includes('class="body"'));
  // closed by the person: the card leaves the page. Replaced by another request in the meantime: that one stays
  Object.defineProperty(sheet, 'isOpen', { value: true, configurable: true });
  sheet._closed(true);
  assert.ok(sheet.req);
  Object.defineProperty(sheet, 'isOpen', { value: false });
  sheet._closed();
  assert.ok(sheet.req);
  sheet._closed(true);
  assert.equal(sheet.req, undefined);
});

// ---------- editor (#251) ----------

/** the editor as Home Assistant uses it, with the cards on their pages */
async function editor(config: Any, o: Any = {}): Promise<Any> {
  const hass = hassAt(house(), NOW, CARDS as Any[], {
    dashboard: () => ({ views: [{ title: 'Räume', cards: CARDS.slice(0, 3) }, { title: 'Technik', cards: [...CARDS.slice(3), ...(o.more ?? [])] }] }),
    ...o,
  });
  hass.panels = { 'wall-panel': { component_name: 'lovelace', url_path: 'wall-panel', title: 'Wandpanel' }, phone: { component_name: 'lovelace', title: 'Handy' }, lovelace: { component_name: 'lovelace', title: 'overview' }, map: { component_name: 'map', title: 'Karte' } };
  hass.localize = (k: string) => (k === 'panel.overview' ? 'Übersicht' : '');
  G.document = { ...G.document, documentElement: { lang: 'de' } };
  const ed: Any = new NotAnotherIncidentEditor();
  ed.kind = o.kind ?? 'card';
  ed.sent = [];
  ed.dispatchEvent = (e: Any) => ed.sent.push(e.detail?.config);
  ed.hass = hass;
  ed.setConfig({ type: 'custom:not-another-incident-card', ...config });
  await ed._find();
  return ed;
}
/** page headings, and the cards below them with their ticks */
const ticks = (ed: Any): string[] =>
  [...flat(ed.render()).matchAll(/<div class="pg">([^<]*)|<label class="?(\w*)"?[^>]*>([\s\S]*?)<\/label>/g)].map((m) => m[1] ?? `${m[2] ? (/ha-icon/.test(m[3]) ? '! ' : '- ') : '+ '}${m[3].replace(/<[^>]*>/g, '').trim()}`);

test('#251 editor: the cards by page with a tick each – off is a name in the YAML, on again and it is gone', async () => {
  await withNow(NOW, async () => {
    const ed = await editor({ name: 'Haus' });
    assert.deepEqual(ticks(ed), ['Räume', '+ Büro', '+ Küche', '+ Keller', 'Technik', '+ Flur', '+ kuehlschrank']);
    assert.match(say(ed), /Karten 5 von 5 werden gefragt\. Neue Karten sind automatisch dabei\./);
    const kitchen = ed._found[1];
    ed._tick(kitchen, false);
    assert.deepEqual(ed.sent.pop(), { type: 'custom:not-another-incident-card', name: 'Haus', exclude: ['Küche'] });
    assert.deepEqual(ticks(ed).slice(0, 4), ['Räume', '+ Büro', '- Küche', '+ Keller']);
    assert.match(say(ed), /4 von 5 werden gefragt/);
    ed._tick(kitchen, true);
    assert.deepEqual(ed.sent.pop(), { type: 'custom:not-another-incident-card', name: 'Haus' });
    // a list of its own, a room that got another name
    const own = await editor({ include: ['Flur', 'Bad'] });
    assert.deepEqual(ticks(own).filter((x) => x[0] === '+'), ['+ Flur']);
    assert.match(say(own), /1 von 5 werden gefragt\. Neue Karten musst du selbst anhaken \(include\)\. .*„Bad“ gibt es nicht mehr Entfernen/);
    assert.ok(!/Konfiguration prüfen/.test(say(own)), 'said once, in the list');
  });
});

test('#251 editor: a card with a mistake is shown but cannot be chosen; a page without a title, several dashboards', async () => {
  await withNow(NOW, async () => {
    const ed = await editor({}, { more: [{ type: 'custom:not-another-device-card', name: 'Kaputt' }] });
    assert.deepEqual(ticks(ed).slice(-2), ['+ kuehlschrank', '! Kaputt']);
    assert.match(say(ed), /5 von 5 werden gefragt/);
    assert.ok(!/Konfiguration prüfen/.test(say(ed)));
    const dashboard = (p: any): Any => {
      if (p === 'weg') throw new Error('config_not_found');
      return { views: [{ cards: p === null ? [CARDS[1]] : [CARDS[2]] }] };
    };
    const two = await editor({ dashboard: ['lovelace', 'phone', 'weg'] }, { dashboard });
    assert.deepEqual(ticks(two), ['Übersicht · Seite 1', '+ Küche', 'Handy · Seite 1', '+ Keller']);
    assert.match(say(two), /dashboard: Dashboard „weg“ gibt es nicht/);
    // none at all: a note, and no name is called wrong for that
    const none = await editor({ exclude: ['Küche'] }, { dashboard: () => ({ views: [] }) });
    assert.match(say(none), /Auf dem Dashboard ist keine/);
    assert.ok(!/gibt es nicht mehr/.test(say(none)));
  });
});

test('#251 editor: the form – defaults stay out of the YAML, unknown keys and an address stay as written', async () => {
  await withNow(NOW, async () => {
    const T = 'custom:not-another-incident-card';
    const ed = await editor({ dashboard: '/wall-panel/kitchen', extra: 1, max: 8 });
    const set = (value: Any): Any => {
      ed._changed({ stopPropagation() {}, detail: { value: { view: 'now', max: 8, text: false, dashboard: ed._model.dashboards, ...value } } });
      return ed.sent.pop();
    };
    assert.deepEqual(set({ name: 'Haus' }), { type: T, dashboard: '/wall-panel/kitchen', extra: 1, max: 8, name: 'Haus' });
    assert.deepEqual(set({ name: '', max: 5, view: 'week' }), { type: T, dashboard: '/wall-panel/kitchen', extra: 1, view: 'week' });
    assert.deepEqual(set({ dashboard: ['wall-panel', 'phone'], max: 5 }).dashboard, ['wall-panel', 'phone']);
    assert.deepEqual(set({ dashboard: ['phone'], max: 5 }).dashboard, 'phone');
    // another dashboard: its cards are looked for
    const asked = ed._found;
    await ed._find();
    assert.notEqual(ed._found, asked);
    assert.deepEqual(set({ dashboard: [], max: 5 }), { type: T, extra: 1 });
    const fields = (e: Any): string[] => e._schema().map((f: Any) => f.name);
    assert.deepEqual(fields(ed), ['name', 'view', 'max', 'dashboard']);
    const badge = await editor({}, { kind: 'badge' });
    assert.deepEqual(fields(badge), ['name', 'text', 'view', 'max', 'dashboard']);
    // the room card's words ("empty = name of the area") would be wrong here
    assert.match(ed._help({ name: 'name' }), /Kann leer bleiben/);
    assert.match(badge._help({ name: 'max' }), /Fenster/);
    assert.deepEqual(badge._dashboards(), [{ value: 'wall-panel', label: 'Wandpanel' }, { value: 'phone', label: 'Handy' }, { value: 'lovelace', label: 'Übersicht' }]);
    for (const lang of ['de', 'en']) {
      G.document.documentElement.lang = lang;
      for (const e of [ed, badge]) {
        for (const f of e._schema()) for (const words of [e._label(f), e._help(f)]) assert.ok(words && !/^editor\./.test(words), `${lang} ${f.name}: ${words}`);
      }
    }
  });
});

test('#251 preview: what is so now, but no history is worked out – neither at once nor later; done editing, it is', async () => {
  await withNow(NOW, async () => {
    for (const Element of [NotAnotherIncidentCard, NotAnotherIncidentBadge] as any[]) {
      freshStorage();
      const h = house();
      const c: Any = new Element();
      Object.defineProperty(c, 'isConnected', { value: true, configurable: true });
      c.getRootNode = () => ({});
      c.setConfig({ type: 'x', test: 1 });
      c.hass = hassAt(h, NOW, STEADY.map((x, i) => (i ? x : { ...x, test: unique++ })) as Any[]);
      c.preview = true;
      await c._open();
      for (const t of timers) t.f();
      c.hass = { ...c.hass };
      c.shouldUpdate(new Map([['hass', undefined]]));
      await new Promise((res) => setTimeout(res, 5));
      assert.deepEqual([c._house.log.at, c._house.log.busy, Object.keys(store)], [0, false, []]);
      assert.ok(!/Einen Moment|wird geladen/.test(say(c)), say(c));
      if (Element === NotAnotherIncidentCard) {
        assert.match(say(c), /^Alles ruhig Vorschau ohne Verlauf Jetzt Tag Woche/);
        c._tap('day', 0);
        assert.match(say(c), /^Vorschau 16\. Dezember Heute Jetzt Tag Woche Den Verlauf rechnet/);
        c._tap('week');
        assert.match(say(c), /^Vorschau 10\.–16\. Dezember Jetzt/);
        assert.ok(!/class="?(wait|joke)/.test(flat(c.render())), 'nothing pulses');
        c._tap('now');
      }
      assert.equal(c._house.log.at, 0);
      // editing is over
      c.preview = false;
      timers = [];
      c.shouldUpdate(new Map([['preview', true]]));
      for (const t of timers) t.f();
      while (c._house.log.busy) await new Promise((res) => setTimeout(res, 5));
      assert.equal(c._house.log.at, NOW);
      c._leave();
    }
  });
});

test('#251 preview: beside a card that works, the diary goes on', async () => {
  await withNow(NOW, async () => {
    freshStorage();
    const c = await open(house(), NOW, {}, { ready: false });
    const p: Any = new NotAnotherIncidentCard();
    Object.defineProperty(p, 'isConnected', { value: true, configurable: true });
    p.preview = true;
    p.setConfig({ type: 'x' });
    p.hass = c.hass;
    p.inWindow(() => undefined, c._house, []);
    p._enter();
    c._house.write();
    assert.ok(c._house.log.busy);
    while (c._house.log.busy) await new Promise((res) => setTimeout(res, 5));
    // the one that works is gone: the preview alone keeps nothing going
    c._leave();
    c._house.log.at = 0;
    c._house.write();
    assert.ok(!c._house.log.busy);
    p._leave();
  });
});

test('#251 export: every entry of the week with its times – and nothing that names the house', async () => {
  await withNow(NOW, async () => {
    freshStorage();
    const h = house();
    const cards = CARDS.map((c, i) => (i ? c : { ...c, test: unique++ })) as Any[];
    const c = await open(h, NOW, { exclude: ['Geheimkammer'] }, { cards: [...cards.slice(0, 1).map((x) => ({ ...x })), ...cards.slice(1)] });
    const ed: Any = new NotAnotherIncidentEditor();
    ed.setConfig({ type: 'x', name: 'Villa Geheim', exclude: ['Geheimkammer'] });
    ed.hass = c.hass;
    const data = await ed._exportData();
    const said = JSON.stringify(data, null, 1);
    // the same house, its diary is not asked again
    assert.equal(data.diary.written, new Date(NOW).toISOString().replace('.000', ''));
    assert.deepEqual(data.days.map((d: Any) => d.incidents.length), c._days.map((d: Any) => d.incidents.length));
    assert.ok(data.days[0].incidents.length >= 5);
    assert.deepEqual(data.config, { view: 'now', max: 5, text: false, dashboards: 0, include: 0, exclude: 1 });
    assert.deepEqual(data.issues, ['exclude: incident.unknown_card']);
    const smoke = data.days[0].incidents.find((x: Any) => x.code === 'safety.smoke');
    assert.match(smoke.times[0], /^2026-12-16T\d\d:\d\d:\d\dZ \+\d+ s$/);
    assert.match(smoke.entity, /^binary_sensor\.e\d+$/);
    // no name of a card, device or entity, none of the user's own words
    const names = [...cards.map((x) => x.name), ...Object.keys(h.things).map((id) => id.split('.')[1]), ...Object.values(h.things).flatMap((x: Any) => [x.device, x.attributes?.friendly_name]), 'Geheim', 'Berlin', 'wall-panel'].filter((x) => x && x.length > 2 && x !== 'gateway'); // (a key of the export)
    for (const n of names) assert.ok(!said.toLowerCase().includes(String(n).toLowerCase()), `„${n}“ is in the export`);
    assert.ok(said.length < 60_000);
    c._leave();
  });
});

test('#251 preview: something is going on – it is listed, the card does not pretend to be at work', async () => {
  const { h, cards } = twoRooms();
  await withNow(at(12), async () => {
    freshStorage();
    const c: Any = new NotAnotherIncidentCard();
    Object.defineProperty(c, 'isConnected', { value: true, configurable: true });
    c.setConfig({ type: 'x', name: 'Haus' });
    c.hass = hassAt(h, at(12), cards.map((x, i) => (i ? x : { ...x, test: unique++ })));
    c.preview = true;
    await c._open();
    // the crate has been gone for days: without the diary nobody can tell
    assert.match(say(c), /^2 Dinge brauchen dich Haus · Vorschau ohne Verlauf Jetzt Tag Woche/);
    assert.equal(rows(c.render()).length, 2);
    c._leave();
  });
});

test('#251 preview: editing begins while the diary is being written – it waits, and goes on afterwards', async () => {
  // it rests whenever the page was kept busy long enough: here that is always so, on a fast machine as well
  const clock = performance.now;
  let t = 0;
  performance.now = () => (t += 20);
  try {
    await withNow(NOW, async () => {
      freshStorage();
      const c = await open(house(), NOW, {}, { ready: false });
      c._house.log.at = 0;
      c._house.write();
      assert.ok(c._house.log.busy);
      c.preview = true;
      c.shouldUpdate(new Map([['preview', false]]));
      const steps = (): number => t;
      await new Promise((res) => setTimeout(res, 100));
      const stopped = steps();
      await new Promise((res) => setTimeout(res, 100));
      assert.deepEqual([c._house.log.busy, steps()], [true, stopped], 'it waits');
      c.preview = false;
      c.shouldUpdate(new Map([['preview', true]]));
      c._watcher.open = true;
      for (let k = 0; c._house.log.busy && k < 20_000; k++) await new Promise((res) => setTimeout(res, 1));
      assert.deepEqual([c._house.log.busy, c._house.log.at], [false, NOW]);
      c._leave();
    });
  } finally {
    performance.now = clock;
  }
});

test('#251 editor: looks for the cards once per choice of dashboards – not with every new state', async () => {
  await withNow(NOW, async () => {
    const asked: Any[] = [];
    const ed = await editor({}, { dashboard: (p: any) => (asked.push(p), { views: [{ cards: CARDS }] }) });
    for (let i = 0; i < 3; i++) {
      ed.hass = { ...ed.hass };
      ed.willUpdate(new Map());
    }
    ed._tick(ed._found[0], false);
    ed.willUpdate(new Map());
    await new Promise((res) => setTimeout(res, 5));
    assert.deepEqual(asked, ['wall-panel']);
  });
});

test('#251 export: words in a message stay at home, the same thing has the same number everywhere', () => {
  const reason = (device: string, entity: string): Any => ({ code: 'device.unavailable', severity: 'crit', device, entity, values: { minutes: 12, gateway: 'Geheim', name: 'Villa' } });
  const gone: Any = { key: 'k', card: 2, reason: reason('d1', 'switch.geheim'), severity: 'crit', times: [{ from: NOW, to: NOW + 90_000 }], active: 90_000, gateway: 'd9', devices: [{ card: 2, reason: reason('d1', 'switch.geheim') }, { card: 0, reason: reason('d2', 'light.villa') }] };
  const x: Any = incidentExport({
    hass: { language: 'de' } as Any,
    model: { name: 'Villa', view: 'day', max: 3, text: true, dashboards: ['geheim'], include: ['Villa'], exclude: [], issues: [] },
    cards: [{ type: 'custom:not-another-room-card', entities: 4 }],
    now: [gone],
    days: [{ from: NOW, to: NOW + HOUR, until: NOW, incidents: [gone], gaps: [{ from: NOW, to: NOW + MIN }], empty: false }] as Any,
    diary: { at: 0, failed: true, unrecorded: ['sensor.geheim'] },
    issues: [],
    version: '1',
    build: 'b',
    time: NOW,
  } as any);
  assert.ok(!/geheim|villa/i.test(JSON.stringify(x)), JSON.stringify(x));
  const one = { card: 3, code: 'device.unavailable', entity: 'switch.e1', device: 'dev1', values: { minutes: 12 } };
  assert.deepEqual(x.now[0], { ...one, severity: 'crit', gateway: 'dev2', devices: [one, { ...one, card: 1, entity: 'light.e2', device: 'dev3' }], active: 90, times: ['2026-12-16T19:41:00Z +90 s'] });
  assert.deepEqual(x.days[0].incidents, x.now);
  assert.deepEqual([x.diary, x.days[0].until, x.cards], [{ written: null, failed: true, without_history: 1 }, null, ['room-card (4)']]);
});

// ---------- "unstable" right now (1 January 2027: the weather station was yellow, the incident card said "no news") ----------

/** rooms with one device each; `out`: when it was gone (hours of the day; negative: the day before) */
function shaky(out: Record<string, number[]>): { h: House; cards: Any[] } {
  const names = Object.keys(out);
  const h = new House(Object.fromEntries(names.map((n) => [`device_tracker.${n}`, { attributes: { friendly_name: n, source_type: 'router' }, device: n, platform: 'unifi' }])));
  for (const n of names) {
    h.put(`device_tracker.${n}`, D - 9 * DAY, 'home');
    for (const t of out[n]) h.during(`device_tracker.${n}`, at(0) + t * HOUR, at(0) + t * HOUR + 12 * MIN, 'not_home');
  }
  return { h, cards: names.map((n) => ({ type: 'custom:not-another-room-card', name: `Raum ${n}`, elements: [{ entity: `device_tracker.${n}`, name: n.toUpperCase() }] })) };
}

test('now: a device that dropped out several times is listed as unstable – with its words, without "since", and a tap on its messages', async () => {
  const { h, cards } = shaky({ station: [3, 5, 6], lampe: [4] });
  await withNow(at(8), async () => {
    freshStorage();
    const c = await open(h, at(8), {}, { cards });
    assert.match(say(c), /^1 Ding braucht dich heute 4 Meldungen|^1 Ding braucht dich heute 2 Meldungen/);
    assert.deepEqual(rows(c.render()), ['warn STATION instabil · 3 kurze Ausfälle in 24 h Raum station']);
    c._openIncident(c._now[0], undefined);
    const req = opened.pop();
    assert.deepEqual([req.title, req.facet], ['STATION', 'messages']);
    // the room card says the same about it
    assert.deepEqual(c._house.cards[0]._health().map((d: Any) => [d.level, d.reasons.map((r: Any) => r.code).join()]), [['warn', 'device.flaky']]);
    // in the day there are the outages themselves, nothing twice
    c._tap('day', 0);
    assert.ok(!/instabil/.test(say(c)));
    c._leave();
    const b = await open(h, at(8), {}, { cards }, NotAnotherIncidentBadge);
    assert.match(flat(b.render()), /class="badge warn /);
    b._leave();
    const en = await open(h, at(8), {}, { cards, language: 'en' });
    assert.deepEqual(rows(en.render()), ['warn STATION unstable · 3 short outages in 24 h Raum station']);
    en._leave();
  });
  // a day after the last one it is gone by itself
  await withNow(at(33), async () => {
    const c = await open(h, at(33), {}, { cards });
    assert.ok(!/instabil/.test(say(c)));
    c._leave();
  });
});

test('now: three and more unstable devices are one entry; unstable the day before as well = lasting, it does not count', async () => {
  const bad = [3, 5, 6];
  await withNow(at(8), async () => {
    freshStorage();
    const two = shaky({ a1: bad, b2: bad });
    const c = await open(two.h, at(8), {}, { cards: two.cards });
    assert.match(say(c), /^2 Dinge brauchen dich/);
    c._leave();
    const three = shaky({ a1: bad, b2: bad, c3: bad, d4: [2] });
    const t = await open(three.h, at(8), {}, { cards: three.cards });
    assert.deepEqual(rows(t.render()), ['warn 3 Geräte instabil kurze Ausfälle in den letzten 24 h']);
    t._openIncident(t._now[0], undefined);
    assert.deepEqual(rows(opened.pop().list()).map((x) => x.replace(/ instabil.*24 h/, '')), ['warn A1 Raum a1', 'warn B2 Raum b2', 'warn C3 Raum c3']);
    t._leave();
    // bad reception for days: below "lasting", the house stays calm – another one is still news
    const days = shaky({ weit: [-20, -19, -18, ...bad], neu: bad });
    const d = await open(days.h, at(8), {}, { cards: days.cards });
    assert.match(say(d), /^1 Ding braucht dich .* NEU instabil .* Dauerhaft WEIT instabil · 3 kurze Ausfälle in 24 h · Raum weit$/);
    d._leave();
    const only = shaky({ weit: [-20, -19, -18, ...bad] });
    const o = await open(only.h, at(8), {}, { cards: only.cards });
    assert.match(say(o), /^Nichts Neues /);
    o._leave();
  });
});

test('now: right after opening it says "one moment" until the connections are known – no "no news" that turns into something; an alarm does not wait', async () => {
  const { h, cards } = shaky({ station: [3, 5, 6], zwei: [3, 5, 6] });
  // the same device on two cards: both hear when it is there
  cards.push({ ...cards[0], name: 'Nochmal' });
  await withNow(at(8), async () => {
    freshStorage();
    const c = await open(h, at(8), {}, { cards, settled: false });
    c._house._settled = [];
    LINKS.clear();
    const seen: string[] = [];
    const hass = { ...c.hass };
    const ask = hass.callWS;
    let go: Any[] = [];
    let fail = false;
    hass.callWS = async (m: Any) => (m.type === 'history/history_during_period' ? (await new Promise<void>((r) => go.push(r)), fail ? Promise.reject(new Error('x')) : ask(m)) : ask(m));
    c._house._hass = hass;
    const answer = async (): Promise<void> => {
      const now = go;
      go = [];
      for (const r of now as any[]) r();
      await new Promise((r) => setTimeout(r, 3));
    };
    const look = (): void => void seen.push(say(c).replace(/(Ding\w*) .*/, '$1').replace(/ …[\s\S]*/, ' …'));
    const anew = (): void => {
      c._house._settled = [];
      LINKS.clear();
      c._house.cards.forEach((_: Any, i: number) => c._house._ask(i));
      c._refresh();
    };
    anew();
    assert.ok(c._house.settling);
    look();
    await answer(); // the last day
    assert.ok(c._house.settling, 'the day before is asked for the unstable ones');
    look();
    await answer(); // the day before
    assert.ok(!c._house.settling);
    look();
    assert.deepEqual(seen, ['Einen Moment …', 'Einen Moment …', '2 Dinge']);
    // a request that fails is an answer, too
    fail = true;
    anew();
    await answer();
    assert.ok(!c._house.settling);
    assert.ok(!/Einen Moment/.test(say(c)));
    // one that never comes: after ten seconds it goes on without
    fail = false;
    anew();
    assert.match(say(c), /^Einen Moment/);
    c.preview = true;
    assert.ok(!/Einen Moment/.test(say(c)), 'the preview does not wait');
    c.preview = false;
    c._house._patient = false;
    assert.ok(!/Einen Moment/.test(say(c)));
    c._leave();
  });
  const two = twoRooms();
  await withNow(at(12), async () => {
    const c = await open(two.h, at(12), {}, { cards: two.cards });
    const s = { ...c.hass.states, 'binary_sensor.s': { ...c.hass.states['binary_sensor.s'], state: 'on', attributes: { device_class: 'smoke', friendly_name: 'S' } } };
    c._house.push({ ...c.hass, states: s });
    c._house._settled[0] = false;
    c._refresh();
    assert.ok(c._house.settling);
    assert.match(say(c), /^1 Ding braucht dich .*Rauch/);
    c._leave();
  });
});

test('now: whatever a device is yellow or red for on a room card stands in the incident card as well – listed or as lasting', async () => {
  let n = 0;
  for (const t of [at(2), at(6, 30), at(9), at(14, 20), at(17, 10), NOW]) {
    await withNow(t, async () => {
      const c = await open(house(), t, { max: 20 });
      const listed = new Set(c._now.flatMap((i: Any) => [i.reason.device, ...(i.devices ?? []).map((d: Any) => d.reason.device), i.gateway]));
      for (const card of c._house.cards) {
        for (const d of card._health()) {
          if (d.level === 'ok' || !d.device) continue;
          n++;
          assert.ok(listed.has(d.device.id), `${new Date(t).toISOString()}: ${d.device.id} ${d.level} ${d.reasons.map((r: Any) => r.code)}`);
        }
      }
      c._leave();
    });
  }
  assert.ok(n >= 12, String(n));
});

test('now: the connections are fine – the card hears that as well and stops saying "one moment"', async () => {
  const { h, cards } = shaky({ gut: [], auch: [] });
  await withNow(at(8), async () => {
    freshStorage();
    const c = await open(h, at(8), {}, { cards, settled: false });
    LINKS.clear();
    c._house._settled = [];
    let told = 0;
    c._house.watch({ open: false, changed: () => told++ });
    c._house.cards.forEach((_: Any, i: number) => c._house._ask(i));
    c._refresh();
    assert.match(say(c), /^Einen Moment/);
    await settle(c._house);
    assert.ok(told >= 2, 'nothing new to say, but known');
    assert.match(say(c), /^Alles ruhig/);
    c._leave();
  });
});

test('now: unstable comes last among the yellow ones; found out later, it is not listed before it is clear whether that is news', async () => {
  const { h, cards } = shaky({ alt: [-20, -19, -18, 3, 5, 6], neu: [3, 5, 6] });
  h.things['sensor.b'] = { attributes: { friendly_name: 'B' } };
  h.series['sensor.b'] = [];
  h.put('sensor.b', D - 9 * DAY, 'gut').put('sensor.b', at(1), 'schlecht');
  cards.push({ type: 'custom:not-another-room-card', name: 'Garage', elements: [{ entity: 'sensor.b', color: { state: { schlecht: 'warn' } } }] });
  await withNow(at(8), async () => {
    freshStorage();
    const c = await open(h, at(8), {}, { cards });
    assert.deepEqual(rows(c.render()).map((x) => x.slice(0, 11)), ['warn B: sch', 'warn NEU in']);
    // the dashboard stays open, an hour later: nobody knows yet about the day before
    for (const k of [...LINKS.keys()]) if (/l1$/.test(k)) LINKS.delete(k);
    c._house.cards.forEach((_: Any, i: number) => c._house._ask(i));
    c._refresh();
    assert.deepEqual(rows(c.render()).map((x) => x.slice(0, 11)), ['warn B: sch']);
    assert.ok(!/instabil/.test(say(c)));
    for (let i = 0; !/WEIT|ALT instabil/.test(say(c)) && i < 50; i++) {
      await new Promise((res) => setTimeout(res, 1));
      c._refresh();
    }
    assert.match(say(c), /^2 Dinge .* NEU instabil .* Dauerhaft ALT instabil/);
    c._leave();
  });
});
