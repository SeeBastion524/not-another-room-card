---
description: "Karten für Home Assistant von einer KI schreiben lassen: Vorlage für ChatGPT, Claude oder Gemini und die vollständige YAML-Referenz zum Kopieren."
translation: "with-ai/"
---

# Mit KI bauen

Eine Karte in YAML schreibt eine KI (ChatGPT, Claude, Gemini …) in Sekunden – wenn sie weiß, welche Optionen es gibt. Dafür steht unten die vollständige Referenz zum Kopieren, erzeugt aus dem Quellcode der Karte.

## So geht's

1. **Referenz kopieren:** den Block unten (Knopf oben rechts im Block) in den Chat einfügen.
2. **Raum beschreiben und die Entity-IDs nennen** – aus *Entwicklerwerkzeuge → Zustände*. Ohne echte IDs erfindet die KI welche.
3. **Ergebnis einfügen:** Karte bearbeiten → *Im Code-Editor anzeigen* → YAML einfügen → speichern.
4. **Hinweise zurückgeben:** Passt etwas nicht, zeigt die Karte oben „Konfiguration prüfen“ mit der genauen Stelle – im Editor und auf der Karte. Den Text einfach der KI zurückgeben.

## Beispiel

```text
Baue mir mit der Referenz unten eine Not-Another-Room-Card für mein Bad.
- Thermostat: climate.bad (Fußbodenheizung, gut gedämmtes Haus)
- Luftfeuchte: sensor.bad_feuchte – auch als absolute Feuchte
- Fensterkontakt: binary_sensor.bad_fenster, soll ins Raumklima-Fenster
- Licht: light.bad_decke, Lüfter: switch.bad_luefter
- Saugroboter: vacuum.x40 mit Bild /local/images/x40.png
Halo-Form, Größe automatisch. Nur Optionen aus der Referenz verwenden.
```

## Tipps

- **Klein anfangen:** erst Kopfwerte und zwei, drei Kreise, dann erweitern.
- **Vorlagen nennen:** die [Rezepte](rezepte/heizung.md) als Beispiel mitgeben („so ähnlich wie das Rezept Fußbodenheizung“).
- **Nur Optionen aus der Referenz:** steht etwas nicht darin, gibt es das nicht – die Karte meldet es sonst als unbekannte Option.
- **Visueller Editor danach:** Der Editor zeigt die einfachen Felder und lässt alles andere beim Speichern unverändert.

## Referenz zum Kopieren

<!-- GENERATED:reference -->

```yaml
# Not Another Room Card – every YAML option (generated from the source). Comments in English.
# A header value or element may also be just an entity id: "- sensor.x".
type: custom:not-another-room-card        # or custom:not-another-device-card, custom:not-another-incident-card (see the end)
# card
name: string
area: string
icon: string
image: string
view: values | devices  (default values)
show_name: boolean
header_icons: boolean
scale: number   # overall size of the content, 0.6 … 1.4 (1 = normal)
arc: 180 | 270 | 360  (default 180)   # radial: how far the elements reach around the room icon – 180 (default), 270 or 360 degrees
shape: card | halo  (default card)   # card (default) or halo: round background that fades out into the dashboard (radial only)
halo: soft | theme | none  (default none)   # with shape: halo – none (default, no disc), soft (gentle fade), theme (the theme's full card)
glow: soft | theme | none  (default soft)   # glow right around the picture / room icon in the middle: soft (default, neutral), theme (primary colour), none
size: auto | s | m | l | xl  (default auto)   # density: auto (by width) or fixed s / m / l / xl
battery: string | string[]   # battery entities shown next to the header values when low (e.g. the wall thermostat)
stale_hours: number   # a device silent for longer is flagged (hours, 0 = off, default 24)
image_fit: contain | cover  (default contain)   # radial image: contain (default, whole picture, smaller) or cover (fills the circle, e.g. room photos)
image_style: photo | mono | icon  (default photo)   # photo (default) · mono (grey, quiet) · icon (silhouette in the icon colour)
outdoor: string | boolean   # weather entity for outdoor values (mould risk, airing); false = none; default: found automatically
building: old | standard | insulated  (default standard)   # wall quality for the mould estimate: old · standard (default) · insulated
surface_factor: number   # or the temperature factor of the coldest wall spot directly, 0.5 … 0.95
season: auto | heating | summer  (default auto)   # heating season: auto (from the outdoor temperature) · heating · summer
hints: string | string[]   # which hints the line under the header values may show: comfort, mould, airing, pollen, air, weather, health, update (default: all; [] = none)
pollen: Array<string | { entity: string; name?: string; icon?: string }>   # pollen sensors (one per kind, e.g. DWD Pollenflug) – shown in summer from the warn level on (#137)
pollen_levels: number[]   # levels for amber and red, default [2, 3] (DWD scale 0–3)
heating_limit: number   # heating limit (daily mean outdoor °C), default from `building`
heating_system: radiator | floor  (default radiator)   # radiator (default, judged over 1 h) · floor (floor heating, judged over 3 h)
regulation_window: string | number   # override the regulation window, e.g. "90min", "2h"
comfort_temp: [number, number]   # comfort range of the room temperature for the setpoint bar, default [20, 24] (EN 16798-1)
room_type: auto | heated | unheated | outdoor  (default auto)   # kind of room: auto (default) · heated · unheated (cellar, garage, hall) · outdoor (terrace, balcony) – #193
warnings: string | string[]   # official warnings for an outdoor card: DWD weather warnings sensors or Meteoalarm binary sensors (#194)
stuck_after: number | string | false   # setpoint not held for an hour within this time → fault (hours or "36h"), default 24, false = off
windows: string[]   # window/door contacts that count as "open" for the regulation (window contacts on the card count anyway)
occupancy: string[] | false   # presence / motion sensors of the room (those on the card count anyway); false = no hint
link: string   # the connection entity of the card's device when HA has none of its own (e.g. a WLAN's "enabled" switch): uptime, unstable check, and while it is off the device's other entities may be unavailable
uptime: Array<{ entity: string; name?: string }>   # extra uptime plots at the bottom of every detail window of the card, e.g. the internet via a WAN latency sensor: { entity, name } – a connection entity by its state, anything else by its availability
clients: { entity?: string; attribute?: string; value?: string }   # list the connected clients in the detail window of `entity` (a clients count): trackers whose `attribute` equals `value` (default: the card device's MAC, for ap_mac / sw_mac)
arrange: priority | sequence  (default priority)   # order on the arc: priority (problems and important items on top, default) or sequence (left to right in the configured order, e.g. PV1 … PV4)
display: details | overview  (default details)   # start display until switched by tapping a room icon: details (all circles) or overview (only problems)
header:                                   # values at the top, the first is the big one
  - # header value
    outdoor: string   # shorthand: the card's outdoor source (outdoor sensor or weather)
    entity: string
    attribute: string
    name: string
    channels: channel[]
    tolerance: number
    deviation_semantics: comfort | limit  (default comfort)
    color: colour rule – { state: { on: ok }, default: warn } | { steps: [{ from: 80, color: warn }] } | { entity, state: {…} }
    absolute_humidity: boolean | string   # humidity values: also show absolute humidity (g/m³) in the room-climate sheet – true = computed, or a sensor entity
    icon: string | boolean   # icon before the value; false hides it (default: thermometer / humidity / entity icon)
    show: always | active  (default always)   # `active`: only shown while active – for values that exclude each other (grid import ↔ export, charge ↔ discharge); not for the first value
    lanes: entity[]   # parts of this value (PV inputs, circuits …): drawn as bands over time in its detail window
    lanes_title: string   # title of the lanes chart (default: Breakdown)
    chart: boolean   # false: no chart of its own in the detail window (it is part of the lanes, or not needed)
    tap_action: HA action – { action: navigate | perform-action | url | more-info | toggle | none, … }
    hold_action: HA action – { action: navigate | perform-action | url | more-info | toggle | none, … }
    details: Array<string | string[]>   # further entities in its detail window – one chart each; a list inside the list shares one chart
    tiles: Array<string | tile>   # running totals (yield, savings …) as tiles at the top of its detail window, with the increase in the range
    controls: Array<string | { entity: string; name?: string; when?: { entity: string; state: string | string[] } }>   # settings on the detail window's control tab; `when` shows one only while another entity has a state
elements:                                 # the circles around the room icon
  - # element (circle)
    entity: string
    attribute: string
    name: string
    icon: string
    icon_off: string   # icon while the entity is off / closed / inactive
    confirm: boolean | string   # ask before toggling/running (second tap within 4 s confirms) – true or the question text
    unit: string   # unit when the entity reports none (e.g. HmIP duty cycle "%")
    priority: number
    show: always | active | problem  (default always)
    group: entity[]
    aggregate: string
    display: string
    channels: channel[]
    tolerance: number
    deviation_semantics: comfort | limit  (default comfort)
    signals: Array<string | { entity: string; icon?: string }>   # door, fault … of the device: while one is on, the circle turns yellow; with an `icon` it shows that instead of its own
    color: colour rule – { state: { on: ok }, default: warn } | { steps: [{ from: 80, color: warn }] } | { entity, state: {…} }
    show_state: boolean
    tap: auto | toggle | control | history | run | more-info | none  (default auto)
    image: string   # picture in the circle instead of the icon, e.g. /local/images/device.png
    image_style: photo | mono | icon  (default photo)   # photo (default) · mono · icon
    pulse: boolean   # copper pulse while the element is active / working
    details: string[]   # more entities of the same thing for its detail window (history, uptime) and its badge
    link: string   # the device's router tracker / connection when its integration knows none (cloud) – IP, reachability (#212)
    actuators: string[]   # valves / actuators of this device – shown as opening bands in its detail window
    room_climate: boolean   # also on the time axis of the room-climate history (e.g. a curtain or window)
    states: Record<string, { icon?: string; name?: string; color?: string }>   # per state: own icon, text and colour (operating modes: { standby: { icon: mdi:sleep, name: Schlafmodus } })
    tap_action: HA action – { action: navigate | perform-action | url | more-info | toggle | none, … }
    hold_action: HA action – { action: navigate | perform-action | url | more-info | toggle | none, … }
# channels (in a header value or an element) – a thermostat or a cooling zone:
channels:
  - # channel
    climate: string
    current: string
    target: string
    name: string
    actuators: string | entity[] | actuators
# actuators (valves) as an object:
  # actuators
  group: entity[]
  entity: string
  display: segments | aggregate | split  (default segments)
# tiles (running totals in a detail window):
  # tile
  entity: string
  name: string
  icon: string
  value: string
  total: unknown
# device card (custom:not-another-device-card): the options of the room card, plus
device: string                            # the device id – or:
entity: string                            # any entity of the device; the card finds the device
link: string                              # its connection: router entry (cloud devices) or the switch that turns it on and off
info: list                                # lines under the card: { entity, attribute?, icon? } or { key: firmware | model | … }
# incident card (custom:not-another-incident-card) – the whole house, asks the cards of the dashboard. All optional:
name: string                              # small line below the headline
view: now | day | week  (default now)   # start view
max: number                               # entries on the card, the rest behind "+n more" (default 5)
exclude: string | string[]                # cards not to ask, by name or area id
include: string | string[]                # or: ask only these
dashboard: string | string[]              # cards of other dashboards, as in the address bar (default: its own)
# the same as a badge (custom:not-another-incident-badge, under `badges:` of a view): these options, plus
text: boolean                             # two lines of text next to the house (default false)
```

<!-- /GENERATED -->
