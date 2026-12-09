// Declarative colour rules (concept §5.4): state → steps (→ gradient later).
// Rules resolve to a semantic token or a CSS colour; tokens map to theme-aware CSS variables.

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

export function resolveColor(rule: ColorRule | undefined, state: string | undefined, numeric: number | undefined): string | undefined {
  if (!rule) return undefined;
  if (rule.state && state !== undefined && rule.state[state] !== undefined) return rule.state[state];
  if (rule.steps && numeric !== undefined) {
    let hit: string | undefined;
    for (const s of rule.steps) if (numeric >= s.from) hit = s.color;
    if (hit !== undefined) return hit;
  }
  return state !== undefined ? rule.default : undefined;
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
