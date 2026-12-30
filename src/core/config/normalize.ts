// Turns raw YAML into the normalized RoomCardModel.
// Principles: explicit over automatic, never throw for recoverable problems –
// collect them as issues so the card can still render what is valid.
import { BUILDING_FACTOR } from '../comfort.js';
import { HEATING_LIMIT } from '../season.js';
import { HEATING_SYSTEMS, parseWindow, type HeatingSystem } from '../trend.js';
import {
  FatalConfigError,
  OUTDOOR_PLACEHOLDER,
  type Actuators,
  type Channel,
  type ConfigIssue,
  type ControlRef,
  type HaAction,
  type DeviationSemantics,
  type ElementModel,
  type GroupDisplay,
  type HeaderItem,
  type RawTile,
  type TileLook,
  type MemberRef,
  type RawActuators,
  type RawChannel,
  type RawElement,
  type RawHeaderItem,
  type RawMember,
  type RoomCardModel,
  type ShowMode,
  type StateLook,
  HINTS,
  ROOM_TYPES,
  type Hint,
} from './types.js';
import { isValidColor, type ColorRule, type ColorStep } from '../color.js';

const ENTITY_ID = /^[a-z_]+\.[a-z0-9_]+$/;

/** options that were removed (cleanup 12/2026): a visible hint instead of silently ignoring them */
const REMOVED = ['layout', 'icon_position', 'remember_view', 'flip_animation', 'surface'] as const;
const VIEWS = ['values', 'devices'] as const;
const SIZES = ['auto', 's', 'm', 'l', 'xl'] as const;
const IMAGE_FITS = ['contain', 'cover'] as const;
const SHAPES = ['card', 'halo'] as const;
const HALOS = ['soft', 'theme', 'none'] as const;
const BUILDINGS = ['old', 'standard', 'insulated'] as const;
const SEASONS = ['auto', 'heating', 'summer'] as const;
const HEATING_SYSTEM_NAMES = ['radiator', 'floor'] as const;
const IMAGE_STYLES = ['photo', 'mono', 'icon'] as const;
const ARC_VALUES = ['180', '270', '360'] as const;
const SHOW = ['always', 'active', 'problem'] as const;
const HEADER_SHOW = ['always', 'active'] as const;
const DISPLAYS = ['segments', 'aggregate', 'split'] as const;
const SEMANTICS = ['comfort', 'limit'] as const;
const TAPS = ['auto', 'toggle', 'control', 'history', 'run', 'more-info', 'none'] as const;

class Ctx {
  issues: ConfigIssue[] = [];
  add(path: string, key: string, params?: Record<string, string | number>): void {
    this.issues.push({ path, key, params });
  }
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function entityId(ctx: Ctx, path: string, value: unknown): string | undefined {
  if (typeof value !== 'string' || !ENTITY_ID.test(value.trim())) {
    ctx.add(path, 'config.invalid_entity', { value: String(value) });
    return undefined;
  }
  return value.trim();
}

function oneOf<T extends string>(
  ctx: Ctx,
  path: string,
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  if (value === undefined) return fallback;
  if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) return value as T;
  ctx.add(path, 'config.invalid_option', { value: String(value), allowed: allowed.join(', ') });
  return fallback;
}

function optString(ctx: Ctx, path: string, value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'string') return value.trim();
  ctx.add(path, 'config.expected_text');
  return undefined;
}

function optBool(ctx: Ctx, path: string, value: unknown, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  if (typeof value === 'boolean') return value;
  ctx.add(path, 'config.expected_bool');
  return fallback;
}

function optNumber(ctx: Ctx, path: string, value: unknown): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  ctx.add(path, 'config.expected_number');
  return undefined;
}

function priority(ctx: Ctx, path: string, value: unknown): number {
  const n = optNumber(ctx, path, value);
  if (n === undefined) return 3;
  if (n < 1 || n > 5) {
    ctx.add(path, 'config.priority_range');
    return Math.min(5, Math.max(1, Math.round(n)));
  }
  return Math.round(n);
}

function list(ctx: Ctx, path: string, value: unknown): unknown[] {
  if (value === undefined) return [];
  if (Array.isArray(value)) return value;
  ctx.add(path, 'config.expected_list');
  return [];
}

function members(ctx: Ctx, path: string, raw: unknown): MemberRef[] {
  const out: MemberRef[] = [];
  list(ctx, path, raw).forEach((m: unknown, i) => {
    const p = `${path}[${i}]`;
    const rm = m as RawMember;
    if (typeof rm === 'string') {
      const id = entityId(ctx, p, rm);
      if (id) out.push({ entity: id });
    } else if (isObject(rm)) {
      const id = entityId(ctx, `${p}.entity`, rm.entity);
      if (id) {
        const ref: MemberRef = { entity: id, name: optString(ctx, `${p}.name`, rm.name) };
        if (rm.color !== undefined) {
          if (isValidColor(rm.color)) ref.color = rm.color.trim();
          else ctx.add(`${p}.color`, 'config.invalid_color', { value: String(rm.color) });
        }
        out.push(ref);
      }
    } else {
      ctx.add(p, 'config.invalid_member');
    }
  });
  return out;
}

function actuators(ctx: Ctx, path: string, raw: unknown): Actuators | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw === 'string' || Array.isArray(raw)) {
    const m = members(ctx, path, typeof raw === 'string' ? [raw] : raw);
    return m.length ? { members: m, display: 'segments' } : undefined;
  }
  if (isObject(raw)) {
    const ra = raw as RawActuators;
    const src = ra.group ?? (ra.entity !== undefined ? [ra.entity] : undefined);
    if (src === undefined) {
      ctx.add(path, 'config.actuators_empty');
      return undefined;
    }
    const m = members(ctx, `${path}.group`, src);
    const display = oneOf<GroupDisplay>(ctx, `${path}.display`, ra.display, DISPLAYS, 'segments');
    return m.length ? { members: m, display } : undefined;
  }
  ctx.add(path, 'config.invalid_actuators');
  return undefined;
}

function channel(ctx: Ctx, path: string, raw: unknown): Channel | undefined {
  if (!isObject(raw)) {
    ctx.add(path, 'config.invalid_channel');
    return undefined;
  }
  const rc = raw as RawChannel;
  const ch: Channel = { name: optString(ctx, `${path}.name`, rc.name) };
  if (rc.climate !== undefined) {
    ch.climate = entityId(ctx, `${path}.climate`, rc.climate);
    if (ch.climate && !ch.climate.startsWith('climate.')) ctx.add(`${path}.climate`, 'config.expected_climate');
  }
  if (rc.current !== undefined) ch.current = entityId(ctx, `${path}.current`, rc.current);
  if (rc.target !== undefined) ch.target = entityId(ctx, `${path}.target`, rc.target);
  if (!ch.climate && !ch.current) {
    ctx.add(path, 'config.channel_needs_source');
    return undefined;
  }
  ch.actuators = actuators(ctx, `${path}.actuators`, rc.actuators);
  return ch;
}

function channels(ctx: Ctx, path: string, raw: unknown): Channel[] {
  const out: Channel[] = [];
  list(ctx, path, raw).forEach((c, i) => {
    const ch = channel(ctx, `${path}[${i}]`, c);
    if (ch) out.push(ch);
  });
  if (raw !== undefined && out.length === 0) ctx.add(path, 'config.channels_empty');
  return out;
}

function colorRule(ctx: Ctx, path: string, raw: unknown): ColorRule | undefined {
  if (raw === undefined) return undefined;
  if (!isObject(raw)) {
    ctx.add(path, 'config.invalid_color_rule');
    return undefined;
  }
  const rule: ColorRule = {};
  if (raw.state !== undefined) {
    if (!isObject(raw.state)) ctx.add(`${path}.state`, 'config.invalid_color_rule');
    else {
      rule.state = {};
      for (const [k, v] of Object.entries(raw.state)) {
        if (isValidColor(v)) rule.state[k] = v.trim();
        else ctx.add(`${path}.state.${k}`, 'config.invalid_color', { value: String(v) });
      }
    }
  }
  if (raw.steps !== undefined) {
    const steps: ColorStep[] = [];
    list(ctx, `${path}.steps`, raw.steps).forEach((st, i) => {
      const p = `${path}.steps[${i}]`;
      if (!isObject(st) || typeof st.from !== 'number' || !isValidColor(st.color)) {
        ctx.add(p, 'config.invalid_color_step');
        return;
      }
      steps.push({ from: st.from, color: (st.color as string).trim() });
    });
    rule.steps = steps.sort((a, b) => a.from - b.from);
  }
  if (raw.default !== undefined) {
    if (isValidColor(raw.default)) rule.default = raw.default.trim();
    else ctx.add(`${path}.default`, 'config.invalid_color', { value: String(raw.default) });
  }
  if (raw.entity !== undefined) {
    const id = entityId(ctx, `${path}.entity`, raw.entity);
    if (id) rule.entity = id;
  }
  return rule.state || rule.steps || rule.default ? rule : undefined;
}

/** `tap_action` / `hold_action`: HA's own action objects, passed on unchanged (HA validates and runs them) */
function haAction(ctx: Ctx, path: string, raw: unknown): HaAction | undefined {
  if (raw === undefined) return undefined;
  if (isObject(raw) && typeof raw.action === 'string' && raw.action) return raw as HaAction;
  ctx.add(path, 'config.invalid_action');
  return undefined;
}

/** `details:` of a header value – an entity, or a list of entities sharing one chart */
function detailGroups(ctx: Ctx, path: string, raw: unknown): string[][] | undefined {
  if (raw === undefined) return undefined;
  return list(ctx, path, raw)
    .map((d, k) =>
      (Array.isArray(d) ? d : [d]).map((x, j) => entityId(ctx, Array.isArray(d) ? `${path}[${k}][${j}]` : `${path}[${k}]`, x)).filter((x): x is string => !!x),
    )
    .filter((g) => g.length > 0);
}

/** `controls:` – entity, or { entity, name?, when: { entity, state } } */
function controlRefs(ctx: Ctx, path: string, raw: unknown): ControlRef[] | undefined {
  if (raw === undefined) return undefined;
  const out: ControlRef[] = [];
  list(ctx, path, raw).forEach((c, k) => {
    const p = `${path}[${k}]`;
    if (typeof c === 'string') {
      const id = entityId(ctx, p, c);
      if (id) out.push({ entity: id });
      return;
    }
    if (!isObject(c)) return ctx.add(p, 'config.invalid_control');
    const id = entityId(ctx, `${p}.entity`, c.entity);
    if (!id) return;
    const ref: ControlRef = { entity: id, name: optString(ctx, `${p}.name`, c.name) };
    if (c.when !== undefined) {
      const w = c.when;
      const we = isObject(w) ? entityId(ctx, `${p}.when.entity`, w.entity) : undefined;
      const st = isObject(w) ? (Array.isArray(w.state) ? w.state : [w.state]).filter((x): x is string | number => typeof x === 'string' || typeof x === 'number').map(String) : [];
      if (we && st.length) ref.when = { entity: we, states: st };
      else ctx.add(`${p}.when`, 'config.invalid_control');
    }
    out.push(ref);
  });
  return out;
}

/** `states:` of an element – per state { icon, name, color } */
function stateLooks(ctx: Ctx, path: string, raw: unknown): Record<string, StateLook> | undefined {
  if (raw === undefined) return undefined;
  if (!isObject(raw)) {
    ctx.add(path, 'config.invalid_states');
    return undefined;
  }
  const out: Record<string, StateLook> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!isObject(v)) {
      ctx.add(`${path}.${k}`, 'config.invalid_states');
      continue;
    }
    const look: StateLook = { icon: optString(ctx, `${path}.${k}.icon`, v.icon), name: optString(ctx, `${path}.${k}.name`, v.name) };
    if (v.color !== undefined) {
      if (isValidColor(v.color)) look.color = v.color.trim();
      else ctx.add(`${path}.${k}.color`, 'config.invalid_color', { value: String(v.color) });
    }
    out[k] = look;
  }
  return out;
}

/** coldest wall spot: explicit factor wins, else by building state (default standard) */
function surfaceFactorOf(ctx: Ctx, building: unknown, factor: unknown): number {
  if (factor !== undefined) {
    if (typeof factor === 'number' && factor >= 0.5 && factor <= 0.95) return factor;
    ctx.add('surface_factor', 'config.invalid_surface_factor');
  }
  const b = oneOf(ctx, 'building', building, BUILDINGS, 'standard');
  return BUILDING_FACTOR[b];
}

/**
 * heating limit by building state (VDI 15 °C, old 16 °C, insulated 12 °C). An own `heating_limit` is kept as written
 * (`heatingLimitOwn`): it is in HA's unit, checked once that is known (`temperatureSettings()`, #202).
 */
function heatingLimitOf(building: unknown): number {
  const b = typeof building === 'string' && (BUILDINGS as readonly string[]).includes(building) ? (building as (typeof BUILDINGS)[number]) : 'standard';
  return HEATING_LIMIT[b];
}

/** clients list: { entity (the count whose sheet shows the list), attribute, value? } */
function clientsOf(ctx: Ctx, raw: unknown): RoomCardModel['clients'] {
  if (raw === undefined) return undefined;
  const r = raw as Record<string, unknown>;
  const entity = typeof r?.entity === 'string' ? entityId(ctx, 'clients.entity', r.entity) : undefined;
  if (!entity || typeof r.attribute !== 'string' || !r.attribute) {
    ctx.add('clients', 'config.invalid_clients');
    return undefined;
  }
  return { entity, attribute: r.attribute, ...(typeof r.value === 'string' && r.value ? { value: r.value } : {}) };
}

/** order on the arc: priority (default) or sequence */
function arrangeOf(ctx: Ctx, raw: unknown): 'priority' | 'sequence' {
  if (raw === 'sequence') return 'sequence';
  if (raw !== undefined && raw !== 'priority') ctx.add('arrange', 'config.invalid_arrange');
  return 'priority';
}

/** start display: details (default) or overview */
function displayOf(ctx: Ctx, raw: unknown): 'overview' | 'details' {
  if (raw === undefined || raw === 'details') return 'details';
  if (raw === 'overview') return 'overview';
  ctx.add('display', 'config.invalid_display');
  return 'details';
}

/** "erreicht Soll nicht": hours (number or "36h"), 1 … 168, default 24; false/0 = off */
function stuckAfterOf(ctx: Ctx, raw: unknown): number {
  if (raw === undefined) return 24 * 3_600_000;
  if (raw === false || raw === 0) return 0;
  const m = typeof raw === 'number' ? [String(raw), String(raw), 'h'] : typeof raw === 'string' ? /^\s*(\d+(?:[.,]\d+)?)\s*(h|min)?\s*$/i.exec(raw) : null;
  if (m) {
    const n = Number(m[1].replace(',', '.'));
    const ms = (m[2] ?? 'h').toLowerCase() === 'min' ? n * 60_000 : n * 3_600_000;
    if (ms >= 3_600_000 && ms <= 168 * 3_600_000) return ms;
  }
  ctx.add('stuck_after', 'config.invalid_stuck');
  return 24 * 3_600_000;
}

/**
 * comfort range of the room temperature: [lo, hi] as written (HA's unit, #202), default 20–24 °C (EN 16798-1, living
 * rooms, heating period). undefined = not set or not two rising numbers (then an issue).
 */
function comfortTempOf(ctx: Ctx, raw: unknown): [number, number] | undefined {
  if (raw === undefined) return undefined;
  if (Array.isArray(raw) && raw.length === 2) {
    const [lo, hi] = raw.map(Number);
    if (Number.isFinite(lo) && Number.isFinite(hi) && lo < hi) return [lo, hi];
  }
  ctx.add('comfort_temp', 'config.invalid_comfort');
  return undefined;
}

/** regulation window: explicit ("90min", "2h") or by heating system (radiator 1 h, floor 3 h) */
function windowOf(ctx: Ctx, raw: unknown, system: HeatingSystem): number {
  if (raw !== undefined) {
    const ms = parseWindow(raw);
    if (ms !== undefined) return ms;
    ctx.add('regulation_window', 'config.invalid_window');
  }
  return HEATING_SYSTEMS[system].windowMs;
}

/** pollen sensors (#137): entity ids or { entity, name, icon } */
function pollenOf(ctx: Ctx, raw: unknown): Array<{ entity: string; name?: string; icon?: string }> {
  const out: Array<{ entity: string; name?: string; icon?: string }> = [];
  list(ctx, 'pollen', raw).forEach((v, i) => {
    const p = `pollen[${i}]`;
    if (typeof v === 'string') {
      const id = entityId(ctx, p, v);
      if (id) out.push({ entity: id });
      return;
    }
    if (!isObject(v)) {
      ctx.add(p, 'config.invalid_entity', { value: String(v) });
      return;
    }
    const o = v as { entity?: unknown; name?: unknown; icon?: unknown };
    const id = entityId(ctx, `${p}.entity`, o.entity);
    if (id) out.push({ entity: id, name: optString(ctx, `${p}.name`, o.name), icon: optString(ctx, `${p}.icon`, o.icon) });
  });
  return out;
}

/** [amber, red] levels, default [2, 3] */
function pollenLevelsOf(ctx: Ctx, raw: unknown): [number, number] {
  if (raw === undefined) return [2, 3];
  if (Array.isArray(raw) && raw.length === 2 && raw.every((n) => typeof n === 'number' && Number.isFinite(n)) && raw[0] <= raw[1]) return [raw[0], raw[1]];
  ctx.add('pollen_levels', 'config.invalid_pollen_levels');
  return [2, 3];
}

/** hints under the header values (#137): all by default; a single string or a list */
function hintsOf(ctx: Ctx, raw: unknown): Hint[] {
  if (raw === undefined) return [...HINTS];
  const out: Hint[] = [];
  (typeof raw === 'string' ? [raw] : list(ctx, 'hints', raw)).forEach((v, i) => {
    if (typeof v === 'string' && (HINTS as readonly string[]).includes(v)) out.push(v as Hint);
    else ctx.add(`hints[${i}]`, 'config.invalid_option', { value: String(v), allowed: HINTS.join(', ') });
  });
  return out;
}

function headerItems(ctx: Ctx, raw: unknown): HeaderItem[] {
  const out: HeaderItem[] = [];
  list(ctx, 'header', raw).forEach((item, i) => {
    const p = `header[${i}]`;
    if (typeof item === 'string') {
      const id = entityId(ctx, p, item);
      if (id) out.push({ kind: 'value', entity: id });
      return;
    }
    if (!isObject(item)) {
      ctx.add(p, 'config.invalid_header_item');
      return;
    }
    const rh = item as RawHeaderItem;
    // removed 12/2026 (#145): no "Target …" next to header values any more – the setpoint lives in the detail window
    for (const k of ['target', 'show_target'] as const) if ((rh as Record<string, unknown>)[k] !== undefined) ctx.add(`${p}.${k}`, 'config.removed', { option: k });
    if (rh.channels !== undefined) {
      const semantics = oneOf<DeviationSemantics>(ctx, `${p}.deviation_semantics`, rh.deviation_semantics, SEMANTICS, 'comfort');
      const tolerance = optNumber(ctx, `${p}.tolerance`, rh.tolerance);
      // Each channel of a header item becomes its own big value (first = most prominent).
      for (const ch of channels(ctx, `${p}.channels`, rh.channels)) {
        out.push({ kind: 'channel', channel: ch, tolerance, semantics, icon: headerIcon(ctx, `${p}.icon`, rh.icon) });
      }
      return;
    }
    if (rh.outdoor !== undefined) {
      if (rh.outdoor !== 'temperature' && rh.outdoor !== 'humidity') {
        ctx.add(`${p}.outdoor`, 'config.invalid_outdoor_part');
        return;
      }
      out.push({
        kind: 'value',
        entity: OUTDOOR_PLACEHOLDER[rh.outdoor],
        outdoor: rh.outdoor,
        name: optString(ctx, `${p}.name`, rh.name),
        color: colorRule(ctx, `${p}.color`, rh.color),
        icon: headerIcon(ctx, `${p}.icon`, rh.icon),
        tapAction: haAction(ctx, `${p}.tap_action`, rh.tap_action),
        holdAction: haAction(ctx, `${p}.hold_action`, rh.hold_action),
      });
      return;
    }
    const id = entityId(ctx, `${p}.entity`, rh.entity);
    if (!id) return;
    // show: active (#144) – the first, big value always stays (also at 0, e.g. PV at night)
    let show = oneOf<'always' | 'active'>(ctx, `${p}.show`, rh.show, HEADER_SHOW, 'always');
    if (show === 'active' && !out.length) {
      ctx.add(`${p}.show`, 'config.show_first');
      show = 'always';
    }
    out.push({
      kind: 'value',
      entity: id,
      ...(show === 'active' ? { show } : {}),
      attribute: optString(ctx, `${p}.attribute`, rh.attribute),
      name: optString(ctx, `${p}.name`, rh.name),
      color: colorRule(ctx, `${p}.color`, rh.color),
      absoluteHumidity: absHumidity(ctx, `${p}.absolute_humidity`, rh.absolute_humidity),
      icon: headerIcon(ctx, `${p}.icon`, rh.icon),
      lanes: rh.lanes === undefined ? undefined : members(ctx, `${p}.lanes`, rh.lanes),
      lanesTitle: optString(ctx, `${p}.lanes_title`, rh.lanes_title),
      chart: rh.chart === undefined ? undefined : rh.chart !== false,
      tapAction: haAction(ctx, `${p}.tap_action`, rh.tap_action),
      holdAction: haAction(ctx, `${p}.hold_action`, rh.hold_action),
      details: detailGroups(ctx, `${p}.details`, rh.details),
      ...tileList(ctx, `${p}.tiles`, rh.tiles),
      controls: controlRefs(ctx, `${p}.controls`, rh.controls),
    });
  });
  return out;
}

function scaleOf(ctx: Ctx, v: unknown): number {
  if (v === undefined) return 1;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0.6 || v > 1.4) {
    ctx.add('scale', 'config.invalid_scale');
    return 1;
  }
  return v;
}

function headerIcon(ctx: Ctx, path: string, v: unknown): string | false | undefined {
  if (v === undefined || v === true) return undefined;
  if (v === false) return false;
  return optString(ctx, path, v);
}

function absHumidity(ctx: Ctx, path: string, v: unknown): 'computed' | string | undefined {
  if (v === undefined || v === false) return undefined;
  if (v === true) return 'computed';
  if (typeof v === 'string') return entityId(ctx, path, v);
  ctx.add(path, 'config.invalid_absolute_humidity');
  return undefined;
}

function elementItems(ctx: Ctx, raw: unknown): ElementModel[] {
  const out: ElementModel[] = [];
  list(ctx, 'elements', raw).forEach((item, i) => {
    const p = `elements[${i}]`;
    if (typeof item === 'string') {
      const id = entityId(ctx, p, item);
      if (id) out.push({ kind: 'value', entity: id, priority: 3, show: 'always', tap: 'auto', roomClimate: false, details: [], actuators: [] });
      return;
    }
    if (!isObject(item)) {
      ctx.add(p, 'config.invalid_element');
      return;
    }
    const re = item as RawElement;
    const base = {
      name: optString(ctx, `${p}.name`, re.name),
      icon: optString(ctx, `${p}.icon`, re.icon),
      iconOff: optString(ctx, `${p}.icon_off`, re.icon_off),
      unit: optString(ctx, `${p}.unit`, re.unit),
      confirm: re.confirm === true ? '' : typeof re.confirm === 'string' ? re.confirm : undefined,
      priority: priority(ctx, `${p}.priority`, re.priority),
      show: oneOf<ShowMode>(ctx, `${p}.show`, re.show, SHOW, 'always'),
      tap: oneOf(ctx, `${p}.tap`, re.tap, TAPS, 'auto'),
      roomClimate: optBool(ctx, `${p}.room_climate`, re.room_climate, false),
      tapAction: haAction(ctx, `${p}.tap_action`, re.tap_action),
      holdAction: haAction(ctx, `${p}.hold_action`, re.hold_action),
      link: re.link === undefined ? undefined : entityId(ctx, `${p}.link`, re.link),
    };
    if ((re as Record<string, unknown>).flow !== undefined) ctx.add(`${p}.flow`, 'config.removed', { option: 'flow' });
    if (re.group !== undefined) {
      ctx.add(`${p}.group`, 'config.removed', { option: 'group' });
      if (re.entity === undefined && re.channels === undefined) return;
    }
    const kinds = [re.entity, re.channels].filter((v) => v !== undefined).length;
    if (kinds !== 1) {
      ctx.add(p, kinds === 0 ? 'config.element_needs_kind' : 'config.element_ambiguous');
      if (kinds === 0) return;
    }
    if (re.channels !== undefined) {
      const chs = channels(ctx, `${p}.channels`, re.channels);
      if (!chs.length) return;
      const signals: string[] = [];
      const signalIcons: Record<string, string> = {};
      list(ctx, `${p}.signals`, re.signals).forEach((s, j) => {
        const at = `${p}.signals[${j}]`;
        // plain entity or { entity, icon }
        const o = s && typeof s === 'object' ? (s as { entity?: unknown; icon?: unknown }) : undefined;
        const id = entityId(ctx, o ? `${at}.entity` : at, o ? o.entity : s);
        if (!id) return;
        signals.push(id);
        const icon = optString(ctx, `${at}.icon`, o?.icon);
        if (icon) signalIcons[id] = icon;
      });
      out.push({
        ...base,
        kind: 'channels',
        channels: chs,
        tolerance: optNumber(ctx, `${p}.tolerance`, re.tolerance),
        semantics: oneOf<DeviationSemantics>(ctx, `${p}.deviation_semantics`, re.deviation_semantics, SEMANTICS, 'comfort'),
        signals,
        ...(Object.keys(signalIcons).length ? { signalIcons } : {}),
      });
      return;
    }
    const id = entityId(ctx, `${p}.entity`, re.entity);
    if (id) {
      out.push({
        ...base,
        kind: 'value',
        entity: id,
        attribute: optString(ctx, `${p}.attribute`, re.attribute),
        color: colorRule(ctx, `${p}.color`, re.color),
        showState: re.show_state === undefined ? undefined : re.show_state === true,
        image: optString(ctx, `${p}.image`, re.image),
        imageStyle: re.image_style === undefined ? undefined : oneOf(ctx, `${p}.image_style`, re.image_style, IMAGE_STYLES, 'photo'),
        pulse: re.pulse === undefined ? undefined : re.pulse === true,
        details: list(ctx, `${p}.details`, re.details)
          .map((d, k) => entityId(ctx, `${p}.details[${k}]`, d))
          .filter((d): d is string => !!d),
        actuators: list(ctx, `${p}.actuators`, re.actuators)
          .map((d, k) => entityId(ctx, `${p}.actuators[${k}]`, d))
          .filter((d): d is string => !!d),
        states: stateLooks(ctx, `${p}.states`, re.states),
      });
    }
  });
  return out;
}

export function normalizeRoomCardConfig(input: unknown): RoomCardModel {
  if (!isObject(input)) throw new FatalConfigError('config.not_object', 'Invalid configuration');
  // fields the GUI form leaves empty ('' / null) mean "not set"
  const raw: Record<string, unknown> = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== '' && v !== null));
  if (raw.name === undefined && raw.area === undefined) {
    throw new FatalConfigError('config.name_or_area', 'Either "name" or "area" is required');
  }
  const ctx = new Ctx();
  for (const k of REMOVED) if (raw[k] !== undefined) ctx.add(k, 'config.removed', { option: k });
  const comfort = comfortTempOf(ctx, raw.comfort_temp);
  const model: RoomCardModel = {
    name: optString(ctx, 'name', raw.name),
    area: optString(ctx, 'area', raw.area),
    icon: optString(ctx, 'icon', raw.icon),
    image: optString(ctx, 'image', raw.image),
    view: oneOf(ctx, 'view', raw.view, VIEWS, 'values'),
    showName: optBool(ctx, 'show_name', raw.show_name, true),
    headerIcons: optBool(ctx, 'header_icons', raw.header_icons, true),
    scale: scaleOf(ctx, raw.scale),
    arc: Number(oneOf(ctx, 'arc', raw.arc === undefined ? undefined : String(raw.arc), ARC_VALUES, '180')) as 180 | 270 | 360,
    shape: oneOf(ctx, 'shape', raw.shape, SHAPES, 'card'),
    // halo disc (#114): none by default – even the soft fade shows rings (8-bit steps) on plain dark themes;
    // only used with shape: halo (the editor may set it before the shape)
    halo: oneOf(ctx, 'halo', raw.halo, HALOS, 'none'),
    // inner glow (#152): neutral by default, the theme colour on request
    glow: oneOf(ctx, 'glow', raw.glow, HALOS, 'soft'),
    imageFit: oneOf(ctx, 'image_fit', raw.image_fit, IMAGE_FITS, 'contain'),
    imageStyle: oneOf(ctx, 'image_style', raw.image_style, IMAGE_STYLES, 'photo'),
    surfaceFactor: surfaceFactorOf(ctx, raw.building, raw.surface_factor),
    season: oneOf(ctx, 'season', raw.season, SEASONS, 'auto'),
    hints: hintsOf(ctx, raw.hints),
    pollen: pollenOf(ctx, raw.pollen),
    pollenLevels: pollenLevelsOf(ctx, raw.pollen_levels),
    heatingLimit: heatingLimitOf(raw.building),
    ...(raw.heating_limit !== undefined ? { heatingLimitOwn: typeof raw.heating_limit === 'number' ? raw.heating_limit : NaN } : {}),
    heatingSystem: oneOf(ctx, 'heating_system', raw.heating_system, HEATING_SYSTEM_NAMES, 'radiator'),
    comfortTemp: comfort ?? [20, 24],
    comfortTempOwn: comfort !== undefined,
    roomType: oneOf(ctx, 'room_type', raw.room_type, ROOM_TYPES, 'auto'),
    warnings: (typeof raw.warnings === 'string' ? [raw.warnings] : list(ctx, 'warnings', raw.warnings)).flatMap((w, i) => entityId(ctx, `warnings[${i}]`, w) ?? []),
    stuckAfter: stuckAfterOf(ctx, raw.stuck_after),
    display: displayOf(ctx, raw.display),
    arrange: arrangeOf(ctx, raw.arrange),
    link: raw.link === undefined ? undefined : entityId(ctx, 'link', raw.link),
    clients: clientsOf(ctx, raw.clients),
    uptime: list(ctx, 'uptime', raw.uptime)
      .map((u, i) => {
        const o = typeof u === 'string' ? { entity: u } : (u as Record<string, unknown>);
        const entity = entityId(ctx, `uptime[${i}].entity`, o?.entity);
        return entity ? { entity, ...(typeof o.name === 'string' && o.name ? { name: o.name } : {}) } : undefined;
      })
      .filter((u): u is { entity: string; name?: string } => !!u),
    occupancy:
      raw.occupancy === false
        ? false
        : list(ctx, 'occupancy', raw.occupancy)
            .map((o, i) => entityId(ctx, `occupancy[${i}]`, o))
            .filter((o): o is string => !!o),
    windows: list(ctx, 'windows', raw.windows)
      .map((w, i) => entityId(ctx, `windows[${i}]`, w))
      .filter((w): w is string => !!w),
    regulationWindow: windowOf(ctx, raw.regulation_window, oneOf(new Ctx(), 'heating_system', raw.heating_system, HEATING_SYSTEM_NAMES, 'radiator')),
    battery: (Array.isArray(raw.battery) ? raw.battery : raw.battery === undefined ? [] : [raw.battery])
      .map((b: unknown, i: number) => entityId(ctx, Array.isArray(raw.battery) ? `battery[${i}]` : 'battery', b))
      .filter((b: string | undefined): b is string => !!b),
    staleHours:
      raw.stale_hours === undefined
        ? 24
        : typeof raw.stale_hours === 'number' && raw.stale_hours >= 0
          ? raw.stale_hours
          : (ctx.add('stale_hours', 'config.invalid_stale_hours'), 24),
    size: oneOf(ctx, 'size', typeof raw.size === 'string' ? raw.size.toLowerCase() : raw.size, SIZES, 'auto'),
    outdoor: raw.outdoor === false ? false : raw.outdoor === undefined ? undefined : entityId(ctx, 'outdoor', raw.outdoor),
    header: headerItems(ctx, raw.header),
    elements: elementItems(ctx, raw.elements),
    issues: ctx.issues,
  };
  return model;
}

/** tiles: entity ids or `{ entity, name, icon, value: total | range | energy, total }` */
function tileList(ctx: Ctx, p: string, raw: unknown): { tiles?: string[]; tileLooks?: Record<string, TileLook> } {
  if (raw === undefined) return {};
  const tiles: string[] = [];
  const looks: Record<string, TileLook> = {};
  list(ctx, p, raw).forEach((t, k) => {
    const obj = t !== null && typeof t === 'object' ? (t as RawTile) : undefined;
    const id = entityId(ctx, obj ? `${p}[${k}].entity` : `${p}[${k}]`, obj ? obj.entity : t);
    if (!id) return;
    tiles.push(id);
    if (!obj) return;
    if (obj.value !== undefined && obj.value !== 'total' && obj.value !== 'range' && obj.value !== 'energy') ctx.add(`${p}[${k}].value`, 'config.invalid_tile_value');
    looks[id] = {
      name: optString(ctx, `${p}[${k}].name`, obj.name),
      icon: optString(ctx, `${p}[${k}].icon`, obj.icon),
      value: obj.value === 'range' || obj.value === 'total' || obj.value === 'energy' ? obj.value : undefined,
      total: obj.total === undefined ? undefined : optBool(ctx, `${p}[${k}].total`, obj.total, false),
    };
  });
  return { tiles, ...(Object.keys(looks).length ? { tileLooks: looks } : {}) };
}
