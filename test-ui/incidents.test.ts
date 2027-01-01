// #234, step 2: an invented house with known events. The replay must find exactly these – with the right beginning
// and end – and must agree with asking the cards bluntly every 30 seconds.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { IncidentSource, createCards } from '../src/cards/incident-source.js';
import { incidentsOf } from '../src/core/incidents.js';
import { dayStart } from '../src/core/day.js';
import { continued, reasonKey } from '../src/core/replay.js';
import { hassOf as fixtureHass } from './harness.js';
import { CARDS, D, DAY, House, TZ, at, house } from './house.js';
import { type Any, HOUR, MIN } from './helpers.js';

const clockText = (t: number): string => new Date(t).toLocaleTimeString('de-DE', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit' });
const short = (i: Any): string => `${i.reason.code}${i.devices ? ` ×${i.devices.length}` : ''} ${i.severity} ${i.times.map((x: Any) => `${clockText(x.from)}–${clockText(x.to)}`).join(' ')}`;

async function withNow<T>(t: number, fn: () => Promise<T>): Promise<T> {
  mock.timers.enable({ apis: ['Date'], now: t });
  try {
    return await fn();
  } finally {
    mock.timers.reset();
  }
}

type Source = IncidentSource & { day(from: number, to: number): Promise<Any> };
/** the source, with the list of a period as the diary makes it */
async function src(h: House, cards: Any[] = CARDS, hass: Any = h.hass(Date.now())): Promise<Source> {
  const s = (await IncidentSource.create(hass as any, cards as any)) as Source;
  s.day = async (from, to) => {
    const { spans, restarts } = await s.stretch(from, to);
    const held = to - from > 22 * HOUR ? undefined : s.heldBefore(spans, from);
    const { entities } = hass;
    return { spans, restarts, incidents: incidentsOf(spans, { restarts, platformOf: (id) => entities[id]?.platform, platformOfDevice: (d) => (Object.values(entities) as Any[]).find((e) => e.device_id === d)?.platform, period: { from, to }, before: (k) => !held || held.includes(k) }) };
  };
  return s;
}
const NOW2 = D + 2 * DAY - HOUR;

const WEDNESDAY = [
  'safety.smoke crit 19:01:10–19:02:20',
  'device.unavailable crit 17:00:00–17:20:00',
  'device.unavailable ×4 crit 16:00:00–16:06:00',
  'device.unavailable ×5 crit 14:05:20–14:40:10',
  'device.unavailable crit 09:05:00–09:15:00 11:18:00–11:36:00 12:45:00–12:55:00',
  'climate.mould_high crit 08:00:00–09:30:00',
  'device.unavailable crit 03:00:00–03:15:00',
  'regulation.window_long warn 07:08:35–07:35:00 23:38:35–23:59:59',
  'rule.color warn 20:00:00–20:30:00',
];

test('incidents: exactly what happened in the invented house, the most severe first', async () => {
  await withNow(NOW2, async () => {
    const h = house();
    const s = await src(h);
    const day = await s.day(D, dayStart(D, TZ, 1) - 1);
    assert.deepEqual(day.incidents.map(short), WEDNESDAY);
    assert.deepEqual(day.restarts.map((r) => [clockText(r.from), clockText(r.to)]), [['02:59:10', '03:00:00']]);
    // the logbook is asked only around moments at which several devices disappeared, for a quarter of an hour each
    const log = h.asked.filter((m) => m.type === 'logbook/get_events');
    assert.equal(log.length, 4);
    assert.ok(log.every((m) => Date.parse(m.end_time) - Date.parse(m.start_time) < 20 * MIN));
    assert.deepEqual(s.data.unrecorded, []);
    // the pauses do not count: 10 + 12 + 2 + 10 minutes
    assert.equal(day.incidents[4].active, 34 * MIN);
    assert.equal(s.cards[day.incidents[4].card].title, 'Küche');
  });
});

test('incidents: today first, then day by day backwards – the same as loaded in one go, nothing requested twice', async () => {
  await withNow(NOW2, async () => {
    const h = house();
    const s = await src(h);
    const days: string[][] = [];
    for (let d = 1; d >= -2; d--) {
      const from = dayStart(D, TZ, d);
      days.push((await s.day(from, Math.min(Date.now(), dayStart(D, TZ, d + 1) - 1))).incidents.map(short));
    }
    // the window left open over midnight: its share on each day, the time before counts for the limit
    assert.deepEqual(days[0], ['regulation.window_long warn 00:00:00–00:30:00']);
    assert.deepEqual(days[1], WEDNESDAY);
    assert.deepEqual(days.slice(2), [[], []]);
    const plain = h.asked.filter((m) => m.type === 'history/history_during_period' && m.no_attributes && m.entity_ids.length > 10);
    for (let i = 1; i < plain.length; i++) assert.equal(plain[i].end_time, plain[i - 1].start_time);
    assert.equal(h.asked.filter((m) => m.type === 'recorder/statistics_during_period').length, 4);
  });
});

test('incidents: the same as asking every card bluntly every 30 seconds', async () => {
  await withNow(NOW2, async () => {
    const s = await src(house());
    const to = dayStart(D, TZ, 1) - 1;
    const { replayCard } = await import('../src/core/replay.js');
    let clever = 0;
    let blunt = 0;
    for (let i = 0; i < s.cards.length; i++) {
      const count = { asked: 0 };
      const run = replayCard((t, drift) => s.ask(i, t, drift), s.data.changes(s.cards[i].watchedIds, D, to), i, D, to, count);
      let step = run.next();
      while (!step.done) step = run.next();
      clever += count.asked;
      for (let t = D; t < to; t += 30_000) {
        blunt++;
        const said = new Set(s.ask(i, t).map((r) => reasonKey(r, i)));
        const noted = new Set(step.value.filter((x: Any) => x.from <= t && x.to > t).map((x: Any) => x.key));
        // a turn by time is found to within 30 seconds
        const near = (k: string): boolean => step.value!.some((x: Any) => x.key === k && (Math.abs(x.from - t) <= 31_000 || Math.abs(x.to - t) <= 31_000));
        for (const k of new Set([...said, ...noted])) if (said.has(k) !== noted.has(k)) assert.ok(near(k), `${s.cards[i].title} ${clockText(t)} ${k}: said ${said.has(k)}, noted ${noted.has(k)}`);
      }
    }
    assert.ok(clever < blunt / 5, `${clever} instead of ${blunt}`);
  });
});

test('incidents: a device off the network with a colour rule on its connection is one entry', async () => {
  await withNow(NOW2, async () => {
    const h = new House({
      'device_tracker.station': { attributes: { source_type: 'router', friendly_name: 'Wetterstation' }, device: 'station', platform: 'network' },
      'sensor.wert': { attributes: { friendly_name: 'Wert' }, device: 'station', platform: 'network' },
    });
    h.put('device_tracker.station', D - 9 * DAY, 'home').put('sensor.wert', D - 9 * DAY, 'an');
    h.during('device_tracker.station', at(1, 14), at(2, 6), 'not_home');
    h.during('sensor.wert', at(5), at(6), 'aus');
    const color = (state: string): Any => ({ state: { [state]: 'crit' } });
    const s = await src(h, [{ type: 'custom:not-another-room-card', name: 'Küche', elements: [{ entity: 'device_tracker.station', color: color('not_home') }, { entity: 'sensor.wert', color: color('aus') }] }]);
    // the rule on a value of the same device stays: that is another fact
    assert.deepEqual((await s.day(D, dayStart(D, TZ, 1) - 1)).incidents.map(short), ['rule.color crit 05:00:00–06:00:00', 'device.disconnected crit 01:14:00–02:06:00']);
    assert.deepEqual(s.ask(0, at(1, 30)).map((r) => r.code), ['device.disconnected']);
  });
});

test('incidents: without a logbook the short outages stay in the list', async () => {
  await withNow(NOW2, async () => {
    const h = house();
    h.restarts = [];
    const list = (await (await src(h)).day(D, dayStart(D, TZ, 1) - 1)).incidents.map(short);
    assert.ok(list.some((x) => x.startsWith('device.unavailable ×9 crit 03:00:00–03:15:00')), list.join('\n'));
  });
});

test('incidents: without history nothing is claimed, and it says so', async () => {
  await withNow(NOW2, async () => {
    const h = house();
    const hass = h.hass(Date.now());
    hass.callWS = async () => ({});
    const s = await src(h, CARDS, hass);
    const day = await s.day(D, dayStart(D, TZ, 1) - 1);
    assert.deepEqual(day.incidents, []);
    // named are those that changed since: the others may simply have been quiet for longer than the history reaches
    assert.deepEqual(s.data.unrecorded.sort(), s.data.ids.filter((id) => Date.parse(hass.states[id].last_changed) > s.data.since).sort());
    assert.ok(s.data.unrecorded.length > 3 && s.data.knownFrom() === Infinity);
  });
});

test('incidents: a lasting state – every full day, today only if it was so the day before, never on its first day', async () => {
  const lasting = async (from: number, now: number, d: number): Promise<Array<[string, boolean]>> =>
    withNow(now, async () => {
      const h = new House({ 'sensor.wert': { attributes: { friendly_name: 'Wert' } } });
      h.put('sensor.wert', D - 9 * DAY, 'gut').put('sensor.wert', from, 'schlecht');
      const s = await src(h, [{ type: 'custom:not-another-room-card', name: 'Keller', elements: [{ entity: 'sensor.wert', color: { state: { schlecht: 'warn' } } }] }]);
      const start = dayStart(D, TZ, d);
      return (await s.day(start, Math.min(now, dayStart(D, TZ, d + 1) - 1))).incidents.map((i) => [short(i), !!i.lasting]);
    });
  // bad since ten minutes before midnight: at 5:00 no lasting state yet, on the full day after it is
  const night = D - 10 * MIN;
  assert.deepEqual(await lasting(night, at(5), 0), [['rule.color warn 00:00:00–05:00:00', false]]);
  assert.deepEqual(await lasting(night, D + 30 * HOUR, 0), [['rule.color warn 00:00:00–23:59:59', true]]);
  assert.deepEqual(await lasting(night, D + 30 * HOUR, -1), [['rule.color warn 23:50:00–23:59:59', false]]);
  // for days already: also today
  assert.deepEqual(await lasting(D - 3 * DAY, at(5), 0), [['rule.color warn 00:00:00–05:00:00', true]]);
});

test('incidents: a card with a broken configuration is left out, the others still answer', async () => {
  await withNow(NOW2, async () => {
    const made = await createCards(house().hass(Date.now()) as any, [{ type: 'custom:not-another-device-card' }, ...CARDS] as any);
    assert.deepEqual(made.map((c) => c?.title), [undefined, 'Büro', 'Küche', 'Keller', 'Flur', 'kuehlschrank']);
  });
});

test('incidents: the last replayed moment says what the card says now – every fixture card', async () => {
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'test-ui', 'fixtures');
  let cards = 0;
  let said = 0;
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json') && !f.endsWith('.expected.json'))) {
    const f = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    const now = Date.parse(f.meta.now);
    await withNow(now, async () => {
      const hass: Any = fixtureHass(f);
      // the recorder knows each state since its last change
      hass.callWS = async (m: Any) =>
        m.type === 'history/history_during_period'
          ? Object.fromEntries(m.entity_ids.filter((id: string) => hass.states[id]).map((id: string) => [id, [{ s: hass.states[id].state, lu: Date.parse(hass.states[id].last_updated) / 1000, lc: Date.parse(hass.states[id].last_changed) / 1000, ...(m.no_attributes ? {} : { a: hass.states[id].attributes }) }]]))
          : {};
      const s = await IncidentSource.create(hass as any, f.cards);
      await s.data.load(now - DAY);
      for (let i = 0; i < s.cards.length; i++) {
        cards++;
        const c: Any = s.cards[i];
        c.hass = hass;
        c.incidents();
        await c.learnSilence();
        await new Promise((res) => setTimeout(res, 0));
        const list = (rs: Any[]): string[] => rs.map((r) => `${r.code} ${r.severity} ${c.incidentText(r)}`);
        // "unstable" stays out of the replay on purpose; the forecast is not kept by Home Assistant
        const live = list(c.incidents().filter((r: Any) => r.code !== 'device.flaky'));
        assert.deepEqual(list(s.ask(i, now)), live, `${file}: ${c.title}`);
        said += live.length;
      }
    });
  }
  assert.ok(cards > 30 && said > 20, `${cards} cards, ${said} messages`);
});

test('incidents: moving on with the time gives the same as loading everything anew', async () => {
  await withNow(NOW2, async () => {
    const h = house();
    const end = dayStart(D, TZ, 1) - 1;
    const whole = (await (await src(h)).stretch(D, end)).spans;
    const s = (await IncidentSource.create(h.hass(at(6)) as any, CARDS as any, at(6))) as Source;
    const text = (l: Any[]): string[] => l.map((x) => `${x.key} ${x.card} ${clockText(x.from)}–${clockText(x.to)}`).sort();
    let list = (await s.stretch(D, at(5, 50))).spans;
    let from = at(5, 50);
    // at odd moments, once in the middle of an outage, once after three hours of silence
    for (const now of [at(9, 11), at(9, 13), at(14, 20), at(14, 22), at(17, 30), at(20, 41), end + 11 * MIN]) {
      await s.advance(h.hass(now) as any, now);
      const to = Math.min(end, Math.floor(now / (5 * MIN)) * 5 * MIN - 10 * MIN);
      if (to > from) list = continued(list, (await s.stretch(from, to)).spans);
      from = Math.max(from, to);
      s.trim(from);
    }
    list = continued(list, (await s.stretch(from, end)).spans);
    // when a rule turned by time is found to within half a minute, in either way
    const [a, b] = [text(list), text(whole)];
    assert.equal(a.length, b.length);
    const seconds = (x: string): number[] => [...x.matchAll(/(\d\d):(\d\d):(\d\d)/g)].map((m) => Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]));
    a.forEach((x, i) => {
      assert.equal(x.split(' ').slice(0, 2).join(), b[i].split(' ').slice(0, 2).join());
      seconds(x).forEach((t, k) => assert.ok(Math.abs(t - seconds(b[i])[k]) <= 30, `${x} / ${b[i]}`));
    });
    // what no later question needs is gone
    const oldest = Math.min(...s.data.ids.filter((id) => id !== 'weather.home').map((id) => s.data.history(id)![0].lu! * 1000));
    assert.ok(oldest > from - 40 * DAY && s.data.since >= from - 26 * HOUR);
    assert.ok(s.data.history('switch.licht')!.length < 20);
  });
});

test('incidents: Home Assistant keeps less than a week – from when on there is data', async () => {
  await withNow(NOW2, async () => {
    const h = house();
    const start = D - 30 * HOUR;
    for (const id in h.series) h.series[id] = h.series[id].filter((e) => e.lu * 1000 >= start);
    // everything was written once at that moment
    for (const id in h.series) if (h.series[id][0]?.lu * 1000 !== start) h.series[id].unshift({ ...house().series[id].filter((e) => e.lu * 1000 <= start).pop()!, lu: start / 1000 });
    const s = await src(h);
    await s.stretch(D, NOW2);
    assert.ok(s.data.knownFrom() <= D);
    await s.stretch(D - DAY, D - 1);
    assert.equal(s.data.knownFrom(), start);
  });
});
