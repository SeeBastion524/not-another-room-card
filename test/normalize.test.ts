// Unit tests for the config normalizer (pure logic, no browser needed).
// Run: npm test  (compiles src/core, src/i18n and the tests to .test-build, then node --test)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRoomCardConfig } from '../src/core/config/normalize.js';
import { watchedEntityIds } from '../src/core/config/entities.js';
import { FatalConfigError } from '../src/core/config/types.js';

test('needs name or area', () => {
  assert.throws(() => normalizeRoomCardConfig({ type: 'x' }), FatalConfigError);
  assert.throws(() => normalizeRoomCardConfig(null), FatalConfigError);
  assert.doesNotThrow(() => normalizeRoomCardConfig({ type: 'x', area: 'bad' }));
});

test('defaults', () => {
  const m = normalizeRoomCardConfig({ type: 'x', name: ' Bad ' });
  assert.equal(m.name, 'Bad');
  assert.equal(m.view, 'values');
  assert.deepEqual(m.issues, []);
});

test('example: study (climate channel + valve group)', () => {
  const m = normalizeRoomCardConfig({
    type: 'custom:not-another-room-card',
    name: 'Arbeitszimmer',
    header: [
      {
        channels: [
          {
            climate: 'climate.arbeitszimmer',
            actuators: {
              group: [
                { entity: 'sensor.heizkorperthermostat_links_heating', name: 'L' },
                { entity: 'sensor.heizkorperthermostat_rechts_heating', name: 'R' },
              ],
              display: 'segments',
            },
          },
        ],
      },
      { entity: 'climate.arbeitszimmer', attribute: 'current_humidity' },
    ],
  });
  assert.deepEqual(m.issues, []);
  assert.equal(m.header.length, 2);
  assert.equal(m.header[0].kind, 'channel');
  assert.equal((<any>m.header[0]).channel.actuators.members[1].name, 'R');
  assert.equal((<any>m.header[1]).attribute, 'current_humidity');
  assert.deepEqual(
    [...watchedEntityIds(m)].sort(),
    ['climate.arbeitszimmer', 'sensor.heizkorperthermostat_links_heating', 'sensor.heizkorperthermostat_rechts_heating'],
  );
});

test('#240 signals: plain entity or { entity, icon } – mistakes are reported, the rest works', () => {
  const run = (signals: unknown) => normalizeRoomCardConfig({ type: 'custom:not-another-room-card', name: 'K', elements: [{ channels: [{ climate: 'climate.a' }], signals }] } as never);
  const el = (m: ReturnType<typeof run>) => m.elements[0] as { signals: string[]; signalIcons?: Record<string, string> };
  const ok = run(['binary_sensor.x', { entity: 'binary_sensor.y', icon: 'mdi:door-open' }, { entity: 'binary_sensor.z' }]);
  assert.deepEqual(el(ok).signals, ['binary_sensor.x', 'binary_sensor.y', 'binary_sensor.z']);
  assert.deepEqual(el(ok).signalIcons, { 'binary_sensor.y': 'mdi:door-open' });
  assert.deepEqual(ok.issues, []);
  const bad = run([{ icon: 'mdi:door-open' }, { entity: 'binary_sensor.y', icon: 5 }, 7]);
  assert.deepEqual(el(bad).signals, ['binary_sensor.y']);
  assert.equal(el(bad).signalIcons, undefined);
  assert.deepEqual(bad.issues.map((x) => `${x.path} ${x.key}`), ['elements[0].signals[0].entity config.invalid_entity', 'elements[0].signals[1].icon config.expected_text', 'elements[0].signals[2] config.invalid_entity']);
});

test('example: fridge with two climate channels and signals', () => {
  const m = normalizeRoomCardConfig({
    type: 'x',
    name: 'Küche',
    elements: [
      {
        name: 'Kühlschrank',
        channels: [{ climate: 'climate.kfn_kuhl' }, { climate: 'climate.kfn_gefrier' }],
        deviation_semantics: 'limit',
        tolerance: 1,
        signals: ['binary_sensor.kfn_tur'],
      },
    ],
  });
  assert.deepEqual(m.issues, []);
  const el = m.elements[0];
  assert.equal(el.kind, 'channels');
  assert.equal((<any>el).channels.length, 2);
  assert.equal((<any>el).semantics, 'limit');
  assert.equal((<any>el).tolerance, 1);
  assert.ok(watchedEntityIds(m).has('binary_sensor.kfn_tur'));
});

test('short forms: strings, actuator list; removed show_target gives a hint', () => {
  const m = normalizeRoomCardConfig({
    type: 'x',
    name: 'Wohnbereich',
    header: [
      { channels: [{ climate: 'climate.wohnzimmer', actuators: ['sensor.wz1', 'sensor.wz2', 'sensor.wz3'] }], show_target: false },
      'sensor.wandthermostat_humidity_4',
    ],
    elements: ['cover.vorhang'],
  });
  assert.deepEqual(
    m.issues.map((i) => i.path),
    ['header[0].show_target'],
  );
  assert.equal((<any>m.header[0]).channel.actuators.members.length, 3);
  assert.equal(m.header[1].kind, 'value');
  assert.equal(m.elements[0].kind, 'value');
});

test('recoverable problems become issues, valid parts stay', () => {
  const m = normalizeRoomCardConfig({
    type: 'x',
    name: 'Test',
    layout: 'spiral',
    header: ['not an entity', 'sensor.ok'],
    elements: [{ name: 'nothing' }, { group: [] }, { entity: 'light.a', priority: 9 }, { channels: [{}] }],
  });
  const keys = m.issues.map((i) => i.key);
  assert.ok(keys.includes('config.removed'));
  assert.ok(keys.includes('config.invalid_entity'));
  assert.ok(keys.includes('config.element_needs_kind'));
  assert.ok(keys.includes('config.priority_range'));
  assert.ok(keys.includes('config.channel_needs_source'));
  assert.equal(m.header.length, 1);
  assert.equal(m.elements.length, 1);
  assert.equal(m.elements[0].priority, 5);
});

test('v0.1.1 options: show_name, room_climate', async () => {
  const { normalizeRoomCardConfig } = await import('../src/core/config/normalize.js');
  const d = normalizeRoomCardConfig({ type: 'x', name: 'A', elements: ['cover.v'] });
  assert.equal(d.showName, true);
  assert.equal(d.elements[0].roomClimate, false);
  const m = normalizeRoomCardConfig({
    type: 'x', name: 'A', show_name: false,
    elements: [{ entity: 'cover.v', room_climate: true }, { entity: 'switch.x', room_climate: 'yes' }],
  });
  assert.equal(m.showName, false);
  assert.equal(m.elements[0].roomClimate, true);
  assert.equal(m.elements[1].roomClimate, false);
  assert.ok(m.issues.some((i) => i.path === 'elements[1].room_climate'));
});

test('v0.1.2 options: header_icons, header icon, outdoor', async () => {
  const { normalizeRoomCardConfig } = await import('../src/core/config/normalize.js');
  const d = normalizeRoomCardConfig({ type: 'x', name: 'A', header: [{ entity: 'sensor.t' }] });
  assert.equal(d.headerIcons, true);
  assert.equal(d.outdoor, undefined);
  assert.equal(d.header[0].icon, undefined);
  const m = normalizeRoomCardConfig({
    type: 'x', name: 'A', header_icons: false, outdoor: 'weather.home',
    header: [{ entity: 'sensor.t', icon: 'mdi:sofa' }, { entity: 'sensor.h', icon: false }, { channels: [{ climate: 'climate.wz' }], icon: 'mdi:fire' }],
  });
  assert.equal(m.headerIcons, false);
  assert.equal(m.outdoor, 'weather.home');
  assert.equal(m.header[0].icon, 'mdi:sofa');
  assert.equal(m.header[1].icon, false);
  assert.equal(m.header[2].icon, 'mdi:fire');
  assert.equal(normalizeRoomCardConfig({ type: 'x', name: 'A', outdoor: false }).outdoor, false);
  assert.ok(normalizeRoomCardConfig({ type: 'x', name: 'A', outdoor: 'nope' }).issues.some((i) => i.path === 'outdoor'));
});

test('scale: default 1, valid range 0.6 … 1.4', async () => {
  const { normalizeRoomCardConfig } = await import('../src/core/config/normalize.js');
  assert.equal(normalizeRoomCardConfig({ type: 'x', name: 'A' }).scale, 1);
  assert.equal(normalizeRoomCardConfig({ type: 'x', name: 'A', scale: 0.85 }).scale, 0.85);
  const bad = normalizeRoomCardConfig({ type: 'x', name: 'A', scale: 3 });
  assert.equal(bad.scale, 1);
  assert.ok(bad.issues.some((i) => i.path === 'scale'));
});

test('size: auto by default, s/m/l/xl (case-insensitive), invalid → issue', async () => {
  const { normalizeRoomCardConfig } = await import('../src/core/config/normalize.js');
  assert.equal(normalizeRoomCardConfig({ type: 'x', name: 'A' }).size, 'auto');
  assert.equal(normalizeRoomCardConfig({ type: 'x', name: 'A', size: 'XL' }).size, 'xl');
  const bad = normalizeRoomCardConfig({ type: 'x', name: 'A', size: 'huge' });
  assert.equal(bad.size, 'auto');
  assert.ok(bad.issues.some((i) => i.path === 'size'));
});

test('image_fit: contain by default, cover allowed', async () => {
  const { normalizeRoomCardConfig } = await import('../src/core/config/normalize.js');
  assert.equal(normalizeRoomCardConfig({ type: 'x', name: 'A' }).imageFit, 'contain');
  assert.equal(normalizeRoomCardConfig({ type: 'x', name: 'A', image_fit: 'cover' }).imageFit, 'cover');
  assert.ok(normalizeRoomCardConfig({ type: 'x', name: 'A', image_fit: 'zoom' }).issues.some((i) => i.path === 'image_fit'));
});

test('battery: single entity or list, watched', async () => {
  const { normalizeRoomCardConfig } = await import('../src/core/config/normalize.js');
  const { watchedEntityIds } = await import('../src/core/config/entities.js');
  assert.deepEqual(normalizeRoomCardConfig({ type: 'x', name: 'A' }).battery, []);
  const m = normalizeRoomCardConfig({ type: 'x', name: 'A', battery: 'binary_sensor.wth_battery' });
  assert.deepEqual(m.battery, ['binary_sensor.wth_battery']);
  assert.ok(watchedEntityIds(m).has('binary_sensor.wth_battery'));
  const l = normalizeRoomCardConfig({ type: 'x', name: 'A', battery: ['sensor.a_battery', 'nope'] });
  assert.deepEqual(l.battery, ['sensor.a_battery']);
  assert.ok(l.issues.some((i) => i.path === 'battery[1]'));
});

test('arc and shape: defaults, numbers or strings, invalid → issue', async () => {
  const base = { type: 'custom:not-another-room-card', name: 'X' };
  let m = normalizeRoomCardConfig(base);
  assert.equal(m.arc, 180);
  assert.equal(m.shape, 'card');
  m = normalizeRoomCardConfig({ ...base, arc: 270, shape: 'halo' });
  assert.equal(m.arc, 270);
  assert.equal(m.shape, 'halo');
  assert.equal(normalizeRoomCardConfig({ ...base, arc: '360' }).arc, 360);
  m = normalizeRoomCardConfig({ ...base, arc: 90 });
  assert.equal(m.arc, 180);
  assert.ok(m.issues.some((i) => i.path === 'arc'));
});

test('icon_off on elements', () => {
  const m = normalizeRoomCardConfig({ type: 'custom:not-another-room-card', name: 'X', elements: [{ entity: 'light.led', icon: 'mdi:led-on', icon_off: 'mdi:led-off' }] });
  assert.equal(m.elements[0].iconOff, 'mdi:led-off');
  assert.equal(m.elements[0].icon, 'mdi:led-on');
});

test('image_style: card and element, default photo', () => {
  const m = normalizeRoomCardConfig({ type: 'custom:not-another-room-card', name: 'X', image: '/local/a.png', image_style: 'icon', elements: [{ entity: 'sensor.a', image: '/local/b.png', image_style: 'mono' }, { entity: 'sensor.b', image: '/local/c.png' }] });
  assert.equal(m.imageStyle, 'icon');
  assert.equal((<any>m.elements[0]).imageStyle, 'mono');
  assert.equal((<any>m.elements[1]).imageStyle, undefined, 'element inherits the card style');
  assert.equal(normalizeRoomCardConfig({ type: 'x', name: 'Y' }).imageStyle, 'photo');
});

test('pulse on elements', () => {
  const m = normalizeRoomCardConfig({ type: 'x', name: 'Y', elements: [{ entity: 'vacuum.robo' }, { entity: 'switch.pump', pulse: true }, { entity: 'vacuum.b', pulse: false }] });
  assert.deepEqual(m.elements.map((e) => (<any>e).pulse), [undefined, true, false]);
});

test('details on elements: parsed and watched', async () => {
  const { watchedEntityIds } = await import('../src/core/config/entities.js');
  const m = normalizeRoomCardConfig({ type: 'x', name: 'Y', elements: ['sensor.a', { entity: 'sensor.ap_duty', details: ['binary_sensor.cloud', 'device_tracker.ap', 'bad id'] }] });
  assert.deepEqual((<any>m.elements[0]).details, []);
  assert.deepEqual((<any>m.elements[1]).details, ['binary_sensor.cloud', 'device_tracker.ap']);
  assert.ok(m.issues.some((i) => i.path === 'elements[1].details[2]'));
  const ids = watchedEntityIds(m);
  assert.ok(ids.has('binary_sensor.cloud') && ids.has('device_tracker.ap'));
});

test('actuators on elements', () => {
  const m = normalizeRoomCardConfig({ type: 'x', name: 'Y', elements: [{ entity: 'sensor.ctrl', actuators: ['sensor.v1', 'sensor.v2'] }, 'sensor.b'] });
  assert.deepEqual((<any>m.elements[0]).actuators, ['sensor.v1', 'sensor.v2']);
  assert.deepEqual((<any>m.elements[1]).actuators, []);
});

test('header details / tiles / controls, element states, colour rule on another entity', async () => {
  const { normalizeRoomCardConfig } = await import('../src/core/config/normalize.js');
  const { watchedEntityIds } = await import('../src/core/config/entities.js');
  const m = normalizeRoomCardConfig({
    name: 'Solarbank',
    header: [
      {
        entity: 'sensor.soc',
        color: { entity: 'sensor.mode', state: { charge: 'ok' } },
        details: [['sensor.in', 'sensor.out'], 'sensor.mode'],
        tiles: ['sensor.yield'],
        controls: ['select.mode', { entity: 'number.preset', when: { entity: 'select.mode', state: 'manual' } }],
      },
    ],
    elements: [{ entity: 'sensor.mode', states: { standby: { icon: 'mdi:sleep', name: 'Schlafmodus', color: 'neutral' } } }],
  });
  const h = m.header[0];
  assert.deepEqual((<any>h).details, [['sensor.in', 'sensor.out'], ['sensor.mode']]);
  assert.deepEqual((<any>h).tiles, ['sensor.yield']);
  assert.deepEqual((<any>h).controls, [{ entity: 'select.mode' }, { entity: 'number.preset', name: undefined, when: { entity: 'select.mode', states: ['manual'] } }]);
  assert.equal((<any>h).color.entity, 'sensor.mode');
  assert.deepEqual((<any>m.elements[0]).states.standby, { icon: 'mdi:sleep', name: 'Schlafmodus', color: 'neutral' });
  assert.equal(m.issues.length, 0);
  assert.ok(watchedEntityIds(m).has('sensor.mode'));
});

test('removed options (cleanup 12/2026) show a hint', () => {
  const m = normalizeRoomCardConfig({ type: 'x', name: 'A', layout: 'flow', remember_view: 'device', surface: 'glass', elements: [{ group: ['light.a'] }] });
  const removed = m.issues.filter((i) => i.key === 'config.removed').map((i) => i.path);
  assert.deepEqual(removed.sort(), ['elements[0].group', 'layout', 'remember_view', 'surface']);
  assert.equal(m.elements.length, 0);
});

test('tap_action / hold_action: HA action objects passed on, anything else is an issue', () => {
  const m = normalizeRoomCardConfig({
    type: 'x', name: 'A',
    header: [{ entity: 'sensor.t', tap_action: { action: 'navigate', navigation_path: '/energie' } }],
    elements: [{ entity: 'light.a', hold_action: { action: 'more-info' } }, { entity: 'light.b', tap_action: 'toggle' }],
  });
  assert.deepEqual((m.header[0] as any).tapAction, { action: 'navigate', navigation_path: '/energie' });
  assert.deepEqual((m.elements[0] as any).holdAction, { action: 'more-info' });
  assert.ok(m.issues.some((i) => i.path === 'elements[1].tap_action' && i.key === 'config.invalid_action'));
});

test('header outdoor shorthand: placeholder until resolved, invalid part reported', () => {
  const m = normalizeRoomCardConfig(<any>{ name: 'Terrace', header: [{ outdoor: 'temperature' }, { outdoor: 'humidity', name: 'Feuchte' }, { outdoor: 'wind' }] });
  assert.equal(m.header.length, 2);
  const [t, h] = <any[]>m.header;
  assert.equal(t.kind, 'value');
  assert.equal(t.outdoor, 'temperature');
  assert.equal(t.entity, 'outdoor.temperature');
  assert.equal(h.outdoor, 'humidity');
  assert.equal(h.name, 'Feuchte');
  assert.ok(m.issues.some((i: any) => i.path === 'header[2].outdoor'));
});

test('tiles: entity ids or objects with name, icon and value range', () => {
  const m = normalizeRoomCardConfig(<any>{ name: 'Meter', header: [{ entity: 'sensor.grid_power', tiles: ['sensor.yield', { entity: 'sensor.grid_import_kwh', name: 'Import', value: 'range' }, { entity: 'sensor.x', value: 'week' }] }] });
  const h = <any>m.header[0];
  assert.deepEqual(h.tiles, ['sensor.yield', 'sensor.grid_import_kwh', 'sensor.x']);
  assert.equal(h.tileLooks['sensor.grid_import_kwh'].value, 'range');
  assert.equal(h.tileLooks['sensor.grid_import_kwh'].name, 'Import');
  assert.equal(h.tileLooks['sensor.yield'], undefined);
  assert.ok(m.issues.some((i: any) => i.path === 'header[0].tiles[2].value'));
});

test('tiles: meter reading under the increase only on request (total)', () => {
  const m = normalizeRoomCardConfig(<any>{ name: 'Meter', header: [{ entity: 'sensor.grid_power', tiles: [{ entity: 'sensor.a', value: 'range' }, { entity: 'sensor.b', value: 'range', total: true }, { entity: 'sensor.c', total: 'yes' }] }] });
  const h = <any>m.header[0];
  assert.equal(h.tileLooks['sensor.a'].total, undefined);
  assert.equal(h.tileLooks['sensor.b'].total, true);
  assert.ok(m.issues.some((i: any) => i.path === 'header[0].tiles[2].total'));
});

test('header show: active – on later values, never on the first (#144)', () => {
  const m = normalizeRoomCardConfig({
    type: 'custom:not-another-room-card',
    name: 'Smart Meter',
    header: [
      { entity: 'sensor.bedarf', show: 'active' },
      { entity: 'sensor.bezug', show: 'active' },
      { entity: 'sensor.einspeisung', show: 'always' },
      { entity: 'sensor.x', show: 'problem' },
    ],
  });
  const v = m.header as Array<{ show?: string }>;
  assert.equal(v[0].show, undefined);
  assert.equal(v[1].show, 'active');
  assert.equal(v[2].show, undefined);
  assert.deepEqual(
    m.issues.map((i) => i.path),
    ['header[0].show', 'header[3].show'],
  );
});

test('halo: none by default, soft / theme on request (#114)', () => {
  const base = { type: 'x', name: 'Bad' };
  assert.equal(normalizeRoomCardConfig({ ...base, shape: 'halo' }).halo, 'none');
  assert.equal(normalizeRoomCardConfig({ ...base, shape: 'halo', halo: 'soft' }).halo, 'soft');
  assert.equal(normalizeRoomCardConfig({ ...base, shape: 'halo', halo: 'theme' }).halo, 'theme');
  assert.equal(normalizeRoomCardConfig({ ...base, shape: 'halo', halo: 'none' }).halo, 'none');
  const bad = normalizeRoomCardConfig({ ...base, shape: 'halo', halo: 'strong' });
  assert.equal(bad.halo, 'none');
  assert.deepEqual(bad.issues.map((i) => i.path), ['halo']);
});

test('glow: soft by default, theme / none on request (#152)', () => {
  const base = { type: 'x', name: 'Bad' };
  assert.equal(normalizeRoomCardConfig(base).glow, 'soft');
  assert.equal(normalizeRoomCardConfig({ ...base, glow: 'theme' }).glow, 'theme');
  assert.equal(normalizeRoomCardConfig({ ...base, glow: 'none' }).glow, 'none');
  const bad = normalizeRoomCardConfig({ ...base, glow: 'bright' });
  assert.equal(bad.glow, 'soft');
  assert.deepEqual(bad.issues.map((i) => i.path), ['glow']);
});

test('hints: all by default, a list or a single value, unknown values reported (#137)', () => {
  const base = { type: 'x', name: 'Bad' };
  // #210: health / update – the device card's line
  assert.deepEqual(normalizeRoomCardConfig(base).hints, ['comfort', 'mould', 'airing', 'pollen', 'air', 'weather', 'health', 'update']);
  assert.deepEqual(normalizeRoomCardConfig({ ...base, hints: ['health'] }).hints, ['health']);
  // #194: official warnings – one or a list
  assert.deepEqual(normalizeRoomCardConfig({ ...base, warnings: 'sensor.dwd_warnstufe' }).warnings, ['sensor.dwd_warnstufe']);
  assert.deepEqual(normalizeRoomCardConfig(base).warnings, []);
  assert.deepEqual(normalizeRoomCardConfig({ ...base, hints: ['airing', 'pollen'] }).hints, ['airing', 'pollen']);
  assert.deepEqual(normalizeRoomCardConfig({ ...base, hints: 'mould' }).hints, ['mould']);
  assert.deepEqual(normalizeRoomCardConfig({ ...base, hints: [] }).hints, []);
  const bad = normalizeRoomCardConfig({ ...base, hints: ['mould', 'schimmel'] });
  assert.deepEqual(bad.hints, ['mould']);
  assert.deepEqual(bad.issues.map((i) => i.path), ['hints[1]']);
  // #193: kind of room – auto by default, a hand-set comfort range is noted
  assert.equal(normalizeRoomCardConfig(base).roomType, 'auto');
  assert.equal(normalizeRoomCardConfig({ ...base, room_type: 'unheated' }).roomType, 'unheated');
  assert.equal(normalizeRoomCardConfig({ ...base, room_type: 'keller' }).roomType, 'auto');
  assert.equal(normalizeRoomCardConfig(base).comfortTempOwn, false);
  assert.equal(normalizeRoomCardConfig({ ...base, comfort_temp: [5, 18] }).comfortTempOwn, true);
});

test('pollen: ids or objects, levels default [2, 3] (#137)', () => {
  const base = { type: 'x', name: 'Bad' };
  const m = normalizeRoomCardConfig({ ...base, pollen: ['sensor.graeser', { entity: 'sensor.birke', name: 'Birke', icon: 'mdi:tree' }] });
  assert.deepEqual(m.pollen, [{ entity: 'sensor.graeser' }, { entity: 'sensor.birke', name: 'Birke', icon: 'mdi:tree' }]);
  assert.deepEqual(m.pollenLevels, [2, 3]);
  assert.deepEqual(normalizeRoomCardConfig({ ...base, pollen_levels: [4, 6] }).pollenLevels, [4, 6]);
  const bad = normalizeRoomCardConfig({ ...base, pollen_levels: [3, 2] });
  assert.deepEqual(bad.pollenLevels, [2, 3]);
  assert.deepEqual(bad.issues.map((i) => i.path), ['pollen_levels']);
});
