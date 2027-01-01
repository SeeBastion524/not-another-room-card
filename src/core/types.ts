// Minimal Home Assistant frontend types – only what the cards use.
// Deliberately self-contained (no custom-card-helpers dependency).

export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown> & {
    friendly_name?: string;
    unit_of_measurement?: string;
    device_class?: string;
    icon?: string;
  };
  last_changed: string;
  last_updated: string;
  last_reported?: string;
}

export interface HassEntityRegistryEntry {
  entity_id: string;
  device_id?: string | null;
  area_id?: string | null;
  entity_category?: 'config' | 'diagnostic' | null;
  hidden?: boolean;
  name?: string | null;
  icon?: string | null;
  labels?: string[];
  /** integration that provides the entity (e.g. battery_notes) */
  platform?: string;
  modified_at?: number | string;
  /** decimals chosen in the entity settings ("Anzeigegenauigkeit") */
  display_precision?: number | null;
}

export interface HassDevice {
  id: string;
  name?: string | null;
  name_by_user?: string | null;
  manufacturer?: string | null;
  model?: string | null;
  sw_version?: string | null;
  hw_version?: string | null;
  area_id?: string | null;
  via_device_id?: string | null;
  labels?: string[];
  /** "service" for an online service (weather, warnings, cloud API) – no device in the house (#209) */
  entry_type?: string | null;
  /** e.g. [['mac', 'aa:bb:…']] (not every HA version sends it to the frontend) */
  connections?: Array<[string, string]>;
  modified_at?: number | string;
}

export interface HassArea {
  area_id: string;
  name: string;
  icon?: string | null;
  floor_id?: string | null;
}

export interface HomeAssistant {
  states: Record<string, HassEntity>;
  entities?: Record<string, HassEntityRegistryEntry>;
  devices?: Record<string, HassDevice>;
  areas?: Record<string, HassArea>;
  language: string;
  user?: { is_admin: boolean; id?: string };
  /** the user's profile; time_format: 'language' (default), 'system', '12' or '24' */
  locale?: { language: string; time_format?: string };
  /** unit system of the instance (temperature unit for legends) */
  config?: { unit_system?: { temperature?: string }; version?: string; time_zone?: string; state?: string };
  /** Available in current HA frontends; formats state incl. unit and translation. */
  formatEntityState?: (stateObj: HassEntity, state?: string) => string;
  formatEntityAttributeValue?: (stateObj: HassEntity, attribute: string, value?: unknown) => string;
  /** the sidebar: every dashboard has an entry */
  panels?: Record<string, { component_name?: string; url_path?: string; title?: string | null }>;
  localize?: (key: string) => string;
  callService: (domain: string, service: string, data?: Record<string, unknown>) => Promise<unknown>;
  callWS: <T>(msg: Record<string, unknown>) => Promise<T>;
}

declare global {
  // Injected at build time (scripts/build.mjs).
  const __VERSION__: string;
  /** fingerprint of the sources: results kept in the browser are worked out anew after every change */
  const __BUILD__: string;

  interface Window {
    customCards?: Array<{
      type: string;
      name: string;
      description?: string;
      preview?: boolean;
      documentationURL?: string;
    }>;
    customBadges?: Array<{ type: string; name: string; description?: string; preview?: boolean }>;
  }
}
