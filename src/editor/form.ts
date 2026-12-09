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

const section = (key: string, schema: FormField[]): FormField => ({ name: '', type: 'expandable', flatten: true, title: t(`editor.section.${key}`), schema });

/** the card-level options – shared by room and device card */
function common(): FormField[] {
  return [
    section('look', [
      choice('shape', ['card', 'halo']),
      choice('arc', ['180', '270', '360']),
      choice('size', ['auto', 's', 'm', 'l', 'xl']),
      { name: 'scale', selector: { number: { min: 0.6, max: 1.4, step: 0.05, mode: 'slider' } } },
      choice('display', ['details', 'overview']),
      choice('arrange', ['priority', 'sequence']),
      { name: 'show_name', selector: { boolean: {} } },
      { name: 'header_icons', selector: { boolean: {} } },
      { name: 'image', selector: { text: {} } },
      choice('image_fit', ['contain', 'cover']),
      choice('image_style', ['photo', 'mono', 'icon']),
    ]),
    section('climate', [
      { name: 'outdoor', selector: { entity: { domain: ['sensor', 'weather'] } } },
      choice('building', ['old', 'standard', 'insulated']),
      choice('heating_system', ['radiator', 'floor']),
      choice('season', ['auto', 'heating', 'summer']),
      { name: 'stuck_after', selector: { number: { min: 1, max: 168, step: 1, mode: 'box', unit_of_measurement: 'h' } } },
      { name: 'windows', selector: { entity: { multiple: true, domain: 'binary_sensor' } } },
    ]),
    section('devices', [
      { name: 'link', selector: { entity: {} } },
      { name: 'battery', selector: { entity: { multiple: true, domain: ['sensor', 'binary_sensor'] } } },
      { name: 'occupancy', selector: { entity: { multiple: true, domain: 'binary_sensor' } } },
      { name: 'stale_hours', selector: { number: { min: 0, max: 720, step: 1, mode: 'box', unit_of_measurement: 'h' } } },
      choice('view', ['values', 'devices']),
    ]),
  ];
}

/** what the card does when an option is not set – the form shows these, and the editor leaves them out of the YAML */
export const FORM_DEFAULTS: Record<string, unknown> = {
  shape: 'card',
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
  stuck_after: 24,
  stale_hours: 24,
  view: 'values',
};

/** the help line under a field: specific to where it sits (`editor.help.element.icon`), else the general one */
export function helpText(scope: string, name: string): string | undefined {
  for (const key of [`editor.help.${scope}.${name}`, `editor.help.${name}`]) {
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
      ...common(),
    ],
    ...labels,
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
      { name: 'attribute', selector: { attribute: {} }, context: { filter_entity: 'entity' } },
      { name: 'target', selector: { entity: {} } },
      { name: 'show_target', selector: { boolean: {} } },
      { name: 'chart', selector: { boolean: {} } },
      section('actions', [
        { name: 'tap_action', selector: { ui_action: {} } },
        { name: 'hold_action', selector: { ui_action: {} } },
      ]),
      section('advanced', [
        { name: 'tiles', selector: { entity: { multiple: true } } },
        { name: 'lanes_title', selector: { text: {} } },
        yaml('lanes'),
        yaml('details'),
        yaml('controls'),
        yaml('color'),
      ]),
    ],
    defaults: { show_target: true, chart: true },
    ...itemTexts('header'),
  };
}

export function elementForm(): ItemForm {
  return {
    schema: [
      { name: 'entity', selector: { entity: {} } },
      { name: 'name', selector: { text: {} } },
      { name: 'icon', selector: { icon: {} } },
      { name: 'icon_off', selector: { icon: {} } },
      choice('show', ['always', 'active', 'problem']),
      { name: 'priority', selector: { number: { min: 1, max: 5, step: 1, mode: 'slider' } } },
      choice('tap', ['auto', 'toggle', 'control', 'history', 'run', 'more-info', 'none']),
      tri('show_state'),
      { name: 'confirm', selector: { boolean: {} } },
      { name: 'details', selector: { entity: { multiple: true } } },
      section('actions', [
        { name: 'tap_action', selector: { ui_action: {} } },
        { name: 'hold_action', selector: { ui_action: {} } },
      ]),
      section('advanced', [
        { name: 'attribute', selector: { attribute: {} }, context: { filter_entity: 'entity' } },
        { name: 'unit', selector: { text: {} } },
        { name: 'image', selector: { text: {} } },
        choice('image_style', ['photo', 'mono', 'icon']),
        tri('pulse'),
        { name: 'room_climate', selector: { boolean: {} } },
        { name: 'actuators', selector: { entity: { multiple: true } } },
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
