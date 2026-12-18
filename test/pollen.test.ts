import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pollenLevel, pollenTop, stripAffixes } from '../src/core/pollen.js';

test('pollen level: the higher of today and tomorrow', () => {
  assert.equal(pollenLevel('1', 2.5), 2.5);
  assert.equal(pollenLevel('2', undefined), 2);
  assert.equal(pollenLevel('unknown', '1.5'), 1.5);
  assert.equal(pollenLevel('', null), undefined);
});

test('pollen top: nothing below amber; amber from 2, red at 3; all kinds with the highest level', () => {
  assert.equal(pollenTop([{ entity: 'a', level: 1.5 }, { entity: 'b', level: 0 }]), undefined);
  assert.deepEqual(pollenTop([{ entity: 'a', level: 2 }, { entity: 'b', level: 1 }]), { level: 2, tone: 'warn', entities: ['a'] });
  assert.deepEqual(pollenTop([{ entity: 'a', level: 2.5 }, { entity: 'b', level: 2.5 }, { entity: 'c', level: 2 }]), { level: 2.5, tone: 'warn', entities: ['a', 'b'] });
  assert.deepEqual(pollenTop([{ entity: 'a', level: 3 }, { entity: 'b' }]), { level: 3, tone: 'crit', entities: ['a'] });
  assert.equal(pollenTop([{ entity: 'a' }]), undefined);
});

test('pollen top: own levels', () => {
  assert.deepEqual(pollenTop([{ entity: 'a', level: 4 }], [4, 6]), { level: 4, tone: 'warn', entities: ['a'] });
});

test('short names: shared words at the start and end are dropped', () => {
  assert.deepEqual(stripAffixes(['Pollenflug Gefahrenindex Gräser 50', 'Pollenflug Gefahrenindex Birke 50']), ['Gräser', 'Birke']);
  assert.deepEqual(stripAffixes(['Pollen Gräser', 'Pollen Roggen']), ['Gräser', 'Roggen']);
  assert.deepEqual(stripAffixes(['Gräser']), ['Gräser']);
  assert.deepEqual(stripAffixes(['A B', 'A B']), ['B', 'B']);
});
