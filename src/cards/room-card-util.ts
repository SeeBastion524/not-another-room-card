// Module-level helpers of the room card (shared by its layers).
import { html, type TemplateResult } from 'lit';
import type { ColorRule } from '../core/color.js';
import { splitValueUnit } from '../core/format.js';
import type { TapAction } from '../core/actions.js';
import type { SheetRequest } from '../sheet/types.js';

/** from here a room counts as hot in summer (orientation value 26 °C, ASR A3.5 for workplaces) */
/** after closing a window the room may stay below its setpoint this long without amber */
export const WINDOW_GRACE_MS = 30 * 60_000;

/** devices that pulse while they are out working */
export const WORKING_DOMAINS = new Set(['vacuum', 'lawn_mower']);
export const WORKING_STATES = new Set(['cleaning', 'returning', 'mowing']);

/** "Heizkörperthermostat Links" / "Heizkörperthermostat Rechts" → "Links" / "Rechts" (leading words all share) */
export function stripCommon(names: string[]): string[] {
  const words = names.map((n) => n.split(' '));
  let k = 0;
  while (words.length > 1 && words.every((w) => w.length > k + 1 && w[k] === words[0][k])) k++;
  return k ? words.map((w) => w.slice(k).join(' ')) : names;
}

/** link off on purpose (WLAN disabled): the device's other entities may be unavailable – "off", not "offline" */
export const LINK_OFF = new Set(['off']);

export const SAFETY_COLOR: ColorRule = { state: { on: 'crit' } };

export const LINK_ICONS = { reach: 'mdi:access-point-network', cloud: 'mdi:cloud-outline', wlan: 'mdi:wifi', net: 'mdi:lan-connect', active: 'mdi:power' } as const;

export const ROOM_CARD_TAG = 'not-another-room-card';

/** Domains whose state is worth reading as text ("Zu", "Verriegelt") rather than icon only. */
/** header values: the number first, every unit (W, %, °C, Mbit/s …) small and quiet behind it */
export function splitUnit(text: string): TemplateResult | string {
  const { value, unit } = splitValueUnit(text);
  return unit ? html`${value}<span class="unit">${unit}</span>` : text;
}

export const STATE_TEXT_DOMAINS = new Set(['cover', 'lock', 'vacuum', 'alarm_control_panel', 'valve']);

/** What a tap/long-press on a part of the card does. */
export interface PressTarget {
  entity: string;
  tap: TapAction;
  /** ask first: the first tap arms (shows this text), a second tap within 4 s runs */
  confirm?: string;
  request: () => SheetRequest;
  /** HA standard actions (navigate, perform-action, url …) – HA's own handler runs them */
  tapAction?: Record<string, unknown>;
  holdAction?: Record<string, unknown>;
}

export const LONG_PRESS_MS = 500;
export const FLIP_MS = 650;

export interface Status {
  active: boolean;
  problem: boolean;
  /** the circle's own yellow or red – a "+n" that hides it takes the colour (#240) */
  tone?: 'warn' | 'crit';
  /** a problem that keeps its place: a door open for a moment must not move the circles (#240) */
  still?: boolean;
}

/** why a circle has no value: not reachable, paused by hand, switched off on purpose */
export type Outage = 'offline' | 'paused' | 'dormant';

