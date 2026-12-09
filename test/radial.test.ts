import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arcAngles, centreOut, radialSlots, radialSplit } from '../src/core/radial.js';

test('arc angles: one at the top, few close together, many on the whole half circle', () => {
  assert.deepEqual(arcAngles(1), [270]);
  assert.deepEqual(arcAngles(3), [225, 270, 315]);
  assert.deepEqual(arcAngles(5), [180, 225, 270, 315, 360]);
  const seven = arcAngles(7);
  assert.equal(seven.length, 7);
  assert.equal(seven[0], 180);
  assert.equal(seven[6], 360);
});

test('centre-out: most important on top, then alternating', () => {
  assert.deepEqual(centreOut(5), [2, 1, 3, 0, 4]);
  assert.deepEqual(centreOut(1), [0]);
  assert.deepEqual(centreOut(4), [1, 2, 0, 3]);
});

test('slots: first item at the top centre, all inside the stage', () => {
  const s = radialSlots(5);
  assert.ok(Math.abs(s[0].x - 50) < 0.01);
  assert.equal(s[0].angle, 270);
  for (const p of s) assert.ok(p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100);
});

test('split: up to 7 on the arc, more → 6 + "+n"', () => {
  assert.deepEqual(radialSplit(5), { shown: 5, more: 0 });
  assert.deepEqual(radialSplit(7), { shown: 7, more: 0 });
  assert.deepEqual(radialSplit(9), { shown: 6, more: 3 });
  assert.deepEqual(radialSplit(5, 2), { shown: 1, more: 4 });
});

test('XL: half circle up to 7, then a growing ring with all items', async () => {
  const { xlStage, ringSlots } = await import('../src/core/radial.js');
  assert.equal(xlStage(7).ring, false);
  const s10 = xlStage(10);
  assert.equal(s10.ring, true);
  const s16 = xlStage(16);
  assert.ok(s16.r > s10.r, 'ring grows with more items');
  const slots = ringSlots(10, s10);
  assert.equal(slots.length, 10);
  assert.ok(Math.abs(slots[0].x - 50) < 0.01);
  assert.equal(slots[0].angle, 270);
  const angles = new Set(slots.map((p) => Math.round(p.angle)));
  assert.equal(angles.size, 10, 'no two items on the same spot');
  for (const p of slots) assert.ok(p.x > 0 && p.x < 100 && p.y > 0 && p.y < 100);
});

test('arcs 270°/360°: centred on top, wider spread, bottom stays free', async () => {
  const { arcAngles, radialSlots, arcStage, ARC_MAX, xlStage } = await import('../src/core/radial.js');
  // 180° unchanged
  assert.deepEqual(arcAngles(5, 180), [180, 225, 270, 315, 360]);
  // 270°: 7 items reach 135° … 405°, gap at the bottom
  const a7 = arcAngles(7, 270);
  assert.equal(a7[0], 135);
  assert.equal(a7[6], 405);
  assert.ok(arcAngles(9, 270).every((d, i, l) => i === 0 || d - l[i - 1] < 45), 'many items spread closer');
  // 360°: full ring, the bottom (90° / 450°) is never taken
  for (const n of [6, 8, 9, 10]) {
    const ang = arcAngles(n, 360).map((d) => ((d % 360) + 360) % 360);
    assert.ok(!ang.some((d) => Math.abs(d - 90) < 1), `n=${n}: nothing straight below the icon`);
    assert.equal(new Set(ang.map(Math.round)).size, n);
  }
  for (const arc of [270, 360] as const) {
    const st = arcStage(arc);
    // odd counts put the most important item exactly on top (even counts: the two nearest the top)
    assert.ok(Math.abs(radialSlots(9, arc)[0].x - 50) < 0.01 && radialSlots(9, arc)[0].angle === 270, 'most important on top');
    const s = radialSlots(ARC_MAX[arc], arc);
    for (const p of s) assert.ok(p.x > 0 && p.x < 100 && p.y > 0 && p.y < 100, `${arc}: inside the stage`);
    assert.ok(st.h > 214, 'taller stage');
    assert.ok(arcStage(arc, 3).h < st.h, 'few circles on top → no empty space below');
    assert.equal(xlStage(ARC_MAX[arc], arc).ring, false);
    assert.equal(xlStage(ARC_MAX[arc] + 3, arc).ring, true);
  }
});
