// Tap = primary action per domain, long-press = detail sheet (concept §9.1/9.2).

export type TapAction = 'toggle' | 'control' | 'history' | 'run' | 'more-info' | 'none';
export type TapSetting = 'auto' | TapAction;

/** domains that switch on a tap (and get an on/off row in the detail window) */
export const TOGGLE = new Set(['light', 'switch', 'fan', 'input_boolean', 'siren', 'humidifier']);
const CONTROL = new Set(['cover', 'climate', 'water_heater', 'valve', 'lock', 'number', 'input_number', 'image']);
const RUN = new Set(['script', 'scene', 'button', 'input_button']);
const HISTORY = new Set(['sensor', 'binary_sensor', 'weather', 'device_tracker', 'person']);

export function domainOf(entityId: string): string {
  return entityId.slice(0, entityId.indexOf('.'));
}

/** Default tap action for an entity, overridable per element with `tap:`. */
export function primaryAction(entityId: string, setting: TapSetting = 'auto'): TapAction {
  if (setting !== 'auto') return setting;
  const d = domainOf(entityId);
  if (TOGGLE.has(d)) return 'toggle';
  if (CONTROL.has(d)) return 'control';
  if (RUN.has(d)) return 'run';
  if (HISTORY.has(d)) return 'history';
  return 'more-info';
}

/** Service call for toggle/run actions. */
export function serviceFor(entityId: string, action: 'toggle' | 'run'): { domain: string; service: string } {
  const d = domainOf(entityId);
  if (action === 'toggle') return { domain: d === 'light' || d === 'switch' || d === 'fan' ? d : 'homeassistant', service: 'toggle' };
  if (d === 'script') return { domain: 'script', service: 'turn_on' };
  if (d === 'scene') return { domain: 'scene', service: 'turn_on' };
  return { domain: d, service: 'press' };
}

/** Clamp and step a setpoint like HA's own controls do. */
export function stepTarget(current: number, delta: number, min = -Infinity, max = Infinity, step = 0.5): number {
  const raw = current + delta * step;
  const snapped = Math.round(raw / step) * step;
  return Math.min(max, Math.max(min, Number(snapped.toFixed(4))));
}
