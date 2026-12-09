import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reachHistory, isStuck } from '../src/core/stuck.js';

const H = 3600_000;
const now = 100 * H;
const DAY = 24 * H;

test('stuck: never held for an hour in 24 h → stuck', () => {
  const cur = [{ t: now - DAY - H, v: 19.5 }, { t: now - 10 * H, v: 20.0 }];
  const tgt = [{ t: now - DAY - H, v: 21 }];
  const r = reachHistory(cur, tgt, 'heat', 0.5, now);
  assert.equal(r.held, false);
  assert.equal(r.lastAt, undefined);
  assert.equal(isStuck(r, now, DAY), true);
});

test('stuck: night setback reached for two hours → not stuck, last reached known', () => {
  const tgt = [{ t: now - DAY - H, v: 21 }, { t: now - 8 * H, v: 18 }, { t: now - 4 * H, v: 21 }];
  const cur = [{ t: now - DAY - H, v: 19.8 }];
  const r = reachHistory(cur, tgt, 'heat', 0.5, now);
  assert.equal(r.held, true);
  assert.equal(r.lastAt, now - 4 * H);
  assert.equal(isStuck(r, now, DAY), false);
});

test('stuck: a short touch (20 min) does not count, too little data is not stuck', () => {
  const tgt = [{ t: now - DAY - H, v: 21 }];
  const cur = [{ t: now - DAY - H, v: 19.8 }, { t: now - 5 * H, v: 20.6 }, { t: now - 5 * H + 20 * 60_000, v: 20.2 }];
  const r = reachHistory(cur, tgt, 'heat', 0.5, now);
  assert.equal(r.held, false);
  assert.equal(r.lastAt, now - 5 * H + 20 * 60_000);
  assert.equal(isStuck(r, now, DAY), true);
  const fresh = reachHistory([{ t: now - 3 * H, v: 19 }], tgt, 'heat', 0.5, now);
  assert.equal(isStuck(fresh, now, DAY), false);
});

test('stuck: cooling mirrored', () => {
  const tgt = [{ t: now - DAY - H, v: 24 }];
  const hot = reachHistory([{ t: now - DAY - H, v: 26 }], tgt, 'cool', 0.5, now);
  assert.equal(isStuck(hot, now, DAY), true);
  const ok = reachHistory([{ t: now - DAY - H, v: 26 }, { t: now - 6 * H, v: 24.2 }], tgt, 'cool', 0.5, now);
  assert.equal(ok.held, true);
});
