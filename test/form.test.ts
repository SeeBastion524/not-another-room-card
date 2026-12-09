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
  assert.equal(m.stuckAfter, (d.stuck_after as number) * 3_600_000);
  assert.equal(m.staleHours, d.stale_hours);
  assert.equal(m.view, d.view);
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
  const has = (d: Record<string, string>, scope: string, name: string): boolean => !!(d[`editor.help.${scope}.${name}`] ?? d[`editor.help.${name}`]);
  const forms: Array<[string, FormField[]]> = [
    ['card', roomCardForm().schema],
    ['card', deviceCardForm().schema],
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
