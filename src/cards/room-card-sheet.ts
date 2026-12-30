// Room card, layer 2: interaction and the detail-window requests (what each tap opens).
import type { PropertyValues } from 'lit';
import { formatNumber, isUnavailable, tempUnit } from '../core/format.js';
import { AIRING_DELTA, airingWindow, hourLabel, hourlyForecast, sameDay } from '../core/forecast.js';
import { openMoreInfo } from '../core/events.js';
import { deviceName } from '../core/devices.js';
import { activity, num, perK, readChannel, canCool, toCelsius, REGULATION_OK } from '../core/channel.js';
import { regulationReasons } from '../core/regulation.js';
import { worstSeverity, type Reason } from '../core/reason.js';
import { DUTY_STOP, DUTY_WARN, colorToCss, isDutyCycle, type ColorRule } from '../core/color.js';
import { serviceFor } from '../core/actions.js';
import { ArcDetailSheet } from '../sheet/detail-sheet.js';
import { shortName } from '../core/names.js';
import { coldBand, coldStorageKind, findOutdoor, type RoomKind } from '../core/comfort.js';
import { seasonOf, type Season } from '../core/season.js';
import { outdoorMean } from '../core/outdoor-history.js';
import { absHumidityFactor } from '../core/humidity.js';
import type { HassEntity, HomeAssistant } from '../core/types.js';
import { recentTemps } from '../core/temp-history.js';
import { HEATING_SYSTEMS, trendOf } from '../core/trend.js';
import { parseSeries, type Point } from '../core/history.js';
import type { ControlSpec, Facet, SeriesSpec, SheetRequest } from '../sheet/types.js';
import { CO2_BAD, CO2_HOLD_MS, CO2_STALE, airingLimitMinutes, airingMinutes, co2Level, co2Sustained, isCo2, type AirLevel } from '../core/air.js';
import { deviceMac } from '../core/clients.js';
import { dayHistory, isStuck, reachHistory } from '../core/stuck.js';
import type { Channel, HeaderChannel, HeaderValue, MemberRef, ValueElement } from '../core/config/types.js';
import { WINDOW_GRACE_MS, stripCommon, LINK_ICONS, type PressTarget, LONG_PRESS_MS } from './room-card-util.js';
import { RoomCardBase, isOutdoorValue } from './room-card-base.js';

/** door contacts listed under `windows:` count for the traffic light, but get no room-climate timeline */
const DOOR_CLASSES = new Set(['door', 'garage_door']);

export class RoomCardSheet extends RoomCardBase {
  /** CO₂ in the header: value, level and whether "bad" has held for 15 min (history, shared cache) */
  protected _air(): { entity: string; ppm: number; level: AirLevel; sustained: boolean } | undefined {
    const hass = this.hass!;
    const h = this._model!.header.find((x): x is HeaderValue => x.kind === 'value' && isCo2(hass.states[x.entity], x.attribute));
    const s = h ? hass.states[h.entity] : undefined;
    const ppm = s && !isUnavailable(s) ? num(s.state) : undefined;
    if (!h || ppm === undefined) return undefined;
    const level = co2Level(ppm);
    let sustained = false;
    if (level === 'bad') {
      const pts = recentTemps(hass, h.entity, undefined, CO2_HOLD_MS, this._tick);
      sustained = co2Sustained(ppm, pts, Date.now());
    }
    return { entity: h.entity, ppm, level, sustained };
  }

  // ---------- interaction (concept §9.1): tap = primary action, long-press = detail sheet ----------

  protected _press(t: PressTarget) {
    return {
      down: (ev: PointerEvent): void => {
        if (ev.button !== 0) return;
        this._longFired = false;
        window.clearTimeout(this._pressTimer);
        this._pressTimer = window.setTimeout(() => {
          this._longFired = true;
          if (t.holdAction) this._haAction(t, 'hold');
          else this._openSheet(t.request());
        }, LONG_PRESS_MS);
      },
      up: (): void => {
        window.clearTimeout(this._pressTimer);
        if (!this._longFired) this._tap(t);
        this._longFired = true; // swallow the follow-up click
      },
      cancel: (): void => window.clearTimeout(this._pressTimer),
      click: (ev: MouseEvent): void => {
        // keyboard activation (Enter/Space) produces a click without pointer events
        if (ev.detail === 0) this._tap(t);
      },
    };
  }

  /** a configured HA standard action: HA's frontend runs it (incl. its own `confirmation`) – no code of ours */
  protected _haAction(t: PressTarget, action: 'tap' | 'hold'): void {
    const config = { entity: t.entity, tap_action: t.tapAction, hold_action: t.holdAction };
    this.dispatchEvent(new CustomEvent('hass-action', { detail: { config, action }, bubbles: true, composed: true }));
  }

  protected _tap(t: PressTarget): void {
    const hass = this.hass;
    if (!hass) return;
    if (t.tapAction) return this._haAction(t, 'tap');
    switch (t.tap) {
      case 'toggle':
      case 'run': {
        // a confirmed action (new guest password …): first tap arms, the second one within 4 s runs
        if (t.confirm !== undefined && this._armed !== t.entity) {
          this._armed = t.entity;
          window.clearTimeout(this._armTimer);
          this._armTimer = window.setTimeout(() => (this._armed = undefined), 4000);
          return;
        }
        this._armed = undefined;
        window.clearTimeout(this._armTimer);
        const { domain, service } = serviceFor(t.entity, t.tap);
        void hass.callService(domain, service, { entity_id: t.entity });
        break;
      }
      case 'control':
      case 'history':
        this._openSheet({ ...t.request(), facet: t.tap });
        break;
      case 'more-info':
        openMoreInfo(this, t.entity);
        break;
      default:
        break;
    }
  }

  protected _openSheet(req: SheetRequest): void {
    if (this.hass) this._sheet = ArcDetailSheet.show(this.hass, req);
  }

  protected _seriesFor(entity: string, label: string, attribute?: string): SeriesSpec {
    const s = this.hass!.states[entity];
    const numeric = attribute !== undefined || (s !== undefined && (s.attributes.unit_of_measurement !== undefined || num(s.state) !== undefined));
    const sp: SeriesSpec = { entity, attribute, label, fullName: this._full(entity), role: numeric ? 'line' : this._isLink(entity) ? 'uptime' : 'timeline', icon: this._iconFor(entity, attribute) };
    if (numeric && isCo2(this.hass!.states[entity], attribute)) {
      const f = (v: number): string => formatNumber(this.hass!, v, 0);
      return {
        ...sp,
        title: this._t('air.title'),
        unit: 'ppm',
        icon: 'mdi:molecule-co2',
        limits: { warn: CO2_STALE, stop: CO2_BAD, warnLabel: this._t('air.legend_stale', { v: f(CO2_STALE) }), stopLabel: this._t('air.legend_bad', { v: f(CO2_BAD) }) },
        hint: this._t('air.hint', { stale: f(CO2_STALE), bad: f(CO2_BAD) }),
      };
    }
    if (numeric && isDutyCycle(entity, attribute)) {
      // what the number means, right on the chart: radio airtime budget and its limits
      const f = (v: number): string => formatNumber(this.hass!, v, 0);
      return {
        ...sp,
        title: this._t('sheet.duty_cycle'),
        unit: '%',
        icon: 'mdi:radio-tower',
        limits: { warn: DUTY_WARN, stop: DUTY_STOP, warnLabel: this._t('sheet.duty_warn', { v: f(DUTY_WARN) }), stopLabel: this._t('sheet.duty_stop', { v: f(DUTY_STOP) }) },
        hint: this._t('sheet.duty_hint', { warn: f(DUTY_WARN), stop: f(DUTY_STOP) }),
      };
    }
    // a mode entity with configured looks (operating state): the same colours and names in its timeline
    if (!numeric) {
      const el = this._model?.elements.find((e): e is ValueElement => e.kind === 'value' && e.entity === entity && !!e.states);
      if (el?.states) return { ...sp, states: el.states };
    }
    return sp;
  }

  /** header entities whose devices get an automatic reachability chart – all of them on a room card */
  protected _headerReachIds(ids: string[]): string[] {
    return ids;
  }

  /**
   * Reachability uptime (unavailable = outage) for devices without their own connection sensor – one bar per
   * device, at the bottom of the sheet: every device gets one (radio or WLAN alike) – the first hint to look
   * closer. Skipped when the sheet already shows a connection uptime.
   */
  protected _withReach(series: SeriesSpec[], ids: string[]): SeriesSpec[] {
    const hass = this.hass!;
    // a sheet that already shows a connection (WLAN, network, cloud) needs no second one
    if (series.some((sp) => sp.role === 'uptime')) return series;
    const devOf = (id: string): string | undefined => hass.entities?.[id]?.device_id ?? undefined;
    const seen = new Set<string>();
    const out: SeriesSpec[] = [];
    const dormant = this._dormant();
    for (const id of ids) {
      const key = devOf(id) ?? id;
      if (seen.has(key) || !hass.states[id]) continue;
      seen.add(key);
      const dev = devOf(id);
      const name = (dev ? deviceName(hass.devices?.[dev]) : undefined) ?? this._full(id);
      // the device's own connection (router tracker, link state, WLAN sensor) says more than reachability
      const link = dev ? this._linkOf(dev) : undefined;
      // paused or switched off on purpose right now: the running outage is a pause, not a fault (C2)
      const paused = this._isPaused(id) || dormant.has(id) ? { paused: true } : {};
      if (link && hass.states[link]) out.push({ entity: link, label: name, fullName: this._full(link), role: 'uptime', ...paused });
      else {
        // availability is read from the raw history – take a quiet entity of the device, not one that reports every
        // few seconds (traffic, power): that one would pull tens of thousands of states and stall the sheet
        const quiet = dev && isBusy(hass, id) ? this._quietSibling(dev) : undefined;
        const ent = quiet ?? id;
        out.push({ entity: ent, label: name, fullName: `${this._t('sheet.reach')} · ${name}`, role: 'uptime', reach: true, ...paused });
      }
    }
    return [...series, ...out];
  }

  /** an available entity of the device that changes rarely (switch, binary sensor, update, button …) */
  protected _quietSibling(dev: string): string | undefined {
    const hass = this.hass!;
    const ids = Object.keys(hass.entities ?? {}).filter((e) => {
      const reg = hass.entities![e];
      return reg.device_id === dev && !reg.hidden && !!hass.states[e] && !isBusy(hass, e);
    });
    const rank = (e: string): number => (e.startsWith('binary_sensor.') ? 0 : e.startsWith('switch.') ? 1 : e.startsWith('update.') ? 2 : e.startsWith('sensor.') ? 3 : 4);
    return ids.sort((a, b) => rank(a) - rank(b))[0];
  }

  /** valve labels: own name, else the short entity name – or the device name when those collide ("Heizen", "Heizen") */
  protected _laneLabels(members: Array<{ entity: string; name?: string }>): string[] {
    const hass = this.hass!;
    const short = members.map((m) => m.name ?? shortName(hass, m.entity));
    const clash = (i: number): boolean => !members[i].name && short.indexOf(short[i]) !== short.lastIndexOf(short[i]);
    const devName = (i: number): string | undefined => {
      const dev = hass.entities?.[members[i].entity]?.device_id;
      return dev ? deviceName(hass.devices?.[dev]) : undefined;
    };
    const names = short.map((lbl, i) => (clash(i) ? devName(i) ?? lbl : lbl));
    // "Heizkörperthermostat Links" / "… Rechts" → "Links" / "Rechts": drop the words all device names share
    const idx = short.map((_, i) => i).filter((i) => clash(i) && devName(i));
    if (idx.length > 1) stripCommon(idx.map((i) => names[i])).forEach((n, j) => (names[idx[j]] = n));
    return names;
  }

  /** fridge / freezer zone: recommended band for the history (BfR / Verbraucherzentrale) */
  protected _coldBand(climate: string): SeriesSpec['band'] {
    const s = this.hass!.states[climate];
    // the band in the user's unit, as the texts show it (#202)
    const u = tempUnit(this.hass!);
    const kind = s ? coldStorageKind(s.attributes, u) : undefined;
    if (!kind) return undefined;
    const [lo, hi] = coldBand(kind, u);
    const f = (v: number): string => formatNumber(this.hass!, v, 0);
    return { lo, hi, label: this._t('cold.band', { lo: f(lo), hi: `${f(hi)} ${u}` }) };
  }

  /** configured extra uptime plots (`uptime:`), e.g. "Internet" from a WAN latency sensor's availability */
  protected _extraUptime(series: SeriesSpec[]): SeriesSpec[] {
    const hass = this.hass!;
    return (this._model?.uptime ?? [])
      .filter((u) => hass.states[u.entity] && !series.some((sp) => sp.role === 'uptime' && sp.entity === u.entity))
      .map((u) => {
        const link = this._isLink(u.entity);
        const title = u.name ?? shortName(hass, u.entity);
        return { entity: u.entity, label: title, title, fullName: this._full(u.entity), role: 'uptime' as const, reach: !link, fixedTitle: true, icon: 'mdi:web', upLabel: this._t('sheet.uptime_up') };
      });
  }

  /** kind of a connection uptime – one wording for all: WLAN, cloud, network, reachability */
  protected _linkKind(sp: SeriesSpec): 'reach' | 'cloud' | 'wlan' | 'net' | 'active' {
    if (sp.reach) return 'reach';
    if (sp.entity.startsWith('switch.') || sp.entity.startsWith('input_boolean.')) return 'active';
    const text = `${sp.entity} ${this._full(sp.entity)}`;
    if (/cloud/i.test(text)) return 'cloud';
    if (/wi-?fi|wlan|wireless/i.test(text)) return 'wlan';
    return 'net';
  }

  /** uptime plots get uniform titles ("WLAN-Verbindung", "Erreichbarkeit" …), the device name only when needed */
  protected _uniformLinks(series: SeriesSpec[]): SeriesSpec[] {
    const hass = this.hass!;
    const ups = series.filter((sp) => sp.role === 'uptime');
    const kinds = ups.map((sp) => this._linkKind(sp));
    const devName = (sp: SeriesSpec): string => {
      const dev = hass.entities?.[sp.entity]?.device_id;
      return (dev ? deviceName(hass.devices?.[dev]) : undefined) ?? shortName(hass, sp.entity);
    };
    // several of one kind: tell them apart by device – without the words all of them share ("Links" / "Rechts")
    const names = new Map<string, string>();
    for (const kind of new Set(kinds)) {
      const same = ups.filter((_, i) => kinds[i] === kind);
      if (same.length < 2) continue;
      stripCommon(same.map(devName)).forEach((n, j) => names.set(same[j].entity, n));
    }
    return series.map((sp) => {
      const i = ups.indexOf(sp);
      if (i < 0 || sp.fixedTitle) return sp;
      const kind = kinds[i];
      const base = this._t(`sheet.link_${kind}`);
      const label = names.has(sp.entity) ? `${base} · ${names.get(sp.entity)}` : base;
      return { ...sp, label, title: label, icon: LINK_ICONS[kind], ...(kind === 'active' ? { upLabel: this._t('sheet.active_up') } : {}) };
    });
  }

  /** the clients list for a sheet that shows the configured clients count */
  protected _clientList(entities: string[]): SheetRequest['clients'] {
    const c = this._model?.clients;
    if (!c || !entities.includes(c.entity)) return undefined;
    const hass = this.hass!;
    const dev = hass.entities?.[c.entity]?.device_id;
    // value: configured, else the device's MAC – from the registry, or from its own router tracker
    const tracker = dev ? (this._batteries.all.get(dev) ?? []).find((e) => e.startsWith('device_tracker.') && hass.states[e]?.attributes.mac) : undefined;
    const value = c.value ?? deviceMac(dev ? hass.devices?.[dev] : undefined) ?? (tracker ? String(hass.states[tracker].attributes.mac) : undefined);
    return value ? { attribute: c.attribute, value } : undefined;
  }

  protected _request(title: string, facet: Facet, controls: ControlSpec[], series: SeriesSpec[], entities: string[]): SheetRequest {
    return {
      clients: this._clientList(entities),
      title,
      subtitle: this._cardName(),
      facet,
      controls,
      series: this._uniformLinks([...series, ...this._extraUptime(series)]),
      entities: [...new Set(entities)],
      icon: this._roomIcon(),
      onDevice: (key) => this._showDevice(key),
      staleHours: this._model!.staleHours,
      health: (ids) => this._health(ids),
      ...this._cardWords(),
      windowIds: this._windowIds(),
    };
  }

  /** window contacts of the room – with one, a window message names none (#221) */
  protected _windowCount(): number {
    return new Set(this._windowIds()).size;
  }

  protected _channelRequest(
    chs: Channel[],
    title: string,
    signals: string[] = [],
    opts: { groupStart?: number; multi?: boolean; climate?: boolean } = {},
  ): SheetRequest {
    const controls: ControlSpec[] = [];
    const series: SeriesSpec[] = [];
    const entities: string[] = [];
    const multi = opts.multi ?? chs.length > 1;
    const g0 = opts.groupStart ?? 0;
    chs.forEach((ch, i) => {
      const src = ch.climate ?? ch.current ?? '';
      // room-climate sheet: the panel is "Temperatur" (per channel name only when there are several)
      const name = ch.name ?? (multi ? shortName(this.hass!, src) : this._t(opts.climate ? 'sheet.temperature' : 'sheet.current'));
      const target = `${this._t('ui.target')}${multi ? ` ${name}` : ''}`;
      if (ch.climate) {
        controls.push({ kind: 'climate', entity: ch.climate, label: multi ? name : undefined });
        series.push({ entity: ch.climate, attribute: 'current_temperature', label: name, fullName: this._full(ch.climate), role: 'current', group: g0 + i, temperature: true, unit: '°', icon: 'mdi:thermometer', band: this._coldBand(ch.climate) });
        series.push({ entity: ch.climate, attribute: 'temperature', label: target, fullName: `${this._t('ui.target')} · ${this._full(ch.climate)}`, role: 'target', group: g0 + i, temperature: true, unit: '°' });
        entities.push(ch.climate);
      }
      if (ch.current) {
        series.push({ entity: ch.current, label: name, fullName: this._full(ch.current), role: 'current', group: g0 + i, temperature: true, unit: '°', icon: 'mdi:thermometer' });
        entities.push(ch.current);
      }
      if (ch.target) {
        const c = this._controlFor(ch.target);
        if (c) controls.push({ ...c, label: multi ? name : undefined, ...(opts.climate ? { setpoint: true } : {}) });
        series.push({ entity: ch.target, attribute: ch.target.startsWith('climate.') ? 'temperature' : undefined, label: target, fullName: this._full(ch.target), role: 'target', group: g0 + i, temperature: true, unit: '°' });
        entities.push(ch.target);
      }
      series.push(...this._laneSeries(ch.actuators?.members ?? []));
      entities.push(...(ch.actuators?.members.map((m) => m.entity) ?? []));
    });
    signals.forEach((id) => {
      series.push({ entity: id, label: shortName(this.hass!, id), fullName: this._full(id), role: 'timeline', icon: this._iconFor(id) });
      entities.push(id);
    });
    const valves = chs.flatMap((ch) => ch.actuators?.members.map((m) => m.entity) ?? []);
    // element sheets (fridge …): the devices themselves too; the room climate sheet only its valves
    if (!opts.climate) valves.push(...chs.flatMap((ch) => [ch.climate, ch.current].filter((x): x is string => !!x)), ...signals);
    return this._request(title, controls.length ? 'control' : 'history', controls, this._withReach(series, valves), entities);
  }

  /**
   * The header's detail window – one for all header values, however many (concept §9.3): temperature, humidity and
   * valves share a time axis and reading line, because they depend on each other (heating lowers relative humidity);
   * a device card's values (battery, charge, discharge …) likewise. One way only, so every header option works everywhere.
   */
  /** what the header says right now (traffic light, humidity/CO₂, hint line, own colour rules) – the card fills it in (C1) */
  protected _headerReasons(): Reason[] {
    return [];
  }

  protected _headerSheet(facet: Facet): SheetRequest {
    const hass = this.hass!;
    const header = this._model!.header;
    const channelCount = header.filter((h) => h.kind === 'channel').length;
    const controls: ControlSpec[] = [];
    const series: SeriesSpec[] = [];
    const entities: string[] = [];
    let group = 0;
    let rhSource: { entity: string; attribute?: string } | undefined;
    // temperature source for computed absolute humidity: the first channel's actual value
    const firstCh = header.find((h): h is HeaderChannel => h.kind === 'channel')?.channel;
    const roomTemp = firstCh?.climate
      ? { entity: firstCh.climate, attribute: 'current_temperature' }
      : firstCh?.current
        ? { entity: firstCh.current }
        : undefined;
    // entities that a header value already charts as a detail (laden/entladen in one chart) get no second chart
    const inDetails = new Set(header.flatMap((h) => (h.kind === 'value' ? [...(h.details ?? []).flat(), ...(h.lanes ?? []).map((m) => m.entity)] : [])));
    const extras: SeriesSpec[] = [];
    for (const h of header) {
      if (h.kind === 'value') {
        const x = this._headerExtras(h, 100 + group * 10);
        extras.push(...x.series);
        controls.push(...x.controls);
        entities.push(...x.entities);
      }
      if (h.kind === 'value' && (inDetails.has(h.entity) || h.chart === false)) {
        const ctl = this._controlFor(h.entity);
        if (ctl) controls.push(ctl);
        entities.push(h.entity);
        continue;
      }
      if (h.kind === 'channel') {
        const title = h.channel.name ?? shortName(hass, h.channel.climate ?? h.channel.current ?? '');
        const r = this._channelRequest([h.channel], title, [], { groupStart: group++, multi: channelCount > 1, climate: true });
        if (channelCount > 1) for (const sp of r.series) if (sp.role === 'current') sp.title = `${this._t('sheet.temperature')} · ${sp.label}`;
        controls.push(...r.controls);
        series.push(...r.series);
        entities.push(...r.entities);
        continue;
      }
      const unitInfo = this._unitInfo(h.entity, h.attribute);
      const out = isOutdoorValue(h);
      const isRh = this._isHumidity(h.entity, h.attribute, unitInfo.unit);
      const label =
        h.name ??
        (out ? this._t(isRh ? 'sheet.outdoor_humidity' : h.outdoor === 'temperature' || h.attribute === 'temperature' ? 'sheet.outdoor_temp' : 'sheet.outdoor') : isRh ? this._t('sheet.humidity') : shortName(hass, h.entity));
      const ctl = this._controlFor(h.entity);
      if (ctl) controls.push(ctl);
      const sp = this._seriesFor(h.entity, label, h.attribute);
      entities.push(h.entity);
      if (sp.role === 'timeline') {
        series.push(sp);
        continue;
      }
      const g = group++;
      // outdoor humidity: plain line – no indoor comfort band, never the room's humidity
      const humid = isRh && !out;
      series.push({ ...sp, group: g, ...unitInfo, comfort: humid || undefined, icon: isRh ? 'mdi:water-percent' : sp.icon });
      if (humid && !rhSource) rhSource = { entity: h.entity, attribute: h.attribute };
      if (h.absoluteHumidity === 'computed') {
        const temp = roomTemp ?? (h.entity.startsWith('climate.') ? { entity: h.entity, attribute: 'current_temperature' } : undefined);
        if (temp) {
          series.push({
            entity: h.entity,
            label: this._t('sheet.abs_humidity'),
            fullName: this._t('sheet.abs_humidity_computed'),
            role: 'line',
            group: g,
            unit: 'g/m³',
            secondary: true,
            icon: 'mdi:water-outline',
            derive: { kind: 'abs_humidity', temp, rh: { entity: h.entity, attribute: h.attribute } },
          });
          entities.push(temp.entity);
        }
      } else if (h.absoluteHumidity) {
        const id = h.absoluteHumidity;
        series.push({
          entity: id,
          label: this._t('sheet.abs_humidity'),
          fullName: this._full(id),
          role: 'line',
          group: g,
          // always g/m³ like the computed line – some sensors report mg/m³ or kg/m³
          unit: 'g/m³',
          factor: absHumidityFactor(hass.states[id]?.attributes.unit_of_measurement),
          secondary: true,
          icon: 'mdi:water-outline',
        });
        entities.push(id);
      }
    }
    // elements marked room_climate (curtain, window …): control, timeline, devices
    for (const el of this._model!.elements) {
      if (!el.roomClimate || el.kind !== 'value') continue;
      const label = el.name ?? shortName(hass, el.entity);
      const ctl = this._controlFor(el.entity);
      if (ctl) controls.push({ ...ctl, label });
      const sp = this._seriesFor(el.entity, label, el.attribute);
      series.push(sp.role === 'timeline' ? sp : { ...sp, group: group++, ...this._unitInfo(el.entity, el.attribute) });
      entities.push(el.entity);
    }
    // window contacts of the room (`windows:` and window circles): open/closed on the same time axis (#147) –
    // doors stay out, they hardly change the room climate. No reachability bar of their own (not in `entities`).
    for (const id of this._climateWindows()) {
      if (series.some((sp) => sp.entity === id)) continue;
      series.push(this._seriesFor(id, shortName(hass, id)));
    }
    series.push(...extras);
    // a single value (PV total, clients …): titled by its device ("USW Ultra"), not by the value
    const only = header.length === 1 && header[0].kind === 'value' ? header[0] : undefined;
    const onlyDev = only ? hass.entities?.[only.entity]?.device_id : undefined;
    const title = channelCount
      ? this._t('sheet.climate')
      : only
        ? ((onlyDev ? deviceName(hass.devices?.[onlyDev]) : undefined) ?? only.name ?? shortName(hass, only.entity))
        : this._cardName();
    // one control per entity – the humidity header value often is the same climate entity as the channel
    const seen = new Set<string>();
    const uniq = controls.filter((c) => !seen.has(c.entity) && !!seen.add(c.entity));
    // no climate (device card: RX/TX, any value header): the devices' connection at the bottom, as everywhere
    // extras (totals, house demand of the system device …) are no device of this card: no reachability chart for them
    const tileIds = new Set(header.flatMap((h) => (h.kind === 'value' ? [...(h.tiles ?? []), ...(h.lanes ?? []).map((m) => m.entity), ...(h.details ?? []).flat()].filter((e) => !header.some((o) => o.kind === 'value' && o.entity === e)) : [])));
    const req = this._request(title, facet, uniq, channelCount ? series : this._withReach(series, this._headerReachIds(entities.filter((e) => !tileIds.has(e)))), entities);
    // status pill: what the heating does right now (first channel)
    let status: SheetRequest['status'];
    if (firstCh) {
      const act = activity(hass.states, firstCh, this._readChannel(firstCh));
      if (act === 'heating') status = { text: this._t('ui.heating'), icon: 'mdi:fire', tone: 'warm' };
      else if (act === 'cooling') status = { text: this._t('ui.cooling'), icon: 'mdi:snowflake', tone: 'cold' };
    }
    // the reason for the temperature icon's colour, readable on touch screens too
    const firstH = header.find((h): h is HeaderChannel => h.kind === 'channel');
    const [regCls, regText] = firstH ? this._regulationTone(firstH, this._readChannel(firstH.channel)) : [];
    const regulation = regCls && regText ? { tone: regCls.replace('tone-', '') as 'ok' | 'warn' | 'crit', text: regText } : undefined;
    // no heating channel (cellar, garage): a plain temperature value in the header still allows the mould estimate
    const plainTemp = header.find(
      (h): h is HeaderValue => h.kind === 'value' && !h.attribute && !isOutdoorValue(h) && (hass.states[h.entity]?.attributes.device_class === 'temperature' || ['°C', '°F'].includes(String(hass.states[h.entity]?.attributes.unit_of_measurement))),
    );
    const tempSrc =
      roomTemp ??
      (rhSource?.entity.startsWith('climate.') ? { entity: rhSource.entity, attribute: 'current_temperature' } : undefined) ??
      (plainTemp ? { entity: plainTemp.entity } : undefined);
    const kind = this._roomKind();
    const unheated = kind === 'unheated';
    return {
      ...req,
      dial: true,
      comfortTemp: this._tempSettings().comfortTemp,
      subtitle: (channelCount || only) && title !== this._cardName() ? this._cardName() : undefined,
      facet: controls.length || facet !== 'control' ? facet : 'history',
      status,
      regulation,
      reasons: this._headerReasons(),
      climate: tempSrc && rhSource && kind !== 'outdoor' ? { temp: tempSrc, rh: rhSource, outdoor: this._model!.outdoor, surfaceFactor: this._model!.surfaceFactor, unheated, ...(this._openWindow() ? { windowOpen: true } : { airing: this._airing()?.detail }) } : undefined,
    };
  }

  protected _isHumidity(entity: string, attribute: string | undefined, unit: string | undefined): boolean {
    if (attribute) return /humid/.test(attribute);
    return this.hass!.states[entity]?.attributes.device_class === 'humidity' || (unit === '%' && /humid|feucht/i.test(entity));
  }

  /** unit for axis/readout of a header value: from the entity, or guessed from the attribute name */
  protected _unitInfo(entity: string, attribute?: string): { unit?: string; temperature?: boolean } {
    const s = this.hass!.states[entity];
    const raw = attribute
      ? /temp/.test(attribute)
        ? '°C'
        : /humid/.test(attribute)
          ? '%'
          : undefined
      : (s?.attributes.unit_of_measurement as string | undefined);
    if (raw === '°C' || raw === '°F' || raw === 'K') return { unit: '°', temperature: true };
    return { unit: raw };
  }

  /** header tap/long-press: combined room-climate sheet when there are several header values */
  /** a header value's extras for its detail window: lanes, more charts (inner lists share one), tiles, settings */
  /** an element's detail window: its own chart, its details and valves – or the room climate it belongs to */
  protected _elementRequest(el: ValueElement): SheetRequest {
    const hass = this.hass!;
    const ctl = this._controlFor(el.entity);
    const facet: Facet = ctl ? 'control' : 'history';
    if (el.roomClimate && this._model!.header.length) return this._headerSheet(facet);
    const label = el.name ?? shortName(hass, el.entity);
    // sheet title: the device ("USW Ultra 60W", not "Zustand"); an own name wins; the room is the subtitle
    const devId = hass.entities?.[el.entity]?.device_id;
    const title = el.name ?? (devId ? deviceName(hass.devices?.[devId]) : undefined) ?? label;
    const ids = [el.entity, ...el.details, ...el.actuators];
    const s = hass.states[el.entity];
    const why = s && !isUnavailable(s) ? this._valueReason(el, this._colorRule(el), s) : undefined;
    const req = this._request(
      title,
      facet,
      ctl ? [ctl] : [],
      this._withReach(
        [
          ...(this._isSignal(el.entity, el.attribute) ? [] : [{ ...this._seriesFor(el.entity, label, el.attribute), ...(el.unit ? { unit: el.unit } : {}) }]),
          // details: each in its own panel (uptime for connections, a line for numbers)
          ...this._detailSeries(el.details.map((d) => [d]), 2),
          // actuators: one opening band per valve (like the heating channels)
          ...this._laneSeries(el.actuators.map((entity) => ({ entity }))),
        ],
        ids,
      ),
      ids,
    );
    return why ? { ...req, reasons: [why] } : req;
  }

  /** bands in the detail window – valves (opening 0 … 100 %) or, with `part`, a value's parts (`lanes`): one builder for all */
  protected _laneSeries(members: MemberRef[], part?: { title?: string }): SeriesSpec[] {
    const lbls = this._laneLabels(members);
    return members.map((m, k) => ({
      entity: m.entity,
      label: lbls[k],
      fullName: this._full(m.entity),
      role: 'lane' as const,
      ...(part ? { part: true, ...(part.title ? { title: part.title } : {}), ...this._unitInfo(m.entity) } : { icon: 'mdi:pipe-valve' }),
      ...(m.color ? { color: colorToCss(m.color) } : {}),
    }));
  }

  /** further charts (`details` of elements and header values): one per group, entities of an inner list share one */
  protected _detailSeries(groups: string[][], groupStart: number): SeriesSpec[] {
    const hass = this.hass!;
    return groups.flatMap((g, k) =>
      g.map((d) => {
        const sp = { ...this._seriesFor(d, shortName(hass, d)), ...this._unitInfo(d), group: groupStart + k };
        return g.length > 1 ? { ...sp, title: g.map((x) => shortName(hass, x)).join(' · ') } : sp;
      }),
    );
  }

  protected _headerExtras(h: HeaderValue, groupStart: number): { series: SeriesSpec[]; controls: ControlSpec[]; entities: string[]; groups: number } {
    const hass = this.hass!;
    const lanes = h.lanes ?? [];
    const groups = h.details ?? [];
    const tiles = h.tiles ?? [];
    const series: SeriesSpec[] = [
      ...this._laneSeries(lanes, { title: h.lanesTitle }),
      ...this._detailSeries(groups, groupStart),
      ...tiles.map((t) => {
        const look = h.tileLooks?.[t];
        return { entity: t, label: look?.name ?? shortName(hass, t), fullName: this._full(t), role: 'tile' as const, icon: look?.icon ?? this._iconFor(t), tileValue: look?.value, tileTotal: look?.total, ...this._unitInfo(t) };
      }),
    ];
    const controls = (h.controls ?? []).flatMap((c) => {
      const spec = this._controlFor(c.entity);
      return spec ? [{ ...spec, ...(c.name ? { label: c.name } : {}), ...(c.when ? { when: c.when } : {}) }] : [];
    });
    return { series, controls, entities: [...lanes.map((m) => m.entity), ...groups.flat(), ...tiles], groups: groups.length };
  }

  // ---------- header ----------

  /** temperature header: icon shows whether the room controller holds the setpoint (comfort channels only) – and frost (#201) */
  protected _regulationTone(h: HeaderChannel, r: ReturnType<typeof readChannel>): [string?, string?] {
    const reasons = [...this._channelExtras(h), ...this._regulationReasons(h, r)];
    if (!reasons.length) return [];
    this._note(reasons);
    return [`tone-${worstSeverity(reasons.map((x) => x.severity))}`, reasons.map((x) => this._reasonText(x)).join(' · ')];
  }

  /** further reasons in a temperature channel's colour – the room card adds frost (#201) */
  protected _channelExtras(_h: HeaderChannel): Reason[] {
    return [];
  }

  /** the traffic light's reasons for a heating channel – [] when there is none (not a comfort channel, heating off) */
  protected _regulationReasons(h: HeaderChannel, r: ReturnType<typeof readChannel>): Reason[] {
    if (h.semantics !== 'comfort') return [];
    const hass = this.hass!;
    const climate = h.channel.climate ? hass.states[h.channel.climate] : undefined;
    // heating switched off: no traffic light (nothing is supposed to happen)
    if (climate?.state === 'off') return [];
    const act = activity(hass.states, h.channel, r, h.tolerance);
    const cool = climate ? canCool(climate.attributes.hvac_modes) : true;
    const season = this._season();
    const m = this._model!;
    // behaviour over the window (radiator 1 h, floor heating 3 h): brief excursions vs. not reaching the setpoint
    const src = h.channel.current ?? h.channel.climate;
    const srcAttr = h.channel.current ? undefined : 'current_temperature';
    const pts = src ? recentTemps(hass, src, srcAttr, m.regulationWindow, this._tick) : undefined;
    // in °C like the limits: band 0.5 K, slope in K/h (#202)
    const c = (v: number): number => toCelsius(v, r.unit);
    const trend = pts && r.target !== undefined ? trendOf(pts.map((p) => ({ ...p, v: c(p.v) })), c(r.target), REGULATION_OK, Date.now(), m.regulationWindow) : undefined;
    const settling = r.target !== undefined && this._targetChanged(h, r.target, m.regulationWindow);
    const win = this._openWindow();
    const outdoor = m.outdoor === false ? undefined : findOutdoor(hass.states, m.outdoor);
    // the decision lives in the core (B2): here only the facts
    const reasons = regulationReasons({
      reading: r,
      act,
      canCool: cool,
      season,
      trend,
      settling,
      minSlope: HEATING_SYSTEMS[m.heatingSystem].minSlope,
      window: win ? { entity: win, openMin: this._openMin(win) } : undefined,
      windowClosedRecently: !win && this._windowClosedRecently(),
      stuckHours: Math.round(m.stuckAfter / 3_600_000),
      stuck: src ? (dir) => this._stuck(h, src, srcAttr, dir) : undefined,
      shade: m.elements.some((e) => e.kind === 'value' && e.entity.startsWith('cover.')),
      outdoor: outdoor?.temp,
      // summer heat: airing only when the forecast says it is ≥ 5 K cooler – the hint line's rule (#186)
      airing: () => (r.current !== undefined ? this._airingInfo(r.current) : undefined),
      now: Date.now(),
    });
    return reasons;
  }

  // ---------- kind of room (#193) ----------

  /** a heating channel in the header = a thermostat HA can judge */
  protected _hasThermostat(): boolean {
    return this._model!.header.some((h) => h.kind === 'channel');
  }

  /** heated, unheated or outdoor: set by hand, else with a thermostat heated, without one unheated – quiet by default */
  protected _roomKind(): RoomKind {
    const t = this._model!.roomType;
    return t !== 'auto' ? t : this._hasThermostat() ? 'heated' : 'unheated';
  }

  /**
   * The room temperature: the first heating channel, else a plain temperature value in the header (cellar, garage).
   * `value` in the unit HA shows, `c` in °C for the limits.
   */
  protected _roomTemp(): { value: number; c: number; unit: string; entity?: string } | undefined {
    const hass = this.hass!;
    const m = this._model!;
    const ch = m.header.find((h): h is HeaderChannel => h.kind === 'channel');
    if (ch) {
      const r = this._readChannel(ch.channel);
      if (r.current === undefined || r.unavailable) return undefined;
      const unit = r.unit ?? tempUnit(hass);
      return { value: r.current, c: toCelsius(r.current, unit), unit, entity: r.sourceId ?? ch.channel.current ?? ch.channel.climate };
    }
    const plain = this._plainTemp();
    const s = plain ? hass.states[plain.entity] : undefined;
    const v = s && !isUnavailable(s) ? num(s.state) : undefined;
    if (!plain || v === undefined) return undefined;
    const unit = String(s!.attributes.unit_of_measurement ?? tempUnit(hass));
    return { value: v, c: toCelsius(v, unit), unit, entity: plain.entity };
  }

  /** a plain room temperature value in the header (no attribute, not outdoor) */
  protected _plainTemp(): HeaderValue | undefined {
    const hass = this.hass!;
    return this._model!.header.find(
      (h): h is HeaderValue =>
        h.kind === 'value' && !h.attribute && !isOutdoorValue(h) && (hass.states[h.entity]?.attributes.device_class === 'temperature' || ['°C', '°F'].includes(String(hass.states[h.entity]?.attributes.unit_of_measurement))),
    );
  }

  /**
   * Was the setpoint different at some point within the window (changed by hand, schedule, night setback
   * ending)? Then the room had no time yet to follow – the window starts with the new setpoint.
   */
  protected _targetChanged(h: HeaderChannel, target: number, windowMs: number): boolean {
    const hass = this.hass!;
    const tick = (): void => {
      this._tick();
    };
    const pts = h.channel.target
      ? recentTemps(hass, h.channel.target, undefined, windowMs, tick)
      : h.channel.climate
        ? recentTemps(hass, h.channel.climate, 'temperature', windowMs, tick)
        : undefined;
    // unknown yet (loading): assume settling rather than a false red
    if (!pts) return true;
    const t0 = Date.now() - windowMs;
    const before = [...pts].reverse().find((p) => p.t <= t0);
    return [...(before ? [before] : []), ...pts.filter((p) => p.t > t0)].some((p) => Math.abs(p.v - target) > 0.05);
  }

  /** first open window/door contact of the room: `windows:` plus the window contacts on the card */
  protected _openWindow(): string | undefined {
    const hass = this.hass!;
    return this._windowIds().find((id) => hass.states[id]?.state === 'on');
  }

  /** window/door contacts of the room: `windows:` plus the window contacts on the card */
  protected _windowIds(): string[] {
    const hass = this.hass!;
    const ids = [...this._model!.windows, ...[...this._cardIds].filter((id) => hass.states[id]?.attributes.device_class === 'window')];
    return ids.filter((id) => id.startsWith('binary_sensor.'));
  }

  /** window contacts shown in the room-climate history: like `_windowIds()`, without doors */
  protected _climateWindows(): string[] {
    const hass = this.hass!;
    return [...new Set(this._windowIds())].filter((id) => !DOOR_CLASSES.has(hass.states[id]?.attributes.device_class as string));
  }

  /** minutes since the window opened */
  protected _openMin(id: string): number {
    const t = Date.parse(this.hass!.states[id]?.last_changed ?? '');
    return Number.isFinite(t) ? Math.max(0, Math.round((Date.now() - t) / 60000)) : 0;
  }

  // ---------- window open too long (test round 0.9.6) ----------

  private _winTimer?: number;
  private _winAt?: number;

  private _outdoorTemp(): number | undefined {
    const m = this._model!;
    return m.outdoor === false ? undefined : findOutdoor(this.hass!.states, m.outdoor)?.temp;
  }

  /**
   * A window contact on the card without a look of its own: open is fine for shock ventilation; in the heating
   * season longer than twice that is yellow – the same limit and sentence as the room's traffic light.
   */
  protected _windowLong(entity: string): Reason | undefined {
    const s = this.hass!.states[entity];
    if (!entity.startsWith('binary_sensor.') || s?.state !== 'on' || !this._windowWatch()) return undefined;
    // the circle: window contacts only; the room's own `windows:` list may hold others
    if (s.attributes.device_class !== 'window' && !this._model!.windows.includes(entity)) return undefined;
    const outdoor = this._outdoorTemp();
    const open = this._openMin(entity);
    if (open <= airingLimitMinutes(outdoor)) return undefined;
    // unheated (cellar, garage): only against frost outside – the pipes (#193)
    if (this._roomKind() === 'unheated') return { code: 'climate.window_frost', severity: 'warn', entity, values: { open_min: open } };
    const airing = airingMinutes(outdoor);
    return { code: 'regulation.window_long', severity: 'warn', entity, values: { open_min: open, ...(airing ? { airing } : {}) } };
  }

  /** when an open window counts: heated rooms in the heating season, unheated rooms only at frost outside (#193) */
  private _windowWatch(): boolean {
    const kind = this._roomKind();
    if (kind === 'heated') return this._season() !== 'summer';
    const out = this._outdoorTemp();
    return kind === 'unheated' && out !== undefined && out <= 0;
  }

  protected override _elColor(el: ValueElement, s: HassEntity): string | undefined {
    const own = super._elColor(el, s);
    if (own !== undefined || el.color || el.states) return own;
    return this._windowLong(el.entity) ? 'warn' : undefined;
  }

  protected override _valueReason(
    x: { entity: string; attribute?: string; unit?: string; states?: ValueElement['states'] },
    rule: ColorRule | undefined,
    s: HassEntity,
  ): Reason | undefined {
    const long = !rule && !x.states ? this._windowLong(x.entity) : undefined;
    return long ?? super._valueReason(x, rule, s);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this._scheduleWindow();
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this._winTimer);
    this._winAt = undefined;
  }

  /**
   * One timer only while a window is open (no lasting timer per card): wake up when it crosses the airing limit, so
   * the window circle and the room's traffic light turn yellow on time – not only at the next state change.
   */
  private _scheduleWindow(): void {
    const hass = this.hass;
    let next: number | undefined;
    if (hass && this._model && this._windowWatch()) {
      const limit = airingLimitMinutes(this._outdoorTemp());
      for (const id of new Set(this._windowIds())) {
        const s = hass.states[id];
        if (s?.state !== 'on') continue;
        const t = Date.parse(s.last_changed) + (limit + 0.5) * 60_000 + 1_000;
        if (t > Date.now() && (next === undefined || t < next)) next = t;
      }
    }
    if (next === this._winAt) return;
    clearTimeout(this._winTimer);
    this._winAt = next;
    if (next !== undefined)
      this._winTimer = window.setTimeout(() => {
        this._winAt = undefined;
        this._tick();
      }, next - Date.now());
  }

  /** a window of the room closed within the last 30 minutes (the room is still recovering from airing) */
  protected _windowClosedRecently(): boolean {
    const hass = this.hass!;
    return this._windowIds().some((id) => {
      const st = hass.states[id];
      const t = Date.parse(st?.last_changed ?? '');
      return st?.state === 'off' && Number.isFinite(t) && Date.now() - t < WINDOW_GRACE_MS;
    });
  }

  /** setpoint held within stuck_after? from the HA history of actual and target (hourly cache) */
  protected _stuck(h: HeaderChannel, src: string, srcAttr: string | undefined, dir: 'heat' | 'cool'): { stuck: boolean; lastAt?: number } | undefined {
    const hass = this.hass!;
    const m = this._model!;
    const tick = (): void => {
      this._tick();
    };
    const win = m.stuckAfter;
    const curRaw = dayHistory(hass, src, !!srcAttr, win, tick);
    let cur: Point[] | undefined;
    let tgt: Point[] | undefined;
    if (curRaw) cur = parseSeries(curRaw, srcAttr);
    if (h.channel.target) {
      const t = dayHistory(hass, h.channel.target, false, win, tick);
      if (t) tgt = parseSeries(t);
    } else if (h.channel.climate) {
      const c = h.channel.climate === src ? curRaw : dayHistory(hass, h.channel.climate, true, win, tick);
      if (c) tgt = parseSeries(c, 'temperature');
    }
    if (!cur || !tgt) return undefined;
    const now = Date.now();
    // actual and target in the same unit: the 0.5 K band in it (#202)
    const res = reachHistory(cur, tgt, dir, REGULATION_OK * perK(tempUnit(hass)), now);
    return { stuck: isStuck(res, now, win), lastAt: res.lastAt };
  }

  /**
   * summer airing advice (#137): the next stretch within 24 h in which it is ≥ 5 K cooler outside than in the room,
   * from the hourly forecast of the weather entity. undefined = not summer, hint off, no forecast or no such stretch.
   */
  protected _airing(): { text: string; detail: string } | undefined {
    const hass = this.hass!;
    const m = this._model!;
    // cooling by airing is for living rooms – a cellar aired on a warm day only gets damp (#193)
    if (!m.hints.includes('airing') || this._season() !== 'summer' || this._roomKind() !== 'heated') return undefined;
    const indoor = this._roomTemp()?.value;
    const out = m.outdoor === false ? undefined : findOutdoor(hass.states, m.outdoor);
    if (indoor === undefined || !out?.entity.startsWith('weather.')) return undefined;
    const hours = hourlyForecast(hass, out.entity, this._tick);
    const now = Date.now();
    // forecast and room in the user's unit: the 5 K in it (#202)
    const w = hours ? airingWindow(hours, indoor, now, AIRING_DELTA * perK(tempUnit(hass))) : undefined;
    if (!w) return undefined;
    const lang = hass.locale?.language ?? hass.language;
    const text =
      w.from <= now
        ? w.open
          ? this._t('airing.now')
          : this._t('airing.now_until', { time: hourLabel(w.to, lang) })
        : this._t(sameDay(w.from, now) ? 'airing.from' : 'airing.from_tomorrow', { time: hourLabel(w.from, lang) });
    const u = tempUnit(hass);
    const detail = this._t('airing.detail', { out: `${formatNumber(hass, w.coolest, 1)} ${u}`, in: `${formatNumber(hass, indoor, 1)} ${u}` });
    return { text, detail: `${text} – ${detail}` };
  }

  /**
   * the next airing window (≥ 5 K cooler outside, 24 h) from the weather forecast; null = none, undefined = no forecast.
   * `indoor` in the unit HA shows, like the forecast.
   */
  protected _airingInfo(indoor: number): { now: boolean; from: number; tomorrow: boolean } | null | undefined {
    const hass = this.hass!;
    const m = this._model!;
    const out = m.outdoor === false ? undefined : findOutdoor(hass.states, m.outdoor);
    if (!out?.entity.startsWith('weather.')) return undefined;
    const hours = hourlyForecast(hass, out.entity, this._tick);
    if (!hours) return undefined;
    const now = Date.now();
    const w = airingWindow(hours, indoor, now, AIRING_DELTA * perK(tempUnit(hass)));
    return w ? { now: w.from <= now, from: w.from, tomorrow: !sameDay(w.from, now) } : null;
  }

  /** heating season: set by hand, or from the outdoor running mean (undefined = unknown → treated as heating) */
  protected _season(): Season | undefined {
    const m = this._model!;
    if (m.season !== 'auto') return m.season;
    const out = m.outdoor === false ? undefined : findOutdoor(this.hass!.states, m.outdoor);
    if (!out) return undefined;
    const mean = outdoorMean(this.hass!, out.entity, this._tick);
    return seasonOf(mean, this._tempSettings().heatingLimit);
  }
}

/** a measurement that reports often (state_class + unit) – its plain history is large */
function isBusy(hass: HomeAssistant, id: string): boolean {
  const a = hass.states[id]?.attributes;
  return !!a?.state_class && !!a?.unit_of_measurement;
}
