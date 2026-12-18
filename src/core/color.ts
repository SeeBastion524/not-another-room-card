// Declarative colour rules (concept §5.4): state → steps (→ gradient later).
// Rules resolve to a semantic token or a CSS colour; tokens map to theme-aware CSS variables.
import type { Reason } from './reason.js';

export const COLOR_TOKENS = ['neutral', 'active', 'ok', 'info', 'warn', 'crit', 'cold', 'warm', 'sun'] as const;
export type ColorToken = (typeof COLOR_TOKENS)[number];

export interface ColorStep {
  from: number;
  color: string;
}

export interface ColorRule {
  /** exact state → colour, e.g. { open: active, closed: neutral } */
  state?: Record<string, string>;
  /** numeric thresholds, ascending; the last step whose `from` ≤ value wins */
  steps?: ColorStep[];
  /** colour for every other state (e.g. everything but "connected" is a warning) */
  default?: string;
  /** judge another entity's state (battery level lit while the operating mode charges) */
  entity?: string;
}

const CSS_COLOR = /^(#[0-9a-f]{3,8}|(rgb|rgba|hsl|hsla)\([^()]*\)|var\(--[a-z0-9-]+\))$/i;

export function isColorToken(value: string): value is ColorToken {
  return (COLOR_TOKENS as readonly string[]).includes(value);
}

export function isValidColor(value: unknown): value is string {
  return typeof value === 'string' && (isColorToken(value) || CSS_COLOR.test(value.trim()));
}

/** Token → CSS variable (themes can override --arc-color-*), raw CSS colours pass through. */
export function colorToCss(color: string): string {
  return isColorToken(color) ? `var(--arc-color-${color})` : color;
}

/** which part of a rule gave the colour – the sentence behind a yellow or red (C1, #181) */
export interface ColorMatch {
  color: string;
  /** `state`: exact state · `step`: threshold `from` reached · `default`: every other state */
  how: 'state' | 'step' | 'default';
  from?: number;
  /** step: the next threshold above (the colour holds up to it) */
  to?: number;
  /** step: no threshold below – "below {to}" says it better than "from {from}" */
  lowest?: boolean;
}

export function explainColor(rule: ColorRule | undefined, state: string | undefined, numeric: number | undefined): ColorMatch | undefined {
  if (!rule) return undefined;
  if (rule.state && state !== undefined && rule.state[state] !== undefined) return { color: rule.state[state], how: 'state' };
  if (rule.steps && numeric !== undefined) {
    let hit: ColorStep | undefined;
    for (const s of rule.steps) if (numeric >= s.from) hit = s;
    if (hit !== undefined) {
      const h = hit;
      const above = rule.steps.filter((s) => s.from > h.from).map((s) => s.from);
      const to = above.length ? Math.min(...above) : undefined;
      const lowest = !rule.steps.some((s) => s.from < h.from);
      return { color: h.color, how: 'step', from: h.from, ...(to !== undefined ? { to } : {}), ...(lowest ? { lowest } : {}) };
    }
  }
  return state !== undefined && rule.default !== undefined ? { color: rule.default, how: 'default' } : undefined;
}

/**
 * The sentence behind a yellow or red from a rule (C1): the user's own rule (`rule.color`) or the built-in duty-cycle
 * budget (`duty.*`). Other colours (green, sun yellow, copper …) are information and get none – undefined.
 */
export function colorReason(
  m: ColorMatch | undefined,
  o: { entity: string; state?: string; value?: number; unit?: string; source?: string; duty?: boolean },
): Reason | undefined {
  if (!m || (m.color !== 'warn' && m.color !== 'crit')) return undefined;
  if (o.duty) return { code: `duty.${m.color}`, severity: m.color, entity: o.entity, values: { percent: o.value ?? 0 } };
  const values: Record<string, number | string> = { how: m.how };
  if (m.from !== undefined) values.from = m.from;
  if (m.to !== undefined) values.to = m.to;
  if (m.lowest) values.lowest = 1;
  if (o.value !== undefined) values.value = o.value;
  if (o.unit) values.unit = o.unit;
  if (o.state !== undefined) values.state = o.state;
  if (o.source) values.source = o.source;
  return { code: 'rule.color', severity: m.color, entity: o.entity, values };
}

export function resolveColor(rule: ColorRule | undefined, state: string | undefined, numeric: number | undefined): string | undefined {
  return explainColor(rule, state, numeric)?.color;
}

/**
 * Duty cycle of an 868 MHz radio (Homematic IP access point …): the share of the legal airtime budget
 * (1 % per hour, ETSI EN 300 220) already used. From 80 % commands are delayed, at 100 % it must stop sending.
 */
export const DUTY_WARN = 80;
export const DUTY_STOP = 100;
export const DUTY_COLOR: ColorRule = { steps: [{ from: 0, color: 'ok' }, { from: DUTY_WARN, color: 'warn' }, { from: DUTY_STOP, color: 'crit' }] };

export function isDutyCycle(entity: string, attribute?: string): boolean {
  return /duty_?cycle/i.test(attribute ?? entity);
}
