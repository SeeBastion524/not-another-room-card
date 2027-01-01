---
description: "Ready-made Home Assistant cards for heated rooms: with radiators or underfloor heating, target, valves and room climate. To copy."
translation: "rezepte/heizung/"
---

# Heating

Complete cards to copy: paste into a manual card, swap the entity ids for your own, done. The ids are made up, the structure comes from real cards. `shape: halo` is left out everywhere – a matter of taste.

## Room with radiators

Temperature with setpoint and valves, humidity, window, light and curtain. A tap on the temperature opens the room-climate window (setpoint ±, comfort range, dew point, mould risk, airing hint).

```yaml
type: custom:not-another-room-card
area: living_room                # name and icon from the area
outdoor: sensor.outdoor_temperature
building: standard               # old | standard | insulated – for mould risk and heating limit
header:
  - channels:
      - climate: climate.living_room
        actuators:               # valves: traffic light "heating / not rising" and bands in the history
          group:
            - entity: sensor.living_room_valve_left
              name: L
            - entity: sensor.living_room_valve_right
              name: R
  - entity: climate.living_room
    attribute: current_humidity
    absolute_humidity: true      # also g/m³ in the history
elements:
  - entity: light.living_room_ceiling
    icon_off: mdi:ceiling-light-outline
  - entity: cover.living_room_curtain
    room_climate: true           # also a timeline in the room-climate history
  - entity: binary_sensor.living_room_window
    show: active                 # only visible while open
```

If the window is open while the heating is correcting, the card says “window open – heating running!” instead of “too cold”. Window contacts on the card count automatically; others via `windows: [...]`.

## Room with underfloor heating

Underfloor heating reacts slowly – the card waits longer before it reports. A cooler bedroom: its own comfort range.

<figure markdown="span">
  ![Room climate with three heating circuits as bands](../assets/raumklima-fussboden-en.webp){ width="340" }
  <figcaption>Three heating circuits as bands, heating phases in the background.</figcaption>
</figure>

```yaml
type: custom:not-another-room-card
area: bedroom
heating_system: floor            # longer time window for "not rising"
comfort_temp: [17, 20]           # green range on the setpoint bar
header:
  - channels:
      - climate: climate.bedroom
        actuators: sensor.ufh_circuit_bedroom
  - entity: sensor.bedroom_humidity
elements:
  - binary_sensor.bedroom_window
  - entity: sensor.bedroom_co2   # hint above 1000 ppm, amber above 2000 ppm for more than 15 min
```

The underfloor-heating controller itself (all circuits at a glance) fits well as an element on a utility card:

```yaml
  - entity: binary_sensor.ufh_controller_connection
    name: UFH
    actuators:
      - sensor.ufh_circuit_living_room
      - sensor.ufh_circuit_kitchen
      - sensor.ufh_circuit_bedroom
```
