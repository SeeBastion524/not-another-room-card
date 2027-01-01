// Icons for entities in sheets and device lists: own icon, registry icon, else by device class / domain.
import type { HomeAssistant } from './types.js';
import { domainOf } from './actions.js';

const BY_CLASS: Record<string, string> = {
  temperature: 'mdi:thermometer',
  humidity: 'mdi:water-percent',
  power: 'mdi:flash',
  energy: 'mdi:lightning-bolt',
  battery: 'mdi:battery',
  carbon_dioxide: 'mdi:molecule-co2',
  illuminance: 'mdi:brightness-5',
  door: 'mdi:door',
  window: 'mdi:window-closed-variant',
  opening: 'mdi:square-rounded-outline',
  motion: 'mdi:motion-sensor',
  occupancy: 'mdi:home-account',
  curtain: 'mdi:curtains',
  blind: 'mdi:blinds',
  shutter: 'mdi:window-shutter',
  problem: 'mdi:alert-circle-outline',
};

const BY_DOMAIN: Record<string, string> = {
  climate: 'mdi:thermostat',
  cover: 'mdi:window-shutter',
  light: 'mdi:lightbulb-outline',
  switch: 'mdi:toggle-switch-variant-off',
  fan: 'mdi:fan',
  binary_sensor: 'mdi:radiobox-blank',
  lock: 'mdi:lock-outline',
  media_player: 'mdi:speaker',
  vacuum: 'mdi:robot-vacuum',
  weather: 'mdi:weather-partly-cloudy',
};

/** detectors: at rest, triggered – the red card, circle and badge say the rest (#255) */
const DETECTORS: Record<string, [string, string]> = {
  smoke: ['mdi:smoke-detector-variant', 'mdi:smoke-detector-variant'],
  carbon_monoxide: ['mdi:molecule-co', 'mdi:molecule-co'],
  gas: ['mdi:gas-cylinder', 'mdi:gas-cylinder'],
  moisture: ['mdi:water-off-outline', 'mdi:water-alert'],
  safety: ['mdi:shield-check-outline', 'mdi:shield-alert-outline'],
};

/** icons that follow the state (open/closed, on/off) – used when the entity has no own icon */
function stateIcon(domain: string, dc: string | undefined, state: string | undefined): string | undefined {
  const on = state === 'on' || state === 'open' || state === 'opening' || state === 'unlocked';
  if (domain === 'cover') {
    if (dc === 'curtain') return on ? 'mdi:curtains' : 'mdi:curtains-closed';
    if (dc === 'blind') return on ? 'mdi:blinds-open' : 'mdi:blinds';
    if (dc === 'garage') return on ? 'mdi:garage-open' : 'mdi:garage';
    if (dc === 'window') return on ? 'mdi:window-open' : 'mdi:window-closed';
    return on ? 'mdi:window-shutter-open' : 'mdi:window-shutter';
  }
  if (domain === 'light') return on ? 'mdi:lightbulb' : 'mdi:lightbulb-outline';
  if (domain === 'switch' || domain === 'input_boolean') return on ? 'mdi:toggle-switch-variant' : 'mdi:toggle-switch-variant-off';
  if (domain === 'fan') return on ? 'mdi:fan' : 'mdi:fan-off';
  if (domain === 'lock') return on ? 'mdi:lock-open-variant-outline' : 'mdi:lock-outline';
  if (domain === 'binary_sensor') {
    if (dc === 'door') return on ? 'mdi:door-open' : 'mdi:door-closed';
    if (dc === 'window') return on ? 'mdi:window-open-variant' : 'mdi:window-closed-variant';
    if (dc === 'garage_door') return on ? 'mdi:garage-open' : 'mdi:garage';
    if (dc === 'motion' || dc === 'occupancy' || dc === 'presence') return on ? 'mdi:motion-sensor' : 'mdi:motion-sensor-off';
    if (dc === 'battery') return on ? 'mdi:battery-alert-variant-outline' : 'mdi:battery-outline';
    if (dc === 'problem') return on ? 'mdi:alert-circle' : 'mdi:check-circle-outline';
    return DETECTORS[dc ?? '']?.[on ? 1 : 0] ?? (on ? 'mdi:checkbox-marked-circle' : 'mdi:radiobox-blank');
  }
  return undefined;
}

/**
 * Icon for an entity without relying on HA's lazily loaded <ha-state-icon> (not defined on a freshly
 * started wall panel): own icon, registry icon, state-following icon, device class, domain.
 */
export function entityIcon(hass: HomeAssistant, entity: string, attribute?: string): string {
  if (attribute) {
    if (/humid/.test(attribute)) return 'mdi:water-percent';
    if (/temp/.test(attribute)) return 'mdi:thermometer';
  }
  const s = hass.states[entity];
  const own = (s?.attributes.icon as string | undefined) ?? hass.entities?.[entity]?.icon ?? undefined;
  if (own) return own;
  const dc = s?.attributes.device_class as string | undefined;
  const st = stateIcon(domainOf(entity), dc, s?.state);
  if (st) return st;
  if (dc && BY_CLASS[dc]) return BY_CLASS[dc];
  return BY_DOMAIN[domainOf(entity)] ?? 'mdi:chart-line';
}

/** hvac mode → icon */
export const HVAC_ICONS: Record<string, string> = {
  auto: 'mdi:thermostat-auto',
  heat: 'mdi:fire',
  cool: 'mdi:snowflake',
  heat_cool: 'mdi:sun-snowflake-variant',
  dry: 'mdi:water-percent',
  fan_only: 'mdi:fan',
  off: 'mdi:power',
};

/** preset → icon (common names; anything else gets a neutral dot) */
export function presetIcon(preset: string): string {
  const p = preset.toLowerCase();
  if (p.includes('eco')) return 'mdi:leaf';
  if (p.includes('boost')) return 'mdi:rocket-launch-outline';
  if (p.includes('comfort')) return 'mdi:sofa-outline';
  if (p.includes('away') || p.includes('vacation')) return 'mdi:home-export-outline';
  if (p.includes('sleep') || p.includes('night')) return 'mdi:weather-night';
  if (p.includes('home')) return 'mdi:home-outline';
  if (p.includes('party')) return 'mdi:party-popper';
  return 'mdi:circle-medium';
}
