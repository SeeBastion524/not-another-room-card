import type { TemplateResult } from 'lit';
import type { Reason } from '../core/reason.js';
import type { DeviceHealth } from '../core/health.js';

export type Facet = 'control' | 'history' | 'messages';

export interface ControlSpec {
  kind: 'climate' | 'cover' | 'toggle' | 'number' | 'image' | 'select';
  entity: string;
  label?: string;
  /** only shown while this entity has one of these states (load preset only in manual mode) */
  when?: { entity: string; states: string[] };
  /** the room's setpoint as a number (channel `target:`) – locked while a window is open, like a thermostat (#236) */
  setpoint?: boolean;
}

export interface SeriesSpec {
  entity: string;
  attribute?: string;
  label: string;
  /** current/line share the value axis, target is a dashed step line, lane = own 0–100 % band, timeline = on/off bars,
   *  tile = running total at the top (value + increase in the range) */
  role: 'current' | 'target' | 'line' | 'lane' | 'timeline' | 'uptime' | 'tile';
  /** series with the same group share one value panel (e.g. fridge zone vs. freezer zone get separate panels) */
  group?: number;
  /** long name for tooltips (labels stay short) */
  fullName?: string;
  /** temperature series: drop implausible sentinel values */
  temperature?: boolean;
  /** panel title (defaults to the label) */
  title?: string;
  /** unit for axis and reading line ('°' for temperatures, '%' for humidity …) */
  unit?: string;
  /** drawn on the panel's secondary (right) axis, dashed – e.g. absolute humidity next to relative humidity */
  secondary?: boolean;
  /** tile: `range` shows the increase in the chosen range as the big number, the counter small below */
  tileValue?: 'total' | 'range' | 'energy';
  /** `value: range`: meter reading small under the increase */
  tileTotal?: boolean;
  /** multiply every value (history and live) – e.g. 0.001 to show a mg/m³ sensor in g/m³ */
  factor?: number;
  /** own line colour (CSS), e.g. charging sun yellow / discharging copper */
  color?: string;
  /** mdi icon for card/tile headers */
  icon?: string;
  /** draw the recommended humidity range (UBA 40–60 %) behind this series */
  comfort?: boolean;
  /** recommended range behind this series (e.g. fridge 4–7 °C), with its legend label */
  band?: { lo: number; hi: number; label: string };
  /** limits of a budget (duty cycle): amber band from `warn`, red line at `stop`; the axis always reaches `stop` */
  limits?: { warn: number; stop: number; warnLabel: string; stopLabel: string };
  /** one explanatory line under the chart (readable on touch screens, no tooltip needed) */
  hint?: string;
  /** keep this title (configured extra uptime), no uniform renaming */
  fixedTitle?: boolean;
  /** legend text for "up" (default: connected / reachable) */
  upLabel?: string;
  /** uptime from the entity's own availability (unavailable = outage) instead of its state */
  reach?: boolean;
  /** uptime: the device is paused (or its network switched off) right now – its running outage is grey (C2) */
  paused?: boolean;
  /** lane of a header value's parts (PV inputs, balance) – not a valve: own scale per unit, values in the row */
  part?: boolean;
  /** timelines of a mode entity: colour and name per state (from the element's `states`) */
  states?: Record<string, { color?: string; name?: string }>;
  /** computed series instead of a stored one */
  derive?: { kind: 'abs_humidity'; temp: SourceRef; rh: SourceRef };
}

export interface SourceRef {
  entity: string;
  attribute?: string;
}

export interface SheetRequest {
  title: string;
  subtitle?: string;
  facet: Facet;
  controls: ControlSpec[];
  series: SeriesSpec[];
  /** all entities shown in this element – listed under Devices with copy buttons */
  entities: string[];
  /** connected clients to list (resolved by the card) */
  clients?: { attribute: string; value: string };
  /** comfort range of the room temperature (setpoint bar), °C */
  comfortTemp?: [number, number];
  /** room climate: big dial for the first climate control, tiles (fridges etc. get compact rows) */
  dial?: boolean;
  /** device footer: show this device on the card's back side (key = device id or entity id) */
  onDevice?: (key: string) => void;
  /** opened from the incident card (#234): a tap on a device opens its window – there is no back side to flip to */
  ownWindows?: boolean;
  /** … the window of this device: with a link to its page */
  page?: string;
  /** … from a list: the way back to it */
  back?: () => void;
  /** … or the whole card (its badge): alone in the window, just a button to close it */
  content?: HTMLElement;
  /** … the list itself, instead of control, history and messages */
  list?: () => TemplateResult;
  /** the history starts with this range (hours) */
  hours?: number;
  /** card's stale limit in hours (device footer) */
  staleHours?: number;
  /** the card's own device health for these entities – footer and back side say the same (#207) */
  health?: (entities: string[]) => DeviceHealth[];
  /** the names given in the card – the detail window's messages use the card's words (#221) */
  names?: ReadonlyMap<string, string>;
  /** window contacts of the room (#221) */
  windows?: number;
  /** … and which: one of them open locks the room's setpoint (#236) */
  windowIds?: string[];
  /** room icon for the header tile */
  icon?: string;
  /** small status pill next to the title, e.g. "heizt" */
  status?: { text: string; icon: string; tone: 'warm' | 'cold' | 'neutral' };
  /** what the card says about this window (traffic light, own colour rules, deviation …) – with the device reasons of
   *  `entities` it makes the line on top and the messages tab (C1) */
  reasons?: Reason[];
  /** why the temperature icon on the card is green / amber / red (touch screens have no tooltips) */
  regulation?: { tone: 'ok' | 'warn' | 'crit'; text: string };
  /** room-climate interpretation: comfort, dew point, mould risk, airing (needs temperature + humidity) */
  climate?: {
    temp: SourceRef;
    rh: SourceRef;
    outdoor?: string | false;
    surfaceFactor?: number;
    /** room without heating (cellar, garage): never red, practical tips instead of a fault */
    unheated?: boolean;
    /** summer airing advice with its figures (#137) */
    airing?: string;
    /** a window of the room is open: airing advice turns into "falling" or "close it" (#199) */
    windowOpen?: boolean;
  };
}
