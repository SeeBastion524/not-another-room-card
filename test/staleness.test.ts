import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maxGap, learnedLimit, LEARN_CAP_MS } from '../src/core/staleness.js';

const H = 3600_000;
test('learned limit: never shorter than the base, 2× the longest gap, capped, needs enough points', () => {
  assert.equal(maxGap([5]), undefined);
  assert.equal(maxGap([0, 3 * H, 4 * H]), 3 * H);
  const frequent = Array.from({ length: 100 }, (_, i) => i * 0.1 * H);
  assert.equal(learnedLimit(frequent, 24 * H), 24 * H);
  const door = [0, 30, 60, 62, 90, 140, 150].map((h) => h * H); // longest gap 50 h
  assert.equal(learnedLimit(door, 24 * H), 100 * H);
  const rare = [0, 70, 140, 141, 142, 160].map((h) => h * H);
  assert.equal(learnedLimit(rare, 24 * H), 140 * H);
  const huge = [0, 1, 2, 3, 4, 200].map((h) => h * H);
  assert.equal(learnedLimit(huge, 24 * H), LEARN_CAP_MS);
  assert.equal(learnedLimit([0, 100 * H], 24 * H), 24 * H, 'too few points → base');
});
