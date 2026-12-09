// Setpoint bar of the room-climate sheet: plus/minus with a display-only gradient bar (no drag – a scroll
// gesture on the phone must never change the target temperature).

/** soft transition from the comfort range (green) to amber, in K */
export const COMFORT_FADE = 1.5;

export interface SetpointScale {
  lo: number;
  hi: number;
  /** 0 … 100 % position of a value on the bar */
  pos: (v: number) => number;
  /** CSS gradient stops, green inside the comfort range, amber outside */
  gradient: (ok: string, warn: string) => string;
}

/**
 * Scale of the bar: 15–28 °C (the full 5–30 °C of a thermostat would make the comfort range tiny),
 * widened when the target or the actual value lies outside, but never beyond the device limits.
 */
export function setpointScale(min: number, max: number, comfort: [number, number], values: Array<number | undefined>): SetpointScale {
  const vs = values.filter((v): v is number => v !== undefined && Number.isFinite(v));
  const lo = Math.max(min, Math.min(15, comfort[0] - 3, ...vs.map((v) => Math.floor(v) - 1)));
  const hi = Math.min(max, Math.max(28, comfort[1] + 3, ...vs.map((v) => Math.ceil(v) + 1)));
  const span = hi - lo || 1;
  const pos = (v: number): number => Math.max(0, Math.min(100, ((v - lo) / span) * 100));
  const p = (v: number): string => `${pos(v).toFixed(1)}%`;
  const [cLo, cHi] = comfort;
  return {
    lo,
    hi,
    pos,
    gradient: (ok, warn) =>
      `linear-gradient(90deg, ${warn} 0%, ${warn} ${p(cLo - COMFORT_FADE)}, ${ok} ${p(cLo)}, ${ok} ${p(cHi)}, ${warn} ${p(cHi + COMFORT_FADE)}, ${warn} 100%)`,
  };
}
