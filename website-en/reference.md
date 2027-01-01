---
description: "All YAML options of the Room Card, Device Card and Incident Card at a glance: type, default and meaning."
translation: "referenz/"
---

# Option reference

All options at a glance. In detail with examples on the pages for [header values](cards/header.md), [circles](cards/circles.md), [room climate](cards/room-climate.md), [health](cards/health.md) and [appearance](cards/appearance.md).

## Card

| Option | Description |
|---|---|
| `name` / `area` | Display name or area ID (one of the two is required) |
| `icon` | Room icon, e.g. `mdi:sofa` |
| `header` | Header values side by side; the first is the largest |
| `elements` | Circles: entity or channels |
| `arc` | `radial` only: how far the elements circle the room icon – `180` (default, half circle) · `270` (three quarters like a speedometer; header values below the circles; up to 9 elements) · `360` (full circle; header values small with icons below the icon; up to 10 elements, the hint line (mould risk) then only shows in the detail window). The card is only as tall as the circles need |
| `shape` | `radial` only: `card` (default, rectangular card) · `halo` – a round background that fades softly into the dashboard at the edge (theme background or glass stay); circles and text sit on top and may reach into the fade. Instead of the dog-ear a flip symbol ⇄ sits above the room icon and glows amber or red on problems. The back (devices) stays a normal card |
| `halo` | only with `shape: halo` – how strong the round disc is: `none` (default, no disc – the content sits right on the dashboard) · `soft` (a gentle glow; on plain dark themes faint rings may show) · `theme` (the theme's full card, e.g. glass – stronger). The glow right around the picture in the middle always stays. Themes can set the strength via `--arc-halo-opacity` (default 0.5) |
| `glow` | glow right around the picture or room icon in the middle (card and halo): `soft` (default, a subtle white) · `theme` (the theme's primary colour, theme variable `--arc-glow-color`) · `none` (no glow). The red border and the red glow of an alarm and the glows of the circles are not affected |
| `image` | `radial` only: picture instead of the icon in the centre, e.g. `/local/rooms/living_room.jpg`; fades softly outwards |
| `image_fit` | only with `image`: `contain` (default) – the whole picture, smaller in the centre, soft edge (product pictures, cut-out PNGs) · `cover` – fills the circle and fades outwards (room photos) |
| `image_style` | Pictures (centre and circles): `photo` (default) · `mono` (greyscale, calm) · `icon` (outline in the icon colour, looks like an icon – needs a PNG with a transparent background) |
| `scale` | Size of the content, `0.6` … `1.4` (default `1`) – font, circles, icon and spacing together; the card still fills its place in the grid. Combine with `grid_options.columns` (card width) and `size` (how much is shown) |
| `size` | `auto` (default, by card width: **l** from about 240 px, **s** below that, **xl** from about 600 px without halo) · fixed `s` · `m` · `l` · `xl`. radial: **xl** values left + circle right, **all** elements without “+n” (from 8 as a full ring, the card grows) · **l** circle on top, values below · **m** like l, without long circle texts and without the device card’s info line · **s** 2 circles + “+n”, main value only, the hint line with just the most important yellow or red message. So a warning is on the card in every size (except `arc: 360`). On narrow cards (`auto`, about 240–320 px, e.g. on a phone) the arc has at most 5 places, the rest goes into “+n” |
| `battery` | Battery entity/entities, e.g. of the wall thermostat (`binary_sensor` or `%` sensor). Only when weak: an empty-battery icon to the right of the header values (amber, < 10 % red); the device also appears on the back |
| `stale_hours` | A device counts as “silent” if it has not reported for this long (default `24`, `0` = off) – amber, badge 🕓, back side “last report … ago”. The newest report of **all** entities of the device counts (radio/diagnostic sensors too). Devices that naturally report rarely are learned from their 7-day history: limit = 2 × the longest usual gap (at most 7 days, never shorter than `stale_hours`). Only for devices that report regularly by themselves (sensors for temperature, humidity, air, illuminance, battery, signal, voltage) – curtains, switches or pumps nobody uses for days are never “silent”; for them only reachability counts |
| `view` | Start view: `values` (default) · `devices` |
| `show_name` | `true` (default) · `false` – hide the title line with name and icon |
| `header_icons` | `true` (default) · `false` – small icons in front of the header values (thermometer, drop …); override per header value with `icon: mdi:…` or hide with `icon: false` |
| `outdoor` | Weather entity (or outdoor sensor) for outdoor values (mould risk, airing hint, `outdoor:` header values). Without it the card searches by itself (`weather.forecast_home`, otherwise the first weather entity with temperature and humidity); `false` turns it off |
| `building` | Wall quality for the mould estimate at the coldest wall spot: `old` (not refurbished, DIN minimum, temperature factor 0.7) · `standard` (default, walls from about 1995, 0.8) · `insulated` (external insulation from about 10 cm, EnEV/GEG, 0.87). Or directly `surface_factor: 0.85` (0.5–0.95) |
| `season` | Heating season for the temperature traffic light: `auto` (default) · `heating` · `summer`. With `auto` from the running mean of the outdoor temperature over the last 7 days (weight 0.8 per day, EN 16798-1) against the heating limit: below it − 1 K heating season, above it + 1 K summer, in between the transition period |
| `hints` | What the line under the header values may show, as a list: `mould` (mould risk) · `airing` (airing advice in summer) · `pollen` (pollen in summer) · `air` (air quality: CO₂/humidity – air the room). Default: all; `hints: []` = no line. A hint only appears when there is data for it |
| `pollen` | pollen sensors, one per kind (e.g. DWD Pollenflug) – as entity id or `{ entity, name, icon }`. In summer the hint line shows the kinds with the highest level of the next 24 h (the higher of today = state and tomorrow = attribute `state_tomorrow`), only from “medium” on: amber from 2, red at 3. Short name from the display names (words shared at the start and end are dropped), icon from HA, else `mdi:flower-pollen`. Never affects the room status |
| `pollen_levels` | levels for amber and red, default `[2, 3]` (DWD scale 0–3) |
| `heating_limit` | Heating limit (daily mean outdoors, °C). Default by `building`: `old` 16 · `standard` 15 (VDI 3807/2067) · `insulated` 12 |
| `heating_system` | `radiator` (default) · `floor` (underfloor heating). The traffic light rates the control over a period: radiators 1 h (must rise by at least 0.2 K/h while correcting), underfloor heating 3 h (0.1 K/h) |
| `regulation_window` | Override the period for testing, e.g. `90min` or `2h` |
| `stuck_after` | “Does not reach the setpoint”: if, while correcting, the room never holds the setpoint valid at the time (night setback included) for one hour in a row within this period, the traffic light turns red (heating season, cooling) or amber (transition period). Default `24` (hours), `"36h"`, `false` = off. From the HA history, only for rooms that are currently correcting, at most once an hour |
| `windows` | Window/door contacts of the room; if one is open while the heating runs against it, the traffic light shows “window open – heating running!” (amber) instead of “too cold”. Window contacts (device class `window`) on the card count automatically · In the room-climate history every window contact shows as a timeline (open/closed); door contacts (`door`, `garage_door`) do not |
| `link` | Connection entity of the device if HA has none of its own – e.g. the “enabled” switch of a Wi-Fi network. Provides the uptime history (“active”: on/off), the flaky-connection check and the colour; while it is off, the device's other entities count as “off” instead of offline (clients of a switched-off guest network) |
| `arrange` | Order on the arc: `priority` (default – problems and important things on top) or `sequence` (left to right in the order of `elements`, e.g. PV1 … PV4) |
| `uptime` | Extra uptime histories at the bottom of every detail window of the card, e.g. the internet at the gateway: `[{ entity: sensor.gateway_wan_latency, name: Internet }]` – a connection entity by its state, anything else by availability (no latency values = no internet) |
| `clients` | List of connected devices in the detail window of a client counter: `{ entity: sensor.wifi_clients, attribute: essid, value: MyWiFi }` – all connected router trackers (`device_tracker`) whose attribute matches, with name and “since”, live from HA. For access points/switches `attribute: ap_mac` or `sw_mac` without `value`: the card uses the device's MAC |
| `comfort_temp` | Comfort range of the room temperature for the setpoint bar in the room-climate window, default `[20, 24]` (EN 16798-1, living rooms in the heating period); e.g. `[17, 20]` for the bedroom |

## Header value

Short form `sensor.xyz` or an object; for outdoor values `outdoor: temperature` or `outdoor: humidity` (same source as for mould risk, never comfort-rated) – see [header values](cards/header.md). Object options: `entity`, `attribute`, `name`, `icon`, `color`, `show`, `absolute_humidity`, `lanes`, `lanes_title`, `details`, `tiles`, `controls`, `chart`, `tap_action`, `hold_action`.

## Climate channel

`climate: climate.x` (reads current value, setpoint and humidity from one entity) **or** `current` + optional `target`; optional `actuators` (e.g. valves): entity, list or `{ group: [...], display: segments }`; members with a short name `{ entity, name: L }`.

## Circle (element)

- Entity: `entity`, optionally `attribute`, `name`, `icon`, `unit` (unit if the entity reports none, e.g. `'%'` for the duty cycle of an HmIP access point – display, axis and legend), `icon_off` (icon in the off/closed/inactive state, e.g. `mdi:lightbulb-off-outline`), `image` (picture instead of an icon in the circle, e.g. a device photo `/local/images/…png`), `image_style` (`photo` as is · `mono` calm grey · `icon` outline of the picture in the icon colour – best with a cut-out PNG; default: the card's value), `pulse` (copper pulse while the element is working – automatic for vacuum and lawn-mower robots while cleaning/mowing/returning; `pulse: true` for other active elements, `false` turns it off; colour `--arc-working-color`), `details` (more entities of the same device for the detail window – each with its own history, connections as uptime – and for the badge, e.g. cloud connection and network status of an access point), `actuators` (valves/actuators of the device – shown as opening bands in the detail window, e.g. all circuits of an underfloor-heating controller), `priority` (1–5), `show` (`always` | `active` | `problem`), `states` (own icon, text and colour per state, e.g. `standby: { icon: mdi:sleep, name: Sleep mode, color: neutral }` – also used by the timeline in the detail window), `show_state` (state text next to the icon; default: for values with a unit and for blinds/curtains, locks, vacuums, alarm panels, valves)
- Channels: `channels: [...]`, `tolerance`, `deviation_semantics`, `signals` (e.g. a door sensor: entity or `{entity, icon}`). While a signal is on, the circle turns yellow and shows its `icon`; it keeps its place

Actions: `tap_action`, `hold_action` – see [editor & actions](editor.md#actions).

## Incident Card and badge

`custom:not-another-incident-card` and `custom:not-another-incident-badge`, all optional – see [Incident Card](incident-card.md): `name`, `view` (`now` · `day` · `week`), `max`, `exclude`, `include`, `dashboard`; for the badge only `text`.

## Removed options

`layout` (circle layout only), `icon_position`, `remember_view`, `flip_animation`, `surface` (v0.4.58; always the theme background, opaque with “reduce transparency”), element groups (`group:` as an element; `actuators: { group: […] }` stays), element `flow` (energy flow – header values with a colour rule and `lanes` show more). If one of them is still in the YAML, the card shows a note.

## Building blocks at a glance

| I want to … | Option |
|---|---|
| show a circle only when something is going on | `show: active` (on/open/> 0) or `show: problem` |
| circles in a fixed order | `arrange: sequence` on the card |
| see what is going on in the whole house | [Incident Card](incident-card.md) |
| a colour by value / state | `color: { steps: [...] }` or `color: { state: {...} }` |
| a colour by another entity | `color: { entity: …, state: {...} }` |
| its own icon / text per state | `states:` on the element |
| compare parts over time | `lanes:` on the header value |
| more history in the detail window | `details:` on an element or header value |
| running totals (yield, savings) | `tiles:` on the header value |
| kWh in the chosen range (import, export) | `tiles:` with `value: range` |
| kWh from a power sensor (W) | `tiles:` with `value: energy` |
| operate a setting | `controls:` on the header value, optionally with `when` |
| switch only after a second tap | `confirm: true` |
| open another view / run a script | `tap_action` / `hold_action` (as in HA cards) |
| internet availability at the router | `uptime: [{ entity: …, name: Internet }]` |
| list connected devices | `clients:` |
