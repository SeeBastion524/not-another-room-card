// Config schema v0.1 – raw YAML shapes (input) and the normalized model (output).
// Concept references: §6.5 header values, §7 element model, §8 view.

import type { SeasonSetting } from '../season.js';
import type { HeatingSystem } from '../trend.js';
import type { ColorRule } from '../color.js';
import type { TapSetting } from '../actions.js';

// ---------- raw input (what users write in YAML) ----------

export type RawMember = string | { entity: string; name?: string; color?: string };

/** how a picture is drawn: as it is, in quiet grey, or as a silhouette that looks like an icon */
export type ImageStyle = 'photo' | 'mono' | 'icon';

export interface RawActuators {
  group?: RawMember[];
  entity?: string;
  display?: string;
}

export interface RawChannel {
  climate?: string;
  current?: string;
  target?: string;
  name?: string;
  actuators?: string | RawMember[] | RawActuators;
}

export interface RawHeaderItem {
  /** shorthand: the card's outdoor source (outdoor sensor or weather) */
  outdoor?: string;
  entity?: string;
  attribute?: string;
  name?: string;
  target?: string;
  show_target?: boolean;
  channels?: RawChannel[];
  tolerance?: number;
  deviation_semantics?: string;
  color?: unknown;
  /** humidity values: also show absolute humidity (g/m³) in the room-climate sheet – true = computed, or a sensor entity */
  absolute_humidity?: boolean | string;
  /** icon before the value; false hides it (default: thermometer / humidity / entity icon) */
  icon?: string | boolean;
  /** parts of this value (PV inputs, circuits …): drawn as bands over time in its detail window */
  lanes?: RawMember[];
  /** title of the lanes chart (default: Breakdown) */
  lanes_title?: string;
  /** false: no chart of its own in the detail window (it is part of the lanes, or not needed) */
  chart?: boolean;
  tap_action?: unknown;
  hold_action?: unknown;
  /** further entities in its detail window – one chart each; a list inside the list shares one chart */
  details?: Array<string | string[]>;
  /** running totals (yield, savings …) as tiles at the top of its detail window, with the increase in the range */
  tiles?: Array<string | RawTile>;
  /** settings on the detail window's control tab; `when` shows one only while another entity has a state */
  controls?: Array<string | { entity: string; name?: string; when?: { entity: string; state: string | string[] } }>;
}

export interface RawElement {
  entity?: string;
  attribute?: string;
  name?: string;
  icon?: string;
  /** icon while the entity is off / closed / inactive */
  icon_off?: string;
  /** ask before toggling/running (second tap within 4 s confirms) – true or the question text */
  confirm?: boolean | string;
  /** unit when the entity reports none (e.g. HmIP duty cycle "%") */
  unit?: string;
  priority?: number;
  show?: string;
  group?: RawMember[];
  aggregate?: string;
  display?: string;
  channels?: RawChannel[];
  tolerance?: number;
  deviation_semantics?: string;
  signals?: string[];
  color?: unknown;
  show_state?: boolean;
  tap?: string;
  /** picture in the circle instead of the icon, e.g. /local/images/device.png */
  image?: string;
  /** photo (default) · mono · icon */
  image_style?: string;
  /** copper pulse while the element is active / working */
  pulse?: boolean;
  /** more entities of the same thing for its detail window (history, uptime) and its badge */
  details?: string[];
  /** valves / actuators of this device – shown as opening bands in its detail window */
  actuators?: string[];
  /** also part of the room-climate sheet (e.g. a curtain or window) */
  room_climate?: boolean;
  /** per state: own icon, text and colour (operating modes: { standby: { icon: mdi:sleep, name: Schlafmodus } }) */
  states?: Record<string, { icon?: string; name?: string; color?: string }>;
  tap_action?: unknown;
  hold_action?: unknown;
}

export interface RawRoomCardConfig {
  type: string;
  name?: string;
  area?: string;
  icon?: string;
  image?: string;
  layout?: string;
  surface?: string;
  view?: string;
  remember_view?: string;
  flip_animation?: string;
  show_name?: boolean;
  header_icons?: boolean;
  /** overall size of the content, 0.6 … 1.4 (1 = normal) */
  scale?: number;
  /** radial: how far the elements reach around the room icon – 180 (default), 270 or 360 degrees */
  arc?: number | string;
  /** card (default) or halo: round background that fades out into the dashboard (radial only) */
  shape?: string;
  /** density: auto (by width) or fixed s / m / l / xl */
  size?: string;
  /** battery entities shown next to the header values when low (e.g. the wall thermostat) */
  battery?: string | string[];
  /** a device silent for longer is flagged (hours, 0 = off, default 24) */
  stale_hours?: number;
  /** radial image: contain (default, whole picture, smaller) or cover (fills the circle, e.g. room photos) */
  image_fit?: string;
  /** photo (default) · mono (grey, quiet) · icon (silhouette in the icon colour) */
  image_style?: string;
  /** weather entity for outdoor values (mould risk, airing); false = none; default: found automatically */
  outdoor?: string | boolean;
  /** wall quality for the mould estimate: old · standard (default) · insulated */
  building?: string;
  /** or the temperature factor of the coldest wall spot directly, 0.5 … 0.95 */
  surface_factor?: number;
  /** heating season: auto (from the outdoor temperature) · heating · summer */
  season?: string;
  /** heating limit (daily mean outdoor °C), default from `building` */
  heating_limit?: number;
  /** radiator (default, judged over 1 h) · floor (floor heating, judged over 3 h) */
  heating_system?: string;
  /** override the regulation window, e.g. "90min", "2h" */
  regulation_window?: string | number;
  /** comfort range of the room temperature for the setpoint bar, default [20, 24] (EN 16798-1) */
  comfort_temp?: [number, number];
  /** setpoint not held for an hour within this time → fault (hours or "36h"), default 24, false = off */
  stuck_after?: number | string | false;
  /** window/door contacts that count as "open" for the regulation (window contacts on the card count anyway) */
  windows?: string[];
  /** presence / motion sensors of the room (those on the card count anyway); false = no hint */
  occupancy?: string[] | false;
  /** the connection entity of the card's device when HA has none of its own (e.g. a WLAN's "enabled" switch):
   *  uptime, unstable check, and while it is off the device's other entities may be unavailable */
  link?: string;
  /** extra uptime plots at the bottom of every detail window of the card, e.g. the internet via a WAN
   *  latency sensor: { entity, name } – a connection entity by its state, anything else by its availability */
  uptime?: Array<{ entity: string; name?: string }>;
  /** list the connected clients in the detail window of `entity` (a clients count): trackers whose
   *  `attribute` equals `value` (default: the card device's MAC, for ap_mac / sw_mac) */
  clients?: { entity?: string; attribute?: string; value?: string };
  /** order on the arc: priority (problems and important items on top, default) or sequence (left to right
   *  in the configured order, e.g. PV1 … PV4) */
  arrange?: string;
  /** start display until switched by tapping a room icon: details (all circles) or overview (only problems) */
  display?: string;
  icon_position?: string;
  header?: Array<string | RawHeaderItem>;
  elements?: Array<string | RawElement>;
}

// ---------- normalized model (what the card renders) ----------

export type View = 'values' | 'devices';
export type CardSize = 'auto' | 's' | 'm' | 'l' | 'xl';
export type ShowMode = 'always' | 'active' | 'problem';
export type Aggregate = 'mean' | 'median' | 'min' | 'max' | 'sum' | 'any' | 'all' | 'count_active';
export type GroupDisplay = 'segments' | 'aggregate' | 'split';
export type DeviationSemantics = 'comfort' | 'limit';

export interface MemberRef {
  entity: string;
  name?: string;
  /** band colour (lanes) */
  color?: string;
}

export interface Actuators {
  members: MemberRef[];
  display: GroupDisplay;
}

/** One actual/target pair (concept §7.3). Either `climate` or `current` is set. */
export interface Channel {
  climate?: string;
  current?: string;
  target?: string;
  name?: string;
  actuators?: Actuators;
}

export interface HeaderValue {
  kind: 'value';
  /** for `outdoor:` a placeholder until the source is found at runtime (shown as missing until then) */
  entity: string;
  /** `outdoor: temperature | humidity` – resolved from the card's outdoor source; outdoor values are never comfort-rated */
  outdoor?: OutdoorPart;
  attribute?: string;
  name?: string;
  target?: string;
  showTarget: boolean;
  color?: ColorRule;
  /** 'computed' = Magnus formula from room temperature + this value, string = sensor entity */
  absoluteHumidity?: 'computed' | string;
  icon?: string | false;
  /** parts of the value, shown as bands in the detail window */
  lanes?: MemberRef[];
  lanesTitle?: string;
  tapAction?: HaAction;
  holdAction?: HaAction;
  /** false: no chart of its own in the detail window */
  chart?: boolean;
  /** further charts in the detail window (inner arrays share one chart) */
  details?: string[][];
  tiles?: string[];
  /** per tile: own name/icon; `value: range` – the increase of a counter in the chosen range as the big number; `value: energy` – energy computed from a power sensor (W/kW) in the range */
  tileLooks?: Record<string, TileLook>;
  controls?: ControlRef[];
}

export interface TileLook {
  name?: string;
  icon?: string;
  value?: 'total' | 'range' | 'energy';
  /** `value: range`: also show the meter reading under the increase (off by default since 11.12.2026) */
  total?: boolean;
}

export interface RawTile {
  entity?: string;
  name?: string;
  icon?: string;
  value?: string;
  total?: unknown;
}

export interface ControlRef {
  entity: string;
  name?: string;
  when?: { entity: string; states: string[] };
}

export interface StateLook {
  icon?: string;
  name?: string;
  color?: string;
}

export interface HeaderChannel {
  kind: 'channel';
  channel: Channel;
  showTarget: boolean;
  tolerance?: number;
  semantics: DeviationSemantics;
  icon?: string | false;
}

export type OutdoorPart = 'temperature' | 'humidity';
/** placeholder entity of an unresolved `outdoor:` header value */
export const OUTDOOR_PLACEHOLDER: Record<OutdoorPart, string> = { temperature: 'outdoor.temperature', humidity: 'outdoor.humidity' };

export type HeaderItem = HeaderValue | HeaderChannel;

interface ElementBase {
  name?: string;
  icon?: string;
  iconOff?: string;
  /** question shown on the first tap; undefined = no confirmation */
  confirm?: string;
  unit?: string;
  priority: number;
  show: ShowMode;
  tap: TapSetting;
  roomClimate: boolean;
  /** HA standard actions (navigate, perform-action, url, more-info …) – run by HA instead of `tap` / the detail window */
  tapAction?: HaAction;
  holdAction?: HaAction;
}

/** an HA action object as written in YAML ({ action: navigate, navigation_path: … }) – passed to HA unchanged */
export type HaAction = Record<string, unknown> & { action: string };

export interface ValueElement extends ElementBase {
  kind: 'value';
  entity: string;
  attribute?: string;
  color?: ColorRule;
  /** show the (translated) state text next to the icon; default: domain-dependent */
  showState?: boolean;
  /** picture instead of the icon */
  image?: string;
  imageStyle?: ImageStyle;
  /** copper pulse while it works (default: on for vacuums and mowers while cleaning / mowing) */
  pulse?: boolean;
  /** more entities shown in its detail window and counted for its badge */
  details: string[];
  /** valves shown as opening bands in its detail window */
  actuators: string[];
  /** per state: icon, text, colour */
  states?: Record<string, StateLook>;
}

export interface ChannelsElement extends ElementBase {
  kind: 'channels';
  channels: Channel[];
  tolerance?: number;
  semantics: DeviationSemantics;
  signals: string[];
}

export type ElementModel = ValueElement | ChannelsElement;

/** A non-fatal configuration problem, shown on the card (key → i18n). */
export interface ConfigIssue {
  path: string;
  key: string;
  params?: Record<string, string | number>;
}

export interface RoomCardModel {
  name?: string;
  area?: string;
  icon?: string;
  image?: string;
  view: View;
  showName: boolean;
  headerIcons: boolean;
  scale: number;
  arc: 180 | 270 | 360;
  shape: 'card' | 'halo';
  size: CardSize;
  battery: string[];
  staleHours: number;
  imageFit: 'contain' | 'cover';
  imageStyle: ImageStyle;
  outdoor?: string | false;
  /** temperature factor fRsi of the coldest wall spot (from `building` / `surface_factor`) */
  surfaceFactor: number;
  season: SeasonSetting;
  /** daily mean outdoor °C below which heating is needed */
  heatingLimit: number;
  heatingSystem: HeatingSystem;
  /** window for judging the regulation (ms) */
  regulationWindow: number;
  comfortTemp: [number, number];
  /** ms, 0 = off */
  stuckAfter: number;
  windows: string[];
  occupancy: string[] | false;
  display: 'overview' | 'details';
  arrange: 'priority' | 'sequence';
  link?: string;
  clients?: { entity: string; attribute: string; value?: string };
  uptime: Array<{ entity: string; name?: string }>;
  header: HeaderItem[];
  elements: ElementModel[];
  issues: ConfigIssue[];
}

/** Thrown for configs the card cannot render at all (Lovelace shows its error card). */
export class FatalConfigError extends Error {
  constructor(public readonly key: string, message: string) {
    super(message);
    this.name = 'FatalConfigError';
  }
}
