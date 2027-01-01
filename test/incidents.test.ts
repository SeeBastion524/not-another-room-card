import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dateText, dayShare, dayStart } from '../src/core/day.js';
import { isGenerated, ourCards, urlPath } from '../src/core/dashboard.js';
import { continued, reasonKey, replayCard, type Span } from '../src/core/replay.js';
import { bySeverity, incidentsOf, mostFrequent } from '../src/core/incidents.js';
import { restartsAt, suspicious } from '../src/core/restarts.js';
import { PastData } from '../src/core/past-data.js';
import type { Reason } from '../src/core/reason.js';
import { forgotten, isChosen, normalizeIncidentConfig, ticked, unknownNames, type Named } from '../src/core/config/incident.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const T = Date.parse('2026-12-16T00:00:00Z');
const iso = (t: number): string => new Date(t).toISOString();

test('days begin at midnight in the time zone of Home Assistant – also across clock changes', () => {
  const noon = Date.parse('2026-12-16T12:00:00Z');
  assert.equal(iso(dayStart(noon, 'Europe/Berlin')), '2026-12-15T23:00:00.000Z');
  assert.equal(iso(dayStart(noon, 'America/New_York')), '2026-12-16T05:00:00.000Z');
  assert.equal(iso(dayStart(noon, 'Asia/Kolkata')), '2026-12-15T18:30:00.000Z');
  assert.equal(iso(dayStart(noon, 'Europe/Berlin', -1)), '2026-12-14T23:00:00.000Z');
  // 29 March 2026 has 23 hours in Berlin, 25 October 2026 has 25
  const length = (d: string): number => (dayStart(Date.parse(d), 'Europe/Berlin', 1) - dayStart(Date.parse(d), 'Europe/Berlin')) / HOUR;
  assert.equal(length('2026-03-29T12:00:00Z'), 23);
  assert.equal(length('2026-10-25T12:00:00Z'), 25);
  assert.equal(length('2026-10-26T12:00:00Z'), 24);
  // exactly at midnight the new day has begun; a second earlier not
  assert.equal(dayStart(dayStart(noon, 'Europe/Berlin'), 'Europe/Berlin'), dayStart(noon, 'Europe/Berlin'));
  assert.equal(dayStart(dayStart(noon, 'Europe/Berlin') - 1000, 'Europe/Berlin'), dayStart(noon, 'Europe/Berlin', -1));
  assert.ok(Number.isFinite(dayStart(noon, 'No/Where')));
});

test('dashboard: our cards on every page, inside stacks and foreign cards, each once', () => {
  const room = (name: string, more: object = {}): object => ({ type: 'custom:not-another-room-card', name, ...more });
  const config = {
    views: [
      { title: 'Rooms', cards: [room('A'), { type: 'vertical-stack', cards: [room('B'), { type: 'markdown', content: 'x' }] }] },
      { title: 'Sections', type: 'sections', sections: [{ cards: [room('C', { grid_options: { columns: 6 } }), { type: 'conditional', card: { type: 'custom:not-another-device-card', entity: 'sensor.x' } }] }] },
      { title: 'Again', subview: true, visible: false, cards: [room('A'), room('C'), room('D')] },
      { title: 'Only for Eve', visible: [{ user: 'eve' }], cards: [room('E')] },
      { title: 'Mixed', cards: [room('F', { visibility: [{ condition: 'user', users: ['eve'] }] }), room('G', { visibility: [{ condition: 'state', entity: 'x', state: 'on' }] })] },
    ],
  };
  const names = (user?: string): unknown[] => ourCards([{ board: 'x', config }], user).map(({ config: c }) => c.name ?? c.entity);
  assert.deepEqual(names('adam'), ['A', 'B', 'C', 'sensor.x', 'D', 'G']);
  assert.deepEqual(names('eve'), ['A', 'B', 'C', 'sensor.x', 'D', 'E', 'F', 'G']);
  assert.deepEqual(ourCards([{ board: 'x', config: { strategy: { type: 'home' } } }, { board: 'y', config: undefined }]), []);
  // where each is: the dashboard and the page – by title, address or number; on two dashboards it counts where it comes first
  const second = { views: [{ path: 'garden', cards: [room('A'), room('H')] }, { cards: [room('I')] }] };
  assert.deepEqual(
    ourCards([{ board: 'wall', config }, { board: 'phone', config: second }], 'adam').map((x) => [x.config.name ?? x.config.entity, x.board, x.page]),
    [['A', 'wall', 'Rooms'], ['B', 'wall', 'Rooms'], ['C', 'wall', 'Sections'], ['sensor.x', 'wall', 'Sections'], ['D', 'wall', 'Again'], ['G', 'wall', 'Mixed'], ['H', 'phone', 'garden'], ['I', 'phone', 2]],
  );
  assert.equal(urlPath('/lovelace/rooms'), null);
  assert.equal(urlPath('/'), null);
  assert.equal(urlPath('/wall-panel/0'), 'wall-panel');
  assert.equal(urlPath('wall-panel'), 'wall-panel');
  assert.equal(urlPath('lovelace'), null);
  // a dashboard that makes its cards itself – as a whole or one page
  assert.ok(isGenerated({ strategy: { type: 'home' } }) && isGenerated({ views: [{ cards: [] }, { strategy: { type: 'area' } }] }));
  assert.ok(!isGenerated({ views: [{ cards: [] }] }) && !isGenerated(undefined));
});

const run = (ask: (t: number) => Reason[], events: number[], from: number, to: number, drift: number[] = []): { spans: Span[]; asked: number } => {
  const count = { asked: 0 };
  const it = replayCard(ask, { events, drift }, 0, from, to, count);
  let s = it.next();
  while (!s.done) s = it.next();
  return { spans: s.value, asked: count.asked };
};
const warn: Reason = { code: 'air.bad', severity: 'warn', entity: 'sensor.co2' };

test('replay: a turn by time is found although nothing changed, few questions are needed', () => {
  // yellow from 7:10:20 to 11:42:40, without any change
  const a = T + 7 * HOUR + 10 * MIN + 20_000;
  const b = T + 11 * HOUR + 42 * MIN + 40_000;
  const { spans, asked } = run((t) => (t >= a && t < b ? [warn] : []), [], T, T + 24 * HOUR);
  assert.equal(spans.length, 1);
  assert.ok(Math.abs(spans[0].from - a) <= 30_000 && Math.abs(spans[0].to - b) <= 30_000);
  assert.ok(asked < 70, `${asked}`);
});

test('replay: with a change the beginning is exact; what vanishes between two changes is not lost', () => {
  const on = T + HOUR + 1234;
  const off = on + 70_000;
  const { spans } = run((t) => (t >= on && t < off ? [warn] : []), [on, off], T, T + 2 * HOUR);
  assert.deepEqual([spans[0].from, spans[0].to], [on, off]);
  // a window opened at 1:00 and closed at 1:35, too long from 1:10 on – no reason at either change
  const o = T + HOUR;
  const c = o + 35 * MIN;
  const long = run((t) => (t >= o + 10 * MIN && t < c ? [warn] : []), [o, c], T, T + 3 * HOUR).spans;
  assert.equal(long.length, 1);
  assert.ok(Math.abs(long[0].from - (o + 10 * MIN)) <= 30_000);
  assert.equal(long[0].to, c);
  // closed again before the half-hourly look: only the question right before the closing sees it
  const soon = run((t) => (t >= o + 10 * MIN && t < o + 25 * MIN ? [warn] : []), [o, o + 25 * MIN], T, T + 3 * HOUR).spans;
  assert.deepEqual(soon.map((x) => x.to), [o + 25 * MIN]);
});

test('replay: drifting measurements cost few questions, and a turn is dated at the measurement that caused it', () => {
  // a value every 20 seconds for a day; too high from the 1000th on, fine again from the 1100th on
  const drift = Array.from({ length: 4320 }, (_, i) => T + i * 20_000);
  const { spans, asked } = run((t) => (t >= drift[1000] && t < drift[1100] ? [warn] : []), [], T, T + 24 * HOUR, drift);
  assert.equal(spans.length, 1);
  assert.ok(Math.abs(spans[0].from - drift[1000]) <= 20_000 && Math.abs(spans[0].to - drift[1100]) <= 20_000);
  assert.ok(drift.includes(spans[0].from) && drift.includes(spans[0].to));
  assert.ok(asked < 320, `${asked} questions for ${drift.length} values`);
});

test('replay: getting worse stays one entry and keeps the worst; still going on ends now', () => {
  const low: Reason = { code: 'device.battery_low', severity: 'warn', device: 'd', entity: 'sensor.b', values: { percent: 15 } };
  const empty: Reason = { code: 'device.battery_critical', severity: 'crit', device: 'd', entity: 'sensor.b', values: { percent: 5 } };
  const { spans } = run((t) => (t < T + HOUR ? [low] : [empty]), [T + HOUR], T, T + 2 * HOUR);
  assert.deepEqual(spans, [{ key: 'device.battery|d', card: 0, reason: empty, from: T, to: T + 2 * HOUR }]);
  // in an unheated room both are yellow: the entry says the worse one
  const mould = (code: any): Reason => ({ code, severity: 'warn', entity: 'sensor.h' });
  const cellar = run((t) => [mould(t < T + HOUR || t >= T + 2 * HOUR ? 'climate.mould_raised' : 'climate.mould_high')], [T + HOUR, T + 2 * HOUR], T, T + 3 * HOUR).spans;
  assert.deepEqual([cellar.length, cellar[0].reason.code], [1, 'climate.mould_high']);
  // also when only the measurement crept up, without any event
  const crept = run((t) => [mould(t >= T + HOUR && t < T + 2 * HOUR ? 'climate.mould_high' : 'climate.mould_raised')], [], T, T + 3 * HOUR, Array.from({ length: 60 }, (_, i) => T + i * 3 * MIN)).spans;
  assert.deepEqual([crept.length, crept[0].reason.code], [1, 'climate.mould_high']);
  // the thermostat's troubles are one story, a window is another
  assert.equal(reasonKey({ code: 'regulation.stuck', severity: 'crit' }, 3), reasonKey({ code: 'regulation.cold_idle', severity: 'crit' }, 3));
  assert.notEqual(reasonKey({ code: 'regulation.window_long', severity: 'warn' }, 3), reasonKey({ code: 'regulation.stuck', severity: 'crit' }, 3));
  assert.notEqual(reasonKey({ code: 'climate.mould_high', severity: 'crit' }, 1), reasonKey({ code: 'climate.mould_high', severity: 'crit' }, 2));
});

const span = (min: number, len: number, o: Partial<Reason> = {}, card = 0): Span => {
  const reason: Reason = { code: 'air.bad', severity: 'warn', entity: 'sensor.co2', ...o };
  return { key: reasonKey(reason, card), card, reason, from: T + min * MIN, to: T + (min + len) * MIN };
};
const gone = (dev: string, min: number, len: number, o: Partial<Reason> = {}): Span => span(min, len, { code: 'device.unavailable', severity: 'crit', device: dev, entity: `sensor.${dev}`, ...o });

test('incidents: yellow longer than 5 minutes, red always; short pauses bridged but not counted', () => {
  assert.equal(incidentsOf([span(0, 5)]).length, 0);
  assert.equal(incidentsOf([span(0, 5.1)]).length, 1);
  assert.equal(incidentsOf([span(0, 0.2, { severity: 'crit' })]).length, 1);
  // three minutes twice, four minutes apart: one stroke, six minutes
  const [i] = incidentsOf([span(0, 3), span(7, 3)]);
  assert.deepEqual([i.times.length, i.active], [1, 6 * MIN]);
  // ten minutes apart: two trifles
  assert.equal(incidentsOf([span(0, 3), span(13, 3)]).length, 0);
  // the long one counts, the trifle beside it does not
  const [j] = incidentsOf([span(0, 20), span(60, 3), span(120, 7)]);
  assert.deepEqual([j.times.length, j.active], [2, 27 * MIN]);
});

test('incidents: an unreachable device counts from 5 minutes on, every other red at once', () => {
  assert.equal(incidentsOf([gone('a', 0, 5)]).length, 0);
  assert.equal(incidentsOf([gone('a', 0, 5.1)]).length, 1);
  assert.equal(incidentsOf([gone('a', 0, 3, { code: 'device.disconnected' })]).length, 0);
  // twelve short dropouts, three long ones: three strokes
  const [i] = incidentsOf([0, 30, 60, 90, 120, 150, 180, 210, 240].map((m) => gone('a', m, 2)).concat([300, 400, 500].map((m) => gone('a', m, 20))));
  assert.deepEqual([i.times.length, i.active], [3, 60 * MIN]);
  for (const o of [{ code: 'safety.smoke' }, { code: 'climate.mould_high' }, { code: 'device.battery_critical', device: 'x' }, { code: 'rule.color' }] as Array<Partial<Reason>>) assert.equal(incidentsOf([span(0, 0.3, { severity: 'crit', ...o })]).length, 1, o.code);
});

test('incidents: one cause, one entry – gateway with its own outage, integration from three devices on', () => {
  const via = { values: { gateway: 'Bridge', gateway_id: 'gw' } };
  const list = incidentsOf([gone('a', 0, 30, via), gone('b', 0.5, 30, via), gone('gw', 0, 31), gone('c', 200, 6)]);
  assert.deepEqual(list.map((i) => [i.key, i.devices?.length, i.times.length]), [['device.offline|c', undefined, 1], ['gateway|gw', 2, 1]]);
  const platformOf = (): string => 'cloud';
  assert.equal(incidentsOf([gone('a', 0, 6), gone('b', 1, 6)], { platformOf }).length, 2);
  const [three] = incidentsOf([gone('a', 0, 6), gone('b', 1, 6), gone('c', 1.5, 6)], { platformOf });
  assert.deepEqual([three.key, three.devices?.length, three.platform], ['platform|cloud', 3, 'cloud']);
  // three devices one after the other are three stories
  assert.equal(incidentsOf([gone('a', 0, 6), gone('b', 60, 6), gone('c', 120, 6)], { platformOf }).length, 3);
});

test('incidents: several gateways at once are one story – by their clients\' integration or by their own', () => {
  const via = (gw: string): Partial<Reason> => ({ values: { gateway: gw, gateway_id: gw } });
  // clients of three access points, of different integrations; one access point is on a card itself
  const list = [gone('a', 0, 7, via('ap1')), gone('b', 0.2, 7, via('ap1')), gone('c', 0.3, 7, via('ap2')), gone('d', 1, 7, via('ap3')), gone('ap1', 0, 7)];
  const platformOf = (e: string): string => `of_${e}`;
  const platformOfDevice = (d: string): string => (d.startsWith('ap') ? 'network' : 'other');
  const [one, ...rest] = incidentsOf(list, { platformOf, platformOfDevice });
  assert.deepEqual([one.key, one.platform, one.gateway, one.devices?.length, rest.length], ['platform|network', 'network', undefined, 4, 0]);
  // all clients of the same integration: the same entry
  assert.deepEqual(incidentsOf(list, { platformOf: () => 'network', platformOfDevice }).map((i) => [i.key, i.devices?.length]), [['platform|network', 4]]);
  // one access point alone stays itself, also when all its clients are of one integration
  const alone = [gone('a', 0, 7, via('ap1')), gone('b', 0, 7, via('ap1')), gone('c', 0, 7, via('ap1'))];
  assert.deepEqual(incidentsOf(alone, { platformOf: () => 'network', platformOfDevice }).map((i) => [i.key, i.devices?.length]), [['gateway|ap1', 3]]);
  // the second one hours later: two stories
  assert.deepEqual(incidentsOf([gone('a', 0, 7, via('ap1')), gone('c', 200, 7, via('ap2'))], { platformOfDevice }).map((i) => i.key), ['gateway|ap2', 'gateway|ap1']);
});

test('incidents: router, cloud and all gone at once are one entry; who stays away longer has a story of its own', () => {
  const platformOf = (e: string): string => ({ c: 'cloud', n: 'network' })[e.split('.')[1][0]] ?? e;
  const night = (len: number): Span[] => [...['c1', 'c2', 'c3', 'c4'].map((d) => gone(d, 252, len)), ...['n1', 'n2', 'n3'].map((d) => gone(d, 252.5, len)), gone('x', 253, len, { code: 'device.disconnected' })];
  // the provider's nightly reconnect: a minute, not worth a word
  assert.deepEqual(incidentsOf(night(1), { platformOf }), []);
  const [i, ...rest] = incidentsOf(night(60), { platformOf });
  assert.deepEqual([i.key, i.devices?.length, i.platform, i.gateway, i.times.length, rest.length], ['together', 8, undefined, undefined, 1, 0]);
  // one of them needs five hours: the entry of the others ends when they are back
  const late = [...night(60).filter((s) => s.reason.device !== 'c4'), gone('c4', 252, 300)];
  const two = incidentsOf(late, { platformOf });
  assert.deepEqual(two.map((x) => [x.key, x.devices?.length, x.active / MIN]), [['device.offline|c4', undefined, 300], ['together', 7, 61]]);
  // the same with a minute for the others: only the one that stayed away is left, under its own name
  assert.deepEqual(incidentsOf([...night(1).filter((s) => s.reason.device !== 'c4'), gone('c4', 252, 300)], { platformOf }).map((x) => x.key), ['device.offline|c4']);
  // two devices of different origin: chance
  assert.equal(incidentsOf([gone('c1', 0, 10), gone('n1', 0, 10)], { platformOf }).length, 2);
  // one integration alone keeps its name
  assert.deepEqual(incidentsOf(night(60).slice(0, 4), { platformOf }).map((x) => x.key), ['platform|cloud']);
});

test('incidents: what fills the day is a lasting state, at the end – not on the first day, never a safety event', () => {
  const period = { from: T, to: T + 24 * 60 * MIN };
  const mould: Partial<Reason> = { code: 'climate.mould_high', severity: 'crit', entity: 'sensor.cellar' };
  const list = incidentsOf([span(0, 1440, mould), span(600, 10), span(0, 1440, { code: 'safety.moisture', severity: 'crit', entity: 'binary_sensor.w' })], { period });
  assert.deepEqual(list.map((i) => [i.reason.code, !!i.lasting]), [['safety.moisture', false], ['air.bad', false], ['climate.mould_high', true]]);
  // began or ended during the day
  assert.ok(!incidentsOf([span(1, 1439, mould)], { period })[0].lasting);
  assert.ok(!incidentsOf([span(0, 1439, mould)], { period })[0].lasting);
  // a pause of a few minutes does not make it news
  assert.ok(incidentsOf([span(0, 700, mould), span(705, 735, mould)], { period })[0].lasting);
  // today so far: only if it was like this the day before as well
  const today = { from: T, to: T + 300 * MIN };
  const asked: string[] = [];
  const before = (yes: boolean) => (key: string): boolean => (asked.push(key), yes);
  assert.ok(!incidentsOf([span(0, 300, mould)], { period: today, before: before(false) })[0].lasting);
  assert.ok(incidentsOf([span(0, 300, mould)], { period: today, before: before(true) })[0].lasting);
  assert.deepEqual(asked, ['climate.mould|sensor.cellar', 'climate.mould|sensor.cellar']);
});

test('incidents: a restart is none – what stays away longer is', () => {
  // stopped at 0:59, started at 1:00
  const restarts = [{ from: T + 59 * MIN, to: T + 60 * MIN }];
  const list = incidentsOf([gone('a', 60, 8), gone('b', 60, 25), gone('c', 180, 8), gone('d', 58.5, 9), gone('e', 40, 22)], { restarts });
  assert.deepEqual(list.map((i) => i.key), ['device.offline|c', 'device.offline|b', 'device.offline|e'], 'back too late, another time, gone long before');
  // only devices that are gone: a leak found at the start stays
  assert.equal(incidentsOf([span(60, 1, { code: 'safety.moisture', severity: 'crit', entity: 'binary_sensor.w' })], { restarts }).length, 1);
});

test('restarts: the logbook is asked where several entities disappeared, and only its own entries count', async () => {
  assert.deepEqual(suspicious([T, T + 1000, T + 90_000, T + 10 * MIN, T + 60 * MIN, T + 61 * MIN, T + 61.5 * MIN]), [T, T + 60 * MIN]);
  assert.deepEqual(suspicious([T, T + MIN]), []);
  const e = (t: number, message: string, domain = 'homeassistant'): object => ({ when: t / 1000, message, domain });
  const asked: any[] = [];
  const hass = (answer: unknown): any => ({ callWS: async (m: any) => (asked.push(m), answer) });
  const events = [e(T - 60_000, 'stopped'), e(T - 30_000, 'started', 'automation'), e(T, 'started')];
  // two moments of the same restart: once
  assert.deepEqual(await restartsAt(hass(events), [T, T + 5 * MIN]), [{ from: T - 60_000, to: T }]);
  assert.equal(asked[0].type, 'logbook/get_events');
  // power cut: a start without a stop
  assert.deepEqual(await restartsAt(hass([e(T, 'started')]), [T]), [{ from: T, to: T }]);
  assert.deepEqual(await restartsAt(hass([e(T, 'stopped')]), [T]), []);
  assert.deepEqual(await restartsAt(hass({}), [T]), []);
  assert.deepEqual(await restartsAt({ callWS: async () => Promise.reject(new Error('unknown command')) } as any, [T]), []);
});

test('incidents: safety first, then red, then yellow, the latest on top', () => {
  const list = incidentsOf([
    span(300, 10),
    gone('a', 10, 6),
    gone('b', 200, 6),
    span(1, 1, { code: 'safety.moisture', severity: 'crit', entity: 'binary_sensor.w' }),
    span(0, 1, { code: 'safety.smoke', severity: 'crit', entity: 'binary_sensor.s' }),
    span(100, 10, { code: 'climate.mould_raised', entity: undefined }),
  ]);
  assert.deepEqual(list.map((i) => i.reason.code), ['safety.smoke', 'safety.moisture', 'device.unavailable', 'device.unavailable', 'air.bad', 'climate.mould_raised']);
  assert.equal(list[2].reason.device, 'b');
  assert.deepEqual([...list].reverse().sort(bySeverity), list);
});

test('past data: the state of a moment – since when, with which attributes, unknown before', async () => {
  const s = (state: string, changed: number, attributes: object = {}): any => ({ entity_id: 'x', state, attributes, last_changed: iso(changed), last_updated: iso(changed) });
  const states: any = {
    'binary_sensor.window': s('on', T - 30 * HOUR, { device_class: 'window' }),
    'climate.a': s('heat', T - 50 * HOUR, { temperature: 23, hvac_action: 'heating', hvac_modes: ['off', 'heat'] }),
    'sensor.new': s('5', T - 2 * HOUR),
    'sensor.never': s('7', T - 2 * HOUR),
    'sensor.old': s('8', T - 90 * HOUR),
  };
  const history: any = {
    'binary_sensor.window': [{ s: 'on', lu: (T - 10 * HOUR) / 1000 }],
    'climate.a': [{ s: 'heat', lu: (T - 10 * HOUR) / 1000, a: { temperature: 20, hvac_action: 'idle' } }, { s: 'heat', lu: (T - 5 * HOUR) / 1000, a: { temperature: 21 } }],
    'sensor.new': [{ s: '5', lu: (T - 2 * HOUR) / 1000 }],
  };
  const hass: any = { states, callWS: async (m: any) => Object.fromEntries(m.entity_ids.filter((id: string) => history[id]).map((id: string) => [id, history[id]])) };
  const d = new PastData(hass, { ids: Object.keys(states) }, T);
  await d.load(T - 10 * HOUR);
  // open since before the loaded stretch: today's state knows the real beginning
  assert.equal(d.state('binary_sensor.window', T - 9 * HOUR)!.last_changed, iso(T - 30 * HOUR));
  // attributes of then, fixed ones of today, and nothing of today's that belongs to the moment
  assert.deepEqual(d.state('climate.a', T - 9 * HOUR)!.attributes, { temperature: 20, hvac_action: 'idle', hvac_modes: ['off', 'heat'] });
  assert.deepEqual(d.state('climate.a', T - HOUR)!.attributes, { temperature: 21, hvac_modes: ['off', 'heat'] });
  assert.equal(d.state('climate.a', T - HOUR), d.state('climate.a', T - 2 * HOUR), 'one object per change');
  assert.equal(d.state('sensor.new', T - 3 * HOUR)!.state, 'unknown');
  assert.equal(d.state('sensor.new', T - HOUR)!.state, '5');
  assert.equal(d.state('sensor.never', T - 3 * HOUR)!.state, 'unknown');
  assert.equal(d.state('sensor.old', T - 3 * HOUR)!.state, '8');
  assert.equal(d.state('sensor.missing', T), undefined);
  // `sensor.old` did not change within the loaded time: its last entry may be older than the history
  assert.deepEqual(d.unrecorded, ['sensor.never']);
  assert.deepEqual(d.changes(['climate.a', 'sensor.new'], T - 6 * HOUR, T), { events: [T - 2 * HOUR], drift: [T - 5 * HOUR] });
  assert.deepEqual(d.changes(['climate.a'], T - 6 * HOUR, T, new Set(['climate.a'])), { events: [], drift: [] });
});

test('past data: a restless value comes as means; a period without one = gone, unless nobody has one', async () => {
  const s = (id: string): any => ({ entity_id: id, state: '200', attributes: { device_class: 'power', unit_of_measurement: 'W', state_class: 'measurement' }, last_changed: iso(T), last_updated: iso(T) });
  const states: any = { 'sensor.a': s('sensor.a'), 'sensor.b': s('sensor.b'), 'sensor.c': s('sensor.c') };
  const P = 5 * MIN;
  const start = T - 4 * HOUR;
  const rows = (without: (t: number) => boolean): any[] => Array.from({ length: 48 }, (_, i) => start + i * P).filter((t) => !without(t)).map((t) => ({ start: t, mean: 200 }));
  const off = (t: number): boolean => t >= start + 60 * MIN && t < start + 90 * MIN; // Home Assistant was off
  const asked: string[] = [];
  const hass: any = {
    states,
    callWS: async (m: any) => {
      asked.push(m.type);
      if (m.type !== 'recorder/statistics_during_period') return { 'sensor.c': [{ s: '7', lu: start / 1000 }] };
      return { 'sensor.a': rows(off), 'sensor.b': rows((t) => off(t) || (t >= start + 2 * HOUR && t < start + 2.5 * HOUR) || t >= T - 10 * MIN) };
    },
  };
  const d = new PastData(hass, { ids: Object.keys(states) }, T);
  await d.load(start);
  const at = (id: string, min: number): string => d.state(id, start + min * MIN)!.state;
  assert.deepEqual([at('sensor.a', 70), at('sensor.b', 70)], ['200', '200'], 'off itself: no device is blamed');
  assert.deepEqual([at('sensor.a', 125), at('sensor.b', 119), at('sensor.b', 121), at('sensor.b', 151)], ['200', '200', 'unavailable', '200']);
  assert.equal(at('sensor.b', 239), 'unavailable', 'gone at the end');
  assert.deepEqual(d.changes(['sensor.b'], start, T, new Set(['sensor.b'])).events, [start + 120 * MIN, start + 150 * MIN, T - 10 * MIN]);
  // no statistics for it: plain history instead
  assert.equal(at('sensor.c', 100), '7');
  assert.deepEqual(asked, ['recorder/statistics_during_period', 'history/history_during_period']);
});

test('incidents: devices gone all the time share the borders of the day, nothing else – no common outage', () => {
  const period = { from: T, to: T + 24 * HOUR };
  const all = ['a', 'b', 'c'].map((d) => gone(d, 0, 24 * 60));
  assert.deepEqual(incidentsOf(all, { period }).map((i) => [i.key, i.lasting]), ['a', 'b', 'c'].map((d) => [`device.offline|${d}`, true]));
  // of one integration they are one cause nevertheless
  assert.deepEqual(incidentsOf(all, { period, platformOf: () => 'cloud' }).map((i) => [i.key, i.devices?.length, i.lasting]), [['platform|cloud', 3, true]]);
  // twenty devices that came back together at 0:30: still one outage on the second day
  assert.deepEqual(incidentsOf(['a', 'b', 'c'].map((d) => gone(d, 0, 30)), { period }).map((i) => [i.key, i.devices?.length]), [['together', 3]]);
});

test('incidents: which devices one cause concerns – each once, with the card that says it', () => {
  const [i] = incidentsOf([gone('a', 0, 20), { ...gone('b', 0, 20), card: 4 }, gone('c', 0, 20), { ...gone('c', 0, 20), card: 2 }]);
  assert.deepEqual(i.devices!.map((d) => [d.reason.device, d.card]), [['a', 0], ['b', 4], ['c', 2]]);
});

test('incidents: a colour rule and a message of ours about the same window are one entry – ours says why', () => {
  const rule = { code: 'rule.color' as const, entity: 'binary_sensor.w' };
  const long = { code: 'regulation.window_long' as const, entity: 'binary_sensor.w' };
  const list = incidentsOf([span(0, 55, rule), span(8, 47, long), span(300, 20, rule)]);
  assert.deepEqual(list.map((i) => [i.reason.code, i.times.length, i.active / MIN]), [['rule.color', 1, 20], ['regulation.window_long', 1, 55]]);
  // another thing on the same card, or the rule in red: nothing is swallowed
  assert.equal(incidentsOf([span(0, 55, { ...rule, entity: 'sensor.p' }), span(8, 47, long)]).length, 2);
  assert.equal(incidentsOf([span(0, 55, { ...rule, severity: 'crit' }), span(8, 47, long)])[0].severity, 'crit');
});

test('incidents: right now nothing is too short, and nothing is a restart', () => {
  assert.deepEqual(incidentsOf([span(0, 0), gone('a', 0, 0)], { now: true }).map((i) => i.severity), ['crit', 'warn']);
});

test('replay: stretch by stretch is the same as in one go – what goes on stays one', () => {
  const at = (h: number): number => T + h * HOUR;
  const ask = (t: number): Reason[] => [...(t >= at(1) && t < at(5) ? [warn] : []), ...(t >= at(3) && t < at(3.5) ? [{ code: 'air.stale', severity: 'warn', entity: 'sensor.x' } as Reason] : [])];
  const events = [1, 3, 3.5, 5].map(at);
  const whole = run(ask, events, T, at(8)).spans;
  let list: Span[] = [];
  for (const [a, b] of [[0, 2], [2, 3], [3, 3.25], [3.25, 6], [6, 8]]) list = continued(list, run(ask, events.filter((e) => e > at(a) && e <= at(b)), at(a), at(b)).spans);
  const plain = (l: Span[]): string[] => l.map((s) => `${s.key} ${(s.from - T) / HOUR} ${(s.to - T) / HOUR}`).sort();
  assert.deepEqual(plain(list), plain(whole));
  // it gets worse later: the entry says the worst
  const mild: Span = { key: 'k', card: 0, reason: { code: 'device.battery_low', severity: 'warn' }, from: 0, to: 10 };
  assert.equal(continued([mild], [{ ...mild, reason: { code: 'device.battery_critical', severity: 'crit' }, from: 10, to: 20 }])[0].reason.severity, 'crit');
  // the other card, or a pause in between: another stretch
  assert.equal(continued([mild], [{ ...mild, card: 1, from: 10, to: 20 }]).length, 2);
  assert.equal(continued([mild], [{ ...mild, from: 11, to: 20 }]).length, 2);
});

test('incidents: the most frequent of the week – the most severe first, over midnight counted once', () => {
  const day = (d: number, ...spans: Span[]): any => ({ from: T + d * 24 * HOUR, to: T + (d + 1) * 24 * HOUR - 1, incidents: incidentsOf(spans.map((s) => ({ ...s, from: s.from + d * 24 * HOUR, to: s.to + d * 24 * HOUR }))) });
  const often = { code: 'air.bad' as const, entity: 'sensor.a' };
  const late = 24 * 60;
  const days = [
    day(2, span(0, 20, often), span(100, 20, often), gone('a', 50, 20), gone('a', 90, 20), gone('a', 200, 20)),
    // 23:40 to 0:20: one time, on the day it began
    day(1, { ...span(late - 20, 20, often), to: T + 24 * HOUR - 1 }, span(300, 20, often), span(400, 20, often)),
    day(0, span(60, 20, { entity: 'sensor.b' }), span(160, 20, { entity: 'sensor.b' })),
  ];
  assert.deepEqual(mostFrequent(days, 3, 3).map((x) => [x.incident.key, x.count]), [['device.offline|a', 3], ['air.bad|sensor.a', 4]]);
  assert.deepEqual(mostFrequent(days, 3, 1).length, 1);
  assert.deepEqual(mostFrequent(days, 5, 3), []);
  assert.deepEqual(mostFrequent([], 3, 3), []);
  // so for days: that is no "often"
  assert.deepEqual(mostFrequent(days.map((d: any) => ({ ...d, incidents: d.incidents.map((i: any) => ({ ...i, lasting: true })) })), 1, 3), []);
});

test('day: hours of the wall clock – the same axis on days with 23 and 25 hours', () => {
  const TZ = 'Europe/Berlin';
  const h = (iso: string): number => Math.round(dayShare(Date.parse(iso), TZ) * 24 * 100) / 100;
  assert.equal(h('2026-12-16T05:00:00Z'), 6);
  assert.equal(h('2026-07-16T04:00:00Z'), 6);
  // 29 March 2026: 2:00 → 3:00; 25 October: 3:00 → 2:00
  assert.deepEqual(['2026-03-29T00:59:00Z', '2026-03-29T01:00:00Z', '2026-03-29T10:00:00Z'].map(h), [1.98, 3, 12]);
  assert.deepEqual(['2026-10-25T00:30:00Z', '2026-10-25T01:30:00Z', '2026-10-25T11:00:00Z'].map(h), [2.5, 2.5, 12]);
  // in Home Assistant's zone, not the device's
  assert.equal(dateText(Date.parse('2026-12-30T23:30:00Z'), 'de', TZ, { weekday: 'long' }), 'Donnerstag');
  assert.match(dateText(Date.parse('2026-12-24T12:00:00Z'), 'de', TZ, { day: 'numeric', month: 'long' }, Date.parse('2026-12-30T12:00:00Z')), /^24\.\s?–\s?30\. Dezember$/);
});

test('incident card: configuration – defaults, one name or a list, addresses; mistakes are named, not fatal', () => {
  assert.deepEqual(normalizeIncidentConfig({ type: 'x' }), { name: undefined, view: 'now', text: false, dashboards: [], max: 5, include: [], exclude: [], issues: [] });
  const m = normalizeIncidentConfig({ name: ' Haus ', view: 'week', dashboard: ['/wall-panel/kitchen', 'https://ha.local:8123/wall-panel/0?edit=1', 'phone'], max: 3, include: 'Küche', exclude: ['Garage', 7] });
  assert.deepEqual([m.name, m.view, m.dashboards, m.max, m.include, m.exclude, m.issues], ['Haus', 'week', ['wall-panel', 'phone'], 3, ['Küche'], ['Garage', '7'], []]);
  const bad = normalizeIncidentConfig({ name: 5, view: 'month', text: 'ja', max: 'viele', include: [{ a: 1 }] });
  assert.deepEqual([bad.view, bad.max, bad.include], ['now', 5, []]);
  assert.deepEqual(bad.issues.map((i) => i.path).sort(), ['include', 'max', 'name', 'text', 'view']);
  assert.throws(() => normalizeIncidentConfig('text'));
});

test('past data: moving on – the last minutes are asked again, because the recorder and its means lag behind', async () => {
  const s = (state: string, a: any = {}): any => ({ state, attributes: a, last_changed: iso(T - 90 * HOUR), last_updated: iso(T - 90 * HOUR) });
  const states: any = { 'sensor.w': s('100', { state_class: 'measurement', unit_of_measurement: 'W', device_class: 'power' }), 'switch.a': s('on'), 'climate.a': s('heat', { friendly_name: 'A', temperature: 20 }) };
  let now = T;
  const means = (t: number): number | undefined => (t + 5 * MIN < now ? (t >= T - 5 * MIN ? 900 : 100) : undefined); // compiled when the period is over
  const switched = [{ s: 'on', t: T - 30 * HOUR }, { s: 'off', t: T - MIN, seen: T + MIN }]; // written a little late
  const hass: any = {
    states,
    callWS: async (m: any) => {
      const [a, b] = [Date.parse(m.start_time), Date.parse(m.end_time)];
      if (m.type === 'recorder/statistics_during_period') {
        const rows = [];
        for (let t = Math.ceil(a / (5 * MIN)) * 5 * MIN; t < b; t += 5 * MIN) if (means(t) !== undefined) rows.push({ start: t, mean: means(t) });
        return { 'sensor.w': rows };
      }
      const out: any = {};
      if (m.entity_ids.includes('switch.a')) {
        const seen = switched.filter((e) => (e.seen ?? 0) <= now);
        out['switch.a'] = [{ s: seen.filter((e) => e.t <= a).pop()!.s, lu: a / 1000 }, ...seen.filter((e) => e.t > a && e.t <= b).map((e) => ({ s: e.s, lu: e.t / 1000 }))];
      }
      // the attributes are told once, afterwards only what changed
      if (m.entity_ids.includes('climate.a')) out['climate.a'] = a < T - HOUR ? [{ s: 'heat', lu: a / 1000, a: { temperature: 17 } }, { s: 'off', lu: (T - 3 * HOUR) / 1000 }, { s: 'heat', lu: (T - 2 * HOUR) / 1000 }] : [];
      return out;
    },
  };
  const d = new PastData(hass, { ids: Object.keys(states) }, now);
  await d.load(T - 25 * HOUR);
  assert.deepEqual([d.state('sensor.w', T - 1)!.state, d.state('switch.a', T - 1)!.state], ['100', 'on']);
  now = T + 10 * MIN;
  await d.advance(hass, now);
  assert.equal(d.until, now);
  // what the first look could not know yet is right now
  assert.deepEqual([d.state('sensor.w', T - 6 * MIN)!.state, d.state('sensor.w', T - 1)!.state, d.state('switch.a', T - 2 * MIN)!.state, d.state('switch.a', T - 1)!.state], ['100', '900', 'on', 'off']);
  assert.equal(d.history('switch.a')!.filter((e) => e.s === 'on').length, 1, 'the copy at the start is dropped');
  // tidied up: what holds at the new beginning still holds, with its attributes of then
  d.trim(T - 90 * MIN);
  assert.deepEqual([d.history('climate.a')!.length, d.since], [1, T - 90 * MIN]);
  assert.deepEqual([d.state('climate.a', T)!.state, d.state('climate.a', T)!.attributes.temperature, d.state('climate.a', T)!.attributes.friendly_name], ['heat', 17, 'A']);
  assert.equal(d.state('switch.a', T - 80 * MIN)!.state, 'on');
});

test('#251 cards by ticks: the YAML says no more than needed, and what the user wrote stays while it is true', () => {
  const cards: Named[] = [{ title: 'Küche', area: 'kueche' }, { title: 'Bad', area: 'bad' }, { title: 'Router' }, { title: 'Büro', area: 'oben' }, { title: 'Flur', area: 'oben' }];
  const T = 'custom:not-another-incident-card';
  const asked = (config: Record<string, unknown>): string[] => cards.filter((x) => isChosen(x, normalizeIncidentConfig(config))).map((x) => x.title);
  const tick = (config: Record<string, unknown>, title: string, on: boolean): Record<string, unknown> => ticked(config, cards, title, on);
  // off and on again: as before, other keys untouched
  const plain = { type: T, name: 'Haus', extra: 1 };
  const off = tick(plain, 'Bad', false);
  assert.deepEqual(off, { ...plain, exclude: ['Bad'] });
  assert.deepEqual(asked(off), ['Küche', 'Router', 'Büro', 'Flur']);
  assert.deepEqual(tick(off, 'Bad', true), plain);
  // named by its area, in other letters, a single name instead of a list
  assert.deepEqual(tick({ type: T, exclude: 'bad' }, 'Bad', true), { type: T });
  assert.deepEqual(tick({ type: T, exclude: 'KÜCHE' }, 'Bad', false), { type: T, exclude: ['KÜCHE', 'Bad'] });
  // an area with two cards: one of them back, the other stays out
  assert.deepEqual(tick({ type: T, exclude: ['oben'] }, 'Flur', true), { type: T, exclude: ['Büro'] });
  // a list of its own stays one
  assert.deepEqual(tick({ type: T, include: ['Küche'] }, 'Bad', true), { type: T, include: ['Küche', 'Bad'] });
  assert.deepEqual(tick({ type: T, include: ['Küche', 'oben'] }, 'Büro', false), { type: T, include: ['Küche', 'Flur'] });
  assert.deepEqual(tick({ type: T, include: ['oben'], exclude: ['Flur'] }, 'Bad', true), { type: T, include: ['oben', 'Bad'], exclude: ['Flur'] });
  assert.deepEqual(tick({ type: T, include: ['oben'], exclude: ['Flur'] }, 'Flur', true), { type: T, include: ['oben'] });
  // the last one: an empty list would mean all of them
  assert.deepEqual(asked(tick({ type: T, include: ['Küche'] }, 'Küche', false)), []);
  // a name that fits no card is kept until it is taken out
  assert.deepEqual(tick({ type: T, exclude: ['Büro', 'Weg'] }, 'Büro', true), { type: T, exclude: ['Weg'] });
  assert.deepEqual(unknownNames(cards, ['Büro', 'Weg', 'oben']), ['Weg']);
  assert.deepEqual(forgotten({ type: T, exclude: ['Weg'] }, 'Weg'), { type: T });
  // two cards of the same name go together
  const twins = [...cards, { title: 'Bad' }];
  assert.deepEqual(ticked({ type: T }, twins, 'Bad', false), { type: T, exclude: ['Bad'] });
});

test('#251 cards by ticks: from any state, every tick does what it shows – and only that', () => {
  const cards: Named[] = [{ title: 'A', area: 'x' }, { title: 'B', area: 'x' }, { title: 'C', area: 'c' }, { title: 'D' }];
  const names = ['A', 'B', 'C', 'D', 'x', 'c', 'gone'];
  const some = (mask: number): string[] => names.filter((_, i) => mask & (1 << i));
  let n = 0;
  for (let i = 0; i < 128; i++) {
    for (let e = 0; e < 128; e += 3) {
      const config = { type: 't', ...(i ? { include: some(i) } : {}), ...(e ? { exclude: some(e) } : {}) };
      const asked = (c: Record<string, unknown>): string[] => cards.filter((x) => isChosen(x, normalizeIncidentConfig(c))).map((x) => x.title);
      const before = asked(config);
      for (const { title } of cards) {
        const on = !before.includes(title);
        const want = cards.map((x) => x.title).filter((t) => (t === title ? on : before.includes(t)));
        const after = ticked(config, cards, title, on);
        assert.deepEqual(asked(after), want, `${JSON.stringify(config)} ${title} ${on}`);
        assert.deepEqual(asked(ticked(after, cards, title, !on)), before, `and back: ${JSON.stringify(config)} ${title}`);
        n++;
      }
    }
  }
  assert.ok(n > 20_000, String(n));
});
