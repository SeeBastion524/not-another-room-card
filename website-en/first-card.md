---
description: "Your first room card for Home Assistant in a few minutes: start with a name or an area, then add temperature, lights and windows."
translation: "erste-karte/"
---

# First card

A Room Card only needs a name or an area. Everything else is added step by step.

```yaml
type: custom:not-another-room-card
area: living_room
```

Name and icon come from the area. Override them with `name:` and `icon:`.

## Header values

The values on top, side by side; the first one is the largest.

```yaml
header:
  - sensor.living_room_temperature
  - sensor.living_room_humidity
```

With heating, the temperature becomes a **climate channel** – current value, setpoint and valves from one entity, with a traffic light that tells you whether the heating reaches its target:

```yaml
header:
  - channels:
      - climate: climate.living_room
  - entity: climate.living_room
    attribute: current_humidity
```

More: [header values](cards/header.md), [room climate](cards/room-climate.md).

## Circles

Around the room icon sit the **elements** – lights, windows, devices. The short form is just the entity:

```yaml
elements:
  - light.living_room_ceiling
  - cover.living_room_curtain
  - entity: binary_sensor.living_room_window
    show: active          # only visible while open
```

A tap switches the light, opens the controls for the curtain and the history for sensors. Press and hold always opens the detail window. More: [circles](cards/circles.md).

## Where to go next

- [Appearance](cards/appearance.md): shape, size, picture instead of icon.
- [Health & back side](cards/health.md): what the dog-ear means.
- [Incident Card](incident-card.md): the whole house at a glance once you have a few cards – one line of YAML.
- [Recipes](recipes/heating.md): ready-made cards by task – heating, unheated rooms, kitchen, network, energy, outdoors.
- [Build with AI](with-ai.md): the reference to copy into an AI chat.
- Prefer clicking? The [editor](editor.md).
