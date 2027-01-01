---
description: "Light, curtain, window, socket, fridge: the circles around the room icon, what a tap does and how to set them up in YAML."
translation: "karten/kreise/"
---

# Circles (elements)

The circles around the room icon (`elements`). The short form is the entity, the long form an object:

```yaml
elements:
  - light.ceiling
  - entity: cover.curtain
    name: Curtain
    icon_off: mdi:curtains-closed
    priority: 4
```

## Interaction

A *tap* triggers the obvious action – toggle a switch/light, blinds/curtain and heating/fridge → controls, sensors → history, run scenes/scripts. *Press and hold* (½ s) always opens the detail window with the tabs **Controls · History · Devices** (only those with content). *Devices* lists the entity IDs used, with a copy button. Override per element with `tap:` `auto` | `toggle` | `control` | `history` | `run` | `more-info` | `none`.

The detail window offers the ranges today (since midnight) · 6 h · 24 h (default) · 3 days; moving over the history shows the values at a reading line. The footer shows the devices involved as traffic-light dots – a tap flips the card to its back and expands the device.

Your own actions as in the HA cards (change view, run a script) work with `tap_action` / `hold_action`, see [editor & actions](../editor.md#actions).

## Visibility and order

**Visibility** (`show`): `always` (default) · `active` (only when on/open/> 0 or on a problem) · `problem` (only on a problem, e.g. unreachable, limit exceeded, door open). **Priority** (`priority` 1–5, default 3): higher values come first.

Order on the arc = importance – problems first (top centre), then valves, then by `priority`. Up to 5 elements at normal size, 6–7 smaller, from 8 on six sit on the arc and “+n” expands the rest as chips below. Narrow cards (about 240–320 px, e.g. on a phone) have at most 5 places, even narrower ones show 2 circles + “+n”. The glow around the room icon stays neutral (reserved for later ideas) – whether the room is heating shows in the valve colours. Detail window of an element: the title is the device name (your own `name` wins), below it the room. If “+n” hides a yellow or red circle, it takes its colour.

## Colour rules

The `color` rule works for header values and circles. Colours as a name (`neutral`, `active`, `ok`, `info`, `warn`, `crit`, `cold`, `warm`, `sun`) or a CSS colour. With `entity` the rule rates another entity (e.g. battery level green while the operating mode is `charge`). For header values the rule colours the icon and the number stays calm (e.g. grid import green, solar power `sun` yellow from 1 W). The names can be recoloured in your theme, e.g. `arc-warm-color: rgb(240, 128, 100)` (default for “warm”: copper `rgb(214, 140, 96)`). Open valves/actuators are a calm green like `ok` in the circle (icon and bars), recolourable with `arc-actuator-color`; in the detail window, opening bands and heating periods stay copper.

```yaml
- entity: sensor.valve_1
  icon: mdi:pipe-valve
  color:
    steps:            # from value …
      - { from: 0, color: neutral }
      - { from: 1, color: warm }
      - { from: 90, color: crit }
- entity: cover.curtain
  color:
    state: { open: active, closed: neutral }
- entity: sensor.router_status
  color:
    state: { connected: ok, disconnected: crit }
    default: warn     # any other state
```

## An icon per state

With `states` every state gets its own icon, text and colour – good for operating modes. The timeline in the detail window uses the same colours and names.

```yaml
- entity: sensor.battery_operating_mode
  states:
    charge: { icon: mdi:battery-charging, color: ok }
    standby: { icon: mdi:sleep, name: Resting, color: neutral }
```

## Special circles

- Network devices as the router's `device_tracker` (devolo, access points …) show “connected” / “disconnected” instead of “Home”.
- **Images** (`image.*`, e.g. the Wi-Fi QR code of the UniFi integration): a tap opens the detail window with the image large on a white background – to scan right at the panel, live from HA.
- **Confirm:** `confirm: true` (or your own text) on an element – the first tap shows “tap again”, only a second tap within 4 s switches or triggers (e.g. “generate a new password”).
- **Media players** (`media_player.*` as an element): during playback the title shows below the circle (otherwise app or source), the cover replaces the icon (your own `image` wins), tooltip “title · artist · app”; paused a little paler; off or idle just the icon.
- **Presence:** if a presence, occupancy or motion sensor (binary_sensor `presence`/`occupancy`/`motion`) on the card is on, a small person icon appears at the room icon or next to the name. More sensors (also e.g. an `input_boolean`) via `occupancy: [...]`, `occupancy: false` turns the hint off.
- **Duty cycle** (sensors with `duty_cycle` in the ID, e.g. Homematic IP access points): detail window “radio load (duty cycle)” with an axis 0–100 %, amber area from 80 % (commands delayed), red line at 100 % (transmission stop) and an explanation line; without your own `color` rule the circle turns amber from 80 %, red from 100 %; unit % even without `unit`.
- **Counters** (whole numbers without a unit, e.g. clients, people) appear in the detail window as steps with a subtle area and an integer axis from 0 – no slanted lines between the reports.

## All options

- Entity: `entity`, optionally `attribute`, `name`, `icon`, `unit` (unit if the entity reports none, e.g. `'%'` for the duty cycle of an HmIP access point – display, axis and legend), `icon_off` (icon in the off/closed/inactive state, e.g. `mdi:lightbulb-off-outline`), `image` (picture instead of an icon in the circle, e.g. a device photo `/local/images/…png`), `image_style` (`photo` as is · `mono` calm grey · `icon` outline of the picture in the icon colour – best with a cut-out PNG; default: the card's value), `pulse` (copper pulse while the element is working – automatic for vacuum and lawn-mower robots while cleaning/mowing/returning; `pulse: true` for other active elements, `false` turns it off; colour `--arc-working-color`), `details` (more entities of the same device for the detail window – each with its own history, connections as uptime – and for the badge, e.g. cloud connection and network status of an access point), `actuators` (valves/actuators of the device – shown as opening bands in the detail window, e.g. all circuits of an underfloor-heating controller), `priority` (1–5), `show` (`always` | `active` | `problem`), `states` (own icon, text and colour per state, e.g. `standby: { icon: mdi:sleep, name: Sleep mode, color: neutral }` – also used by the timeline in the detail window), `show_state` (state text next to the icon; default: for values with a unit and for blinds/curtains, locks, vacuums, alarm panels, valves)
- Channels: `channels: [...]`, `tolerance`, `deviation_semantics`, `signals` (e.g. a door sensor: entity or `{entity, icon}`). While a signal is on, the circle turns yellow and shows its `icon`; it keeps its place
