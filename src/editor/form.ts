// GUI editor: the form descriptions for HA's <ha-form> (drawn by editor.ts) – the card options, and one form per
// header value / element. Nested options (colour rules, state looks, lanes …) are YAML fields inside the item.
import { localize } from '../i18n/index.js';

/** one field of HA's `ha-form` (selector-based) */
export interface FormField {
  name: string;
  context?: Record<string, string>;
  selector?: Record<string, unknown>;
  type?: 'expandable';
  title?: string;
  flatten?: boolean;
  schema?: FormField[];
}

export interface ConfigForm {
  schema: FormField[];
  computeLabel: (field: FormField) => string | undefined;
  computeHelper: (field: FormField) => string | undefined;
}

const lang = (): string | undefined => (typeof document !== 'undefined' ? document.documentElement.lang || undefined : undefined);
const t = (key: string): string => localize(lang(), key);

/** a dropdown whose options read in the user's language (`editor.opt.<field>.<value>`) */
function choice(field: string, values: readonly string[]): FormField {
  return {
    name: field,
    selector: { select: { mode: 'dropdown', options: values.map((v) => ({ value: v, label: t(`editor.opt.${field}.${v}`) })) } },
  };
}

/** several of a fixed set (`editor.opt.<field>.<value>`) */
function multi(field: string, values: readonly string[]): FormField {
  return {
    name: field,
    selector: { select: { multiple: true, mode: 'list', options: values.map((v) => ({ value: v, label: t(`editor.opt.${field}.${v}`) })) } },
  };
}

const section = (key: string, schema: FormField[]): FormField => ({ name: '', type: 'expandable', flatten: true, title: t(`editor.section.${key}`), schema });

/**
 * The card-level options – shared by room and device card. The editor is the way to a first good card; the rest is
 * YAML (#225): fine-tuning (`stuck_after`, `stale_hours`), the start side (`view`) and the room card's `link` (its
 * network switch – not the device connection the device card means) are kept out on purpose and stay valid in YAML.
 */
function common(): FormField[] {
  return [
    section('look', [
      // the three that change most first
      choice('shape', ['card', 'halo']),
      choice('size', ['auto', 's', 'm', 'l', 'xl']),
      choice('display', ['details', 'overview']),
      choice('arc', ['180', '270', '360']),
      { name: 'scale', selector: { number: { min: 0.6, max: 1.4, step: 0.05, mode: 'slider' } } },
      choice('halo', ['none', 'soft', 'theme']),
      choice('glow', ['soft', 'theme', 'none']),
      choice('arrange', ['priority', 'sequence']),
      { name: 'show_name', selector: { boolean: {} } },
      { name: 'header_icons', selector: { boolean: {} } },
      choice('image_fit', ['contain', 'cover']),
      choice('image_style', ['photo', 'mono', 'icon']),
    ]),
    section('climate', [
      choice('room_type', ['auto', 'heated', 'unheated', 'outdoor']),
      choice('building', ['old', 'standard', 'insulated']),
      choice('heating_system', ['radiator', 'floor']),
      { name: 'outdoor', selector: { entity: { domain: ['sensor', 'weather'] } } },
      { name: 'windows', selector: { entity: { multiple: true, domain: 'binary_sensor' } } },
      multi('hints', ['comfort', 'mould', 'airing', 'pollen', 'air', 'weather', 'health', 'update']),
      choice('season', ['auto', 'heating', 'summer']),
      { name: 'warnings', selector: { entity: { multiple: true, domain: ['sensor', 'binary_sensor'] } } },
      { name: 'pollen', selector: { entity: { multiple: true, domain: 'sensor' } } },
    ]),
    section('devices', [
      { name: 'battery', selector: { entity: { multiple: true, domain: ['sensor', 'binary_sensor'] } } },
      { name: 'occupancy', selector: { entity: { multiple: true, domain: 'binary_sensor' } } },
    ]),
  ];
}

/** what the card does when an option is not set – the form shows these, and the editor leaves them out of the YAML */
export const FORM_DEFAULTS: Record<string, unknown> = {
  shape: 'card',
  halo: 'none',
  glow: 'soft',
  arc: '180',
  size: 'auto',
  scale: 1,
  display: 'details',
  arrange: 'priority',
  show_name: true,
  header_icons: true,
  image_fit: 'contain',
  image_style: 'photo',
  building: 'standard',
  heating_system: 'radiator',
  season: 'auto',
  room_type: 'auto',
  hints: ['comfort', 'mould', 'airing', 'pollen', 'air', 'weather', 'health', 'update'],
};

/** the help line under a field: specific to where it sits (`editor.help.element.icon`), else the general one */
export function helpText(scope: string, name: string, general = true): string | undefined {
  for (const key of general ? [`editor.help.${scope}.${name}`, `editor.help.${name}`] : [`editor.help.${scope}.${name}`]) {
    const text = t(key);
    if (text !== key) return text;
  }
  return undefined;
}

const labelFor = (f: FormField): string | undefined => (f.name ? t(`editor.field.${f.name}`) : undefined);
const labels = {
  computeLabel: labelFor,
  computeHelper: (f: FormField): string | undefined => (f.name ? helpText('card', f.name) : undefined),
};

export function roomCardForm(): ConfigForm {
  return {
    schema: [
      { name: 'name', selector: { text: {} } },
      { name: 'area', selector: { area: {} } },
      { name: 'icon', selector: { icon: {} } },
      { name: 'image', selector: { text: {} } },
      ...common(),
    ],
    ...labels,
  };
}

export function deviceCardForm(): ConfigForm {
  return {
    schema: [
      { name: 'device', selector: { device: {} } },
      { name: 'entity', selector: { entity: {} } },
      { name: 'name', selector: { text: {} } },
      { name: 'icon', selector: { icon: {} } },
      { name: 'image', selector: { text: {} } },
      // the device's connection: its router entry (cloud devices: IP, reachability, "disconnected", #212) or the switch
      // that turns it on and off (a WLAN's "enabled" switch) – any entity, unlike a circle's link
      { name: 'link', selector: { entity: {} } },
      ...common(),
    ],
    computeLabel: labelFor,
    computeHelper: (f: FormField): string | undefined => (f.name ? helpText('device', f.name, false) ?? helpText('card', f.name) : undefined),
  };
}

/** a list item's form and the values it has when not set (left out of the YAML) */
export interface ItemForm {
  schema: FormField[];
  defaults: Record<string, unknown>;
  computeLabel: (field: FormField) => string | undefined;
  computeHelper: (field: FormField) => string | undefined;
}

const itemTexts = (scope: string) => ({
  computeLabel: labelFor,
  computeHelper: (f: FormField): string | undefined => (f.name ? helpText(scope, f.name) : undefined),
});

/** yes / no / the card decides – stored as true / false / (not set) */
export const TRI_FIELDS = new Set(['show_state', 'pulse']);
const tri = (field: string): FormField => choice(field, ['auto', 'true', 'false']);
const yaml = (name: string): FormField => ({ name, selector: { object: {} } });

export function headerItemForm(): ItemForm {
  return {
    schema: [
      { name: 'entity', selector: { entity: {} } },
      { name: 'name', selector: { text: {} } },
      { name: 'icon', selector: { icon: {} } },
      // humidity in g/m³ beside the % (#225) – a sensor of its own stays as it is until the switch is touched
      { name: 'absolute_humidity', selector: { boolean: {} } },
      choice('show', ['always', 'active']),
      section('actions', [
        { name: 'tap_action', selector: { ui_action: {} } },
        { name: 'hold_action', selector: { ui_action: {} } },
      ]),
      section('advanced', [
        { name: 'attribute', selector: { attribute: {} }, context: { filter_entity: 'entity' } },
        { name: 'chart', selector: { boolean: {} } },
        yaml('tiles'),
        { name: 'lanes_title', selector: { text: {} } },
        yaml('lanes'),
        yaml('details'),
        yaml('controls'),
        yaml('color'),
      ]),
    ],
    defaults: { chart: true, absolute_humidity: false },
    ...itemTexts('header'),
  };
}

export function elementForm(): ItemForm {
  return {
    schema: [
      { name: 'entity', selector: { entity: {} } },
      { name: 'name', selector: { text: {} } },
      { name: 'icon', selector: { icon: {} } },
      { name: 'image', selector: { text: {} } },
      choice('show', ['always', 'active', 'problem']),
      choice('tap', ['auto', 'toggle', 'control', 'history', 'run', 'more-info', 'none']),
      { name: 'room_climate', selector: { boolean: {} } },
      section('actions', [
        { name: 'tap_action', selector: { ui_action: {} } },
        { name: 'hold_action', selector: { ui_action: {} } },
      ]),
      section('advanced', [
        { name: 'icon_off', selector: { icon: {} } },
        { name: 'priority', selector: { number: { min: 1, max: 5, step: 1, mode: 'slider' } } },
        tri('show_state'),
        { name: 'confirm', selector: { boolean: {} } },
        { name: 'details', selector: { entity: { multiple: true } } },
        { name: 'attribute', selector: { attribute: {} }, context: { filter_entity: 'entity' } },
        { name: 'unit', selector: { text: {} } },
        choice('image_style', ['photo', 'mono', 'icon']),
        tri('pulse'),
        { name: 'actuators', selector: { entity: { multiple: true } } },
        // a cloud device's router entry: IP, reachability, "disconnected" (#212)
        { name: 'link', selector: { entity: { filter: [{ domain: 'device_tracker' }, { domain: 'binary_sensor', device_class: 'connectivity' }] } } },
        yaml('states'),
        yaml('color'),
      ]),
    ],
    defaults: { show: 'always', priority: 3, tap: 'auto', show_state: 'auto', pulse: 'auto', confirm: false, room_climate: false },
    ...itemTexts('element'),
  };
}

/** climate channels and anything the form cannot show: the whole item as YAML */
export function yamlItemForm(): ItemForm {
  return { schema: [{ name: 'item', selector: { object: {} } }], defaults: {}, ...itemTexts('item') };
}


type Obj = Record<string, unknown>;

export const flat = (fields: FormField[]): FormField[] => fields.flatMap((f) => (f.schema ? flat(f.schema) : [f]));
export const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
/** what a form field holds when the user cleared it */
export const empty = (v: unknown): boolean =>
  v === undefined || v === '' || v === null || (Array.isArray(v) && !v.length) || (isObj(v) && !Object.keys(v).length);

/** form data for an item: its defaults, then its own values (yes/no/auto fields as text for the dropdown) */
export function itemData(item: Obj, form: ItemForm): Obj {
  const d: Obj = { ...form.defaults, ...item };
  for (const f of TRI_FIELDS) if (typeof d[f] === 'boolean') d[f] = String(d[f]);
  return d;
}

/** fields where an empty choice is a choice of its own: no hints at all (`hints: []`), not "back to all" */
const EMPTY_MEANS_NONE = new Set(['hints']);

/** the card config after a form change: defaults and cleared fields left out, `arc` as a number */
export function cardFrom(old: Obj, value: Obj, fields: FormField[]): Obj {
  const next: Obj = { ...old };
  for (const f of flat(fields)) {
    let v = value[f.name];
    if (f.name === 'arc' && !empty(v)) v = Number(v);
    if (EMPTY_MEANS_NONE.has(f.name) && Array.isArray(v) && !v.length) next[f.name] = [];
    // a default written back would only lengthen the YAML: leave it out
    else if (empty(v) || (f.name in FORM_DEFAULTS && String(FORM_DEFAULTS[f.name]) === String(v))) delete next[f.name];
    else next[f.name] = v;
  }
  return next;
}

/** the item after a form change: unknown keys kept, defaults and empty fields left out */
export function itemFrom(old: Obj, value: Obj, form: ItemForm): Obj {
  const next: Obj = { ...old };
  for (const f of flat(form.schema)) {
    let v = value[f.name];
    if (TRI_FIELDS.has(f.name)) v = v === 'true' ? true : v === 'false' ? false : undefined;
    const isDefault = f.name in form.defaults && String(form.defaults[f.name]) === String(v);
    if (empty(v) || isDefault) delete next[f.name];
    else next[f.name] = v;
  }
  return next;
}
