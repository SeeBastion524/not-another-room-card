import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roomCardForm, deviceCardForm, flat, type FormField } from '../src/editor/form.js';
import { normalizeRoomCardConfig } from '../src/core/config/normalize.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';


test('editor form: every field and option has a German and English text', () => {
  for (const form of [roomCardForm(), deviceCardForm()]) {
    for (const f of flat(form.schema)) {
      assert.ok(de[`editor.field.${f.name}`] && en[`editor.field.${f.name}`], `label ${f.name}`);
      const opts = (f.selector?.select as { options?: Array<{ value: string }> } | undefined)?.options ?? [];
      for (const o of opts) assert.ok(de[`editor.opt.${f.name}.${o.value}`] && en[`editor.opt.${f.name}.${o.value}`], `option ${f.name}.${o.value}`);
    }
  }
});

test('editor form: every dropdown value is a valid configuration', () => {
  for (const f of flat(roomCardForm().schema)) {
    const opts = (f.selector?.select as { options?: Array<{ value: string }> } | undefined)?.options ?? [];
    for (const o of opts) {
      const m = normalizeRoomCardConfig({ type: 'x', name: 'A', [f.name]: o.value });
      assert.deepEqual(m.issues, [], `${f.name}: ${o.value}`);
    }
  }
});

test('fields the form leaves empty mean "not set"', () => {
  const m = normalizeRoomCardConfig({ type: 'x', name: 'A', area: '', outdoor: '', link: null, image: '' });
  assert.deepEqual(m.issues, []);
  assert.equal(m.area, undefined);
  assert.equal(m.link, undefined);
});

test('editor defaults are the card defaults (the form shows what the card does)', async () => {
  const { FORM_DEFAULTS } = await import('../src/editor/form.js');
  const m = normalizeRoomCardConfig({ type: 'x', name: 'A' });
  const d = FORM_DEFAULTS as Record<string, unknown>;
  assert.equal(m.shape, d.shape);
  assert.equal(String(m.arc), d.arc);
  assert.equal(m.size, d.size);
  assert.equal(m.scale, d.scale);
  assert.equal(m.display, d.display);
  assert.equal(m.arrange, d.arrange);
  assert.equal(m.showName, d.show_name);
  assert.equal(m.headerIcons, d.header_icons);
  assert.equal(m.imageFit, d.image_fit);
  assert.equal(m.imageStyle, d.image_style);
  assert.equal(m.heatingSystem, d.heating_system);
  assert.equal(m.season, d.season);
  assert.equal(normalizeRoomCardConfig({ type: 'x', name: 'A', building: d.building }).surfaceFactor, m.surfaceFactor);
});

test('list items: every field and option has a German and English text', async () => {
  const { headerItemForm, elementForm, yamlItemForm } = await import('../src/editor/form.js');
  for (const form of [headerItemForm(), elementForm(), yamlItemForm()]) {
    for (const f of flat(form.schema)) {
      assert.ok(de[`editor.field.${f.name}`] && en[`editor.field.${f.name}`], `label ${f.name}`);
      const opts = (f.selector?.select as { options?: Array<{ value: string }> } | undefined)?.options ?? [];
      for (const o of opts) assert.ok(de[`editor.opt.${f.name}.${o.value}`] && en[`editor.opt.${f.name}.${o.value}`], `option ${f.name}.${o.value}`);
    }
  }
});

test('list items: element defaults are the card defaults, dropdown values valid', async () => {
  const { elementForm } = await import('../src/editor/form.js');
  const form = elementForm();
  const el = normalizeRoomCardConfig({ type: 'x', name: 'A', elements: [{ entity: 'light.a' }] }).elements[0] as unknown as Record<string, unknown>;
  assert.equal(el.show, form.defaults.show);
  assert.equal(el.priority, form.defaults.priority);
  assert.equal(el.tap, form.defaults.tap);
  for (const f of flat(form.schema)) {
    const opts = (f.selector?.select as { options?: Array<{ value: string }> } | undefined)?.options ?? [];
    for (const o of opts) {
      const v = o.value === 'true' ? true : o.value === 'false' ? false : o.value;
      if (o.value === 'auto' && (f.name === 'show_state' || f.name === 'pulse')) continue;
      const m = normalizeRoomCardConfig({ type: 'x', name: 'A', elements: [{ entity: 'light.a', [f.name]: v }] });
      assert.deepEqual(m.issues, [], `${f.name}: ${o.value}`);
    }
  }
});

test('list items: a form change keeps unknown keys, drops defaults and cleared fields', async () => {
  const { elementForm, itemData, itemFrom } = await import('../src/editor/form.js');
  const form = elementForm();
  const old = { entity: 'light.a', name: 'Licht', states: { on: { color: 'ok' } }, custom_thing: 1, show_state: false };
  const data = itemData(old, form);
  assert.equal(data.show_state, 'false');
  assert.equal(data.priority, 3);
  const next = itemFrom(old, { ...data, name: '', priority: 3, pulse: 'true', show: 'problem' }, form);
  assert.deepEqual(next, { entity: 'light.a', states: { on: { color: 'ok' } }, custom_thing: 1, show_state: false, pulse: true, show: 'problem' });
});

test('every field has a help line in German and English (where it sits, or general)', async () => {
  const { headerItemForm, elementForm, yamlItemForm } = await import('../src/editor/form.js');
  // the device card asks its own scope first, then the card's (#225: its `link` means the device's connection)
  const has = (d: Record<string, string>, scope: string, name: string): boolean =>
    !!((scope === 'device' ? d[`editor.help.device.${name}`] ?? d[`editor.help.card.${name}`] : d[`editor.help.${scope}.${name}`]) ?? d[`editor.help.${name}`]);
  const forms: Array<[string, FormField[]]> = [
    ['card', roomCardForm().schema],
    ['device', deviceCardForm().schema],
    ['header', headerItemForm().schema],
    ['element', elementForm().schema],
    ['item', yamlItemForm().schema],
  ];
  for (const [scope, schema] of forms) {
    for (const f of flat(schema)) {
      assert.ok(has(de, scope, f.name), `de help ${scope}.${f.name}`);
      assert.ok(has(en, scope, f.name), `en help ${scope}.${f.name}`);
    }
  }
});

test('card form: no hint ticked stays "none" (hints: []), all ticked is the default and left out', async () => {
  const { cardFrom, roomCardForm } = await import('../src/editor/form.js');
  const schema = roomCardForm().schema;
  assert.deepEqual(cardFrom({ type: 'x', hints: ['mould'] }, { hints: [] }, schema), { type: 'x', hints: [] });
  assert.deepEqual(cardFrom({ type: 'x', hints: [] }, { hints: ['comfort', 'mould', 'airing', 'pollen', 'air', 'weather', 'health', 'update'] }, schema), { type: 'x' });
  assert.deepEqual(cardFrom({ type: 'x' }, { hints: ['pollen'], arc: '270', name: '' }, schema), { type: 'x', hints: ['pollen'], arc: 270 });
});

// ---------- #225: the editor is the way in, YAML is everything ----------

/** options the editor leaves to YAML on purpose (#225) – a new option must land in a form or here */
const YAML_ONLY: Record<string, string[]> = {
  RawRoomCardConfig: [
    'type', 'header', 'elements', // edited as lists below the form
    'comfort_temp', 'heating_limit', 'regulation_window', 'stuck_after', 'stale_hours', 'view', 'link', 'uptime', 'clients',
    'layout', 'icon_position', 'surface', 'surface_factor', 'flip_animation', 'remember_view', 'pollen_levels', 'grid_options', 'card_mod',
  ],
  RawHeaderItem: ['channels', 'tolerance', 'deviation_semantics', 'outdoor'],
  RawElement: ['channels', 'tolerance', 'deviation_semantics', 'signals', 'aggregate', 'group', 'display'],
};

test('#225 every option is in a form or knowingly YAML-only', async () => {
  const { readFileSync } = await import('node:fs');
  const { headerItemForm, elementForm } = await import('../src/editor/form.js');
  const types = readFileSync(new URL('../../src/core/config/types.ts', import.meta.url).pathname, 'utf8');
  const keysOf = (iface: string): string[] => {
    const body = new RegExp(`export interface ${iface}\\b[^{]*\\{([\\s\\S]*?)\\n\\}`).exec(types)?.[1] ?? '';
    return [...body.matchAll(/^ {2}([a-z_]+)\??:/gm)].map((m) => m[1]);
  };
  const fieldsOf = (schema: FormField[]): Set<string> => new Set(flat(schema).map((f) => f.name));
  const forms: Record<string, Set<string>> = {
    // the room card's form – its `link` (the room's network switch) is YAML; the device card's `link` is a field
    RawRoomCardConfig: fieldsOf(roomCardForm().schema),
    RawHeaderItem: fieldsOf(headerItemForm().schema),
    RawElement: fieldsOf(elementForm().schema),
  };
  for (const [iface, inForm] of Object.entries(forms)) {
    const keys = keysOf(iface);
    assert.ok(keys.length > 5, `${iface} read`);
    for (const k of keys) assert.ok(inForm.has(k) || YAML_ONLY[iface].includes(k), `${iface}.${k}: neither a form field nor in YAML_ONLY`);
    for (const k of YAML_ONLY[iface]) assert.ok(!inForm.has(k), `${iface}.${k}: listed as YAML-only but in a form`);
  }
});

test('#225 round trip: every fixture card through the editor – nothing lost, only explicit defaults left out', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const { FORM_DEFAULTS, cardFrom, itemFrom, itemData, headerItemForm, elementForm, isObj } = await import('../src/editor/form.js');
  const dir = new URL('../../test-ui/fixtures/', import.meta.url).pathname;
  type Obj = Record<string, unknown>;
  const withoutDefaults = (o: Obj, defaults: Obj): Obj =>
    Object.fromEntries(Object.entries(o).filter(([k, v]) => !(k in defaults && String(defaults[k]) === String(v))));
  let cards = 0;
  let items = 0;
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    for (const cfg of (JSON.parse(readFileSync(dir + f, 'utf8')).cards ?? []) as Obj[]) {
      cards++;
      const device = String(cfg.type ?? '').includes('device');
      const schema = (device ? deviceCardForm() : roomCardForm()).schema;
      const formFields = new Set(flat(schema).map((x) => x.name));
      const data: Obj = { ...FORM_DEFAULTS, ...cfg };
      if (data.arc !== undefined) data.arc = String(data.arc);
      const expected = withoutDefaults(cfg, Object.fromEntries(Object.entries(FORM_DEFAULTS).filter(([k]) => formFields.has(k))));
      assert.deepEqual(cardFrom(cfg, data, schema), expected, `${f}: ${String(cfg.name ?? cfg.entity)}`);
      // a name changed in the form: that and nothing else
      assert.deepEqual(cardFrom(cfg, { ...data, name: 'Neu' }, schema), { ...expected, name: 'Neu' });
      for (const key of ['header', 'elements'] as const) {
        for (const item of (Array.isArray(cfg[key]) ? cfg[key] : []) as unknown[]) {
          if (isObj(item) && (item.channels !== undefined || item.entity === undefined)) continue; // edited as YAML
          if (!isObj(item) && typeof item !== 'string') continue;
          items++;
          const form = key === 'header' ? headerItemForm() : elementForm();
          const obj: Obj = typeof item === 'string' ? { entity: item } : item;
          assert.deepEqual(itemFrom(obj, itemData(obj, form), form), withoutDefaults(obj, form.defaults), `${f} ${key}: ${JSON.stringify(item)}`);
        }
      }
    }
  }
  assert.ok(cards > 50 && items > 100, `${cards} cards, ${items} items`);
});

test('#225 absolute humidity: a switch in the header form – a sensor of its own stays until the switch is touched', async () => {
  const { itemFrom, itemData, headerItemForm } = await import('../src/editor/form.js');
  const form = headerItemForm();
  const own = { entity: 'sensor.rh', absolute_humidity: 'sensor.ah' };
  assert.deepEqual(itemFrom(own, itemData(own, form), form), own);
  assert.deepEqual(itemFrom({ entity: 'sensor.rh' }, { ...itemData({ entity: 'sensor.rh' }, form), absolute_humidity: true }, form), { entity: 'sensor.rh', absolute_humidity: true });
  assert.deepEqual(itemFrom(own, { ...itemData(own, form), absolute_humidity: false }, form), { entity: 'sensor.rh' });
  assert.deepEqual(normalizeRoomCardConfig({ type: 'x', name: 'A', header: [{ entity: 'sensor.rh', absolute_humidity: true }] }).issues, []);
});
