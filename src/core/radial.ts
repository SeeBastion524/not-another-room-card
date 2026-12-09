// Radial layout geometry (concept §6.2, design canvas "Radial v2"): elements sit on the upper half circle
// around the room icon. Pure logic, unit-tested; positions are percentages of a fixed-ratio stage so the
// same numbers work at every card width (no resize JS).

/** stage: 320 × 214 (viewBox units), circle centre and radius */
export const STAGE = { w: 320, h: 214, cx: 160, cy: 140, r: 112 } as const;
/** up to this many items keep the normal size */
export const RADIAL_COMFORT = 5;
/** at most this many circles on the arc; more → the last one becomes "+n" */
export const RADIAL_MAX = 7;
/** narrow cards: this many circles (+n for the rest) */
export const RADIAL_NARROW = 2;

export interface Slot {
  /** centre of the circle in % of the stage */
  x: number;
  y: number;
  angle: number;
}

/** how far the elements reach around the room icon: half circle (default), three quarters, full circle */
export type Arc = 180 | 270 | 360;
export const ARCS: readonly Arc[] = [180, 270, 360];

/** circles that fit on an arc before "+n" is needed */
export const ARC_MAX: Record<Arc, number> = { 180: RADIAL_MAX, 270: 9, 360: 10 };
/** up to this many items keep 45° spacing and the normal size */
export const ARC_COMFORT: Record<Arc, number> = { 180: RADIAL_COMFORT, 270: 7, 360: 8 };

/**
 * Stage per arc. 270°/360° reach below the icon, so the stage grows with what is actually below it: the lowest
 * circle plus its label, at least room for the name under the icon (fixed ratio, positions in %).
 */
export function arcStage(arc: Arc, n: number = ARC_MAX[arc]): Stage {
  if (arc === 180) return { ...STAGE, ring: false };
  const r = 116;
  const cy = arc === 360 ? 148 : 140;
  const lowest = Math.max(0, ...arcAngles(n, arc).map((d) => Math.sin((d * Math.PI) / 180)));
  const h = Math.round(cy + Math.max(80, r * lowest + 48));
  return { w: 320, h, cx: 160, cy, r, ring: false };
}

/**
 * Angles for n items on an arc centred on 270° (top). Fewer items move together (45° apart); once the arc
 * is full they spread over it. A full circle (360°) leaves no gap: the last step closes the ring.
 */
export function arcAngles(n: number, arc: Arc = 180): number[] {
  if (n <= 0) return [];
  if (n === 1) return [270];
  const full = arc === 360;
  const fill = full ? 360 / n : arc / (n - 1);
  const step = Math.min(45, fill);
  const span = step * (n - 1);
  const start = 270 - span / 2;
  return Array.from({ length: n }, (_, i) => start + i * step);
}

/**
 * Slot order for a priority-sorted list: the most important item gets the top, then alternating
 * left / right outwards.
 */
export function centreOut(n: number): number[] {
  const order: number[] = [];
  const mid = (n - 1) / 2;
  const byDistance = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid) || a - b);
  for (const i of byDistance) order.push(i);
  return order;
}

/** positions for n circles, in priority order (index 0 = most important) */
export function radialSlots(n: number, arc: Arc = 180, st: Stage = arcStage(arc), sequence = false): Slot[] {
  const angles = arcAngles(n, arc);
  // sequence: left to right in the given order (PV1 … PV4); else the most important item on top
  const order = sequence ? Array.from({ length: n }, (_, i) => i) : centreOut(n);
  const slots: Slot[] = new Array(n);
  order.forEach((slotIndex, priorityIndex) => {
    const deg = angles[slotIndex];
    const a = (deg * Math.PI) / 180;
    slots[priorityIndex] = {
      x: ((st.cx + st.r * Math.cos(a)) / st.w) * 100,
      y: ((st.cy + st.r * Math.sin(a)) / st.h) * 100,
      angle: ((deg % 360) + 360) % 360,
    };
  });
  return slots;
}

/** how many items go on the arc and how many into "+n" */
export function radialSplit(total: number, max = RADIAL_MAX): { shown: number; more: number } {
  if (total <= max) return { shown: total, more: 0 };
  return { shown: max - 1, more: total - (max - 1) };
}

// ---------- XL: everything on the card, no "+n" ----------
/** minimum distance between circle centres on a ring (px of the stage) */
export const RING_SPACING = 82;

export interface Stage {
  w: number;
  h: number;
  cx: number;
  cy: number;
  r: number;
  ring: boolean;
}

/**
 * Stage for XL: up to RADIAL_MAX items on the half circle (standard stage), more on a full ring around the
 * room icon. The ring grows with the number of items so circles keep their spacing – the card gets taller.
 */
export function xlStage(n: number, arc: Arc = 180): Stage {
  if (n <= ARC_MAX[arc]) return arcStage(arc);
  const r = Math.max(STAGE.r, Math.ceil((n * RING_SPACING) / (2 * Math.PI)));
  const pad = 46; // half a circle + label
  const w = 2 * (r + pad);
  const h = 2 * r + pad + 70; // label below the lowest circle
  return { w, h, cx: w / 2, cy: r + pad - 6, r, ring: true };
}

/** positions for n items on a full ring, most important at the top, then alternating left / right */
export function ringSlots(n: number, st: Stage): Slot[] {
  const step = 360 / n;
  const slots: Slot[] = [];
  for (let i = 0; i < n; i++) {
    // 0 → top, 1 → right of top, 2 → left of top, 3 → further right …
    const k = Math.ceil(i / 2) * (i % 2 === 1 ? 1 : -1);
    const angle = 270 + k * step;
    const a = (angle * Math.PI) / 180;
    slots.push({ x: ((st.cx + st.r * Math.cos(a)) / st.w) * 100, y: ((st.cy + st.r * Math.sin(a)) / st.h) * 100, angle: ((angle % 360) + 360) % 360 });
  }
  return slots;
}
