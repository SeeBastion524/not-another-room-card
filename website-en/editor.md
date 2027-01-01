---
description: "What the visual editor of the cards can do, what only works in YAML, and which actions tap and hold can trigger."
translation: "editor/"
---

# Editor & actions

## Editor

The editor is the way to a first good card; everything else goes via YAML (code editor) – which an AI writes well, too.

- **On top:** name, area, icon, image (Device Card: device, name, icon, image and **connection** – a cloud device's router entry or the switch that turns it on and off). Below, folded: **Appearance** (shape, size and view first), **Room climate** and **Devices**.
- **Header values and elements** as lists: add an entity, sort with the arrows, remove, edit with the pencil. A **thermostat** (`climate.*`) added as header value becomes a climate channel by itself – with setpoint, regulation light and climate window. Per header value: entity, name, icon, **absolute humidity**, visibility; per element: entity, name, icon, image, visibility, tap, part of the climate window. The rest under “Advanced”, nested options (colour rule, `states`, `lanes`, `details`, `controls`) as small YAML fields.
- **YAML only:** climate channels in detail (valves, fridge, `tolerance`), `comfort_temp`, `heating_limit`, `stuck_after`, `stale_hours`, `view`, `uptime`, the Room Card's `link` and more – see the [reference](reference.md). The editor keeps them unchanged when saving.
- **Hints:** what the card objects to in the configuration (unknown value, missing entity, wrong `link`) also shows on top of the editor.
- The form shows the default values; only what differs is saved – default values set explicitly disappear from the YAML. A new card starts with the first area (Room Card) or a device entity (Device Card).

### Incident Card and badge

The editor lists all room and device cards of the dashboard, sorted by page, each with a tick. Without a tick a card is not asked. In addition: the start view, the number of entries and the dashboards the cards come from, for the badge also the text next to the house. At the bottom, **Copy for bug report** copies the incidents of the last seven days without names. While you are editing, the preview only shows what is going on now; the card works out the history afterwards.

## Actions

Header values and elements understand `tap_action` and `hold_action` with the same actions as the built-in cards (`navigate`, `perform-action`, `url`, `more-info`, `toggle`, `none`, also with `confirmation`). Home Assistant runs them itself. Without them the card keeps its own behaviour: a tap switches or opens the history, press and hold opens the detail window.

```yaml
elements:
  - entity: sensor.battery_level
    tap_action:
      action: navigate
      navigation_path: /dashboard-energy/0
    hold_action:
      action: perform-action
      perform_action: script.battery_manual_mode
      confirmation:
        text: Switch the battery to manual mode?
```
