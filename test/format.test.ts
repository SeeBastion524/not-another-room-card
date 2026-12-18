import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitValueUnit, tempUnit } from '../src/core/format.js';

test('header values: number first, unit split off (#145)', () => {
  assert.deepEqual(splitValueUnit('366 W'), { value: '366', unit: 'W' });
  assert.deepEqual(splitValueUnit('2.440 W'), { value: '2.440', unit: 'W' });
  assert.deepEqual(splitValueUnit('58 %'), { value: '58', unit: '%' });
  assert.deepEqual(splitValueUnit('58%'), { value: '58', unit: '%' });
  assert.deepEqual(splitValueUnit('20,1 °C'), { value: '20,1', unit: '°C' });
  assert.deepEqual(splitValueUnit('−5,3 °C'), { value: '−5,3', unit: '°C' });
  assert.deepEqual(splitValueUnit('0,0 Mbit/s'), { value: '0,0', unit: 'Mbit/s' });
  assert.deepEqual(splitValueUnit('1.234,5 kWh'), { value: '1.234,5', unit: 'kWh' });
  assert.deepEqual(splitValueUnit('412 ppm'), { value: '412', unit: 'ppm' });
});

test('header values: texts without a trailing unit stay whole', () => {
  assert.deepEqual(splitValueUnit('Laden'), { value: 'Laden' });
  assert.deepEqual(splitValueUnit('Stufe 3'), { value: 'Stufe 3' });
  assert.deepEqual(splitValueUnit('–'), { value: '–' });
  assert.deepEqual(splitValueUnit('12'), { value: '12' });
});

test('temperature unit from HA, °C as fallback', () => {
  assert.equal(tempUnit(<any>{ config: { unit_system: { temperature: '°F' } } }), '°F');
  assert.equal(tempUnit(<any>{}), '°C');
});

test('missing attribute → "–", never "undefined" (#166)', async () => {
  const { formatAttribute } = await import('../src/core/format.js');
  const hass: any = { formatEntityAttributeValue: (_s: any, a: string) => String(_s.attributes[a]) };
  const s: any = { entity_id: 'device_tracker.x', state: 'home', attributes: { ip: '198.51.100.2', empty: '' } };
  assert.equal(formatAttribute(hass, s, 'ip'), '198.51.100.2');
  assert.equal(formatAttribute(hass, s, 'mac'), '–');
  assert.equal(formatAttribute(hass, s, 'empty'), '–');
  assert.equal(formatAttribute({} as any, s, 'mac'), '–');
});
