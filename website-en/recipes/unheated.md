---
description: "Cards for the basement, garage and other rooms without heating: mould risk, airing tip and detectors for smoke, water and gas."
translation: "rezepte/unbeheizt/"
---

# Unheated rooms

Complete cards to copy: paste into a manual card, swap the entity ids for your own, done. The ids are made up, the structure comes from real cards. `shape: halo` is left out everywhere – a matter of taste.

## Room without heating (cellar, garage)

Measurements and safety only. Smoke, water and gas detectors need no option: if one triggers, the card turns red and shows a banner on top. Values and icon stay calm; the hint line names the mould risk and whether airing helps, the room-climate window (tap on the temperature) shows the sum and gives tips for unheated rooms.

<figure markdown="span">
  ![Cellar: mould risk high · do not air](../assets/keller-en.webp){ width="300" } ![Cellar: messages with the calculation](../assets/keller-meldungen-en.webp){ width="360" }
  <figcaption>Cellar: the line says what is going on – the window shows why airing does not help right now.</figcaption>
</figure>

```yaml
type: custom:not-another-room-card
name: Cellar
icon: mdi:stairs-down
header:
  - sensor.cellar_temperature
  - sensor.cellar_humidity
elements:
  - binary_sensor.cellar_smoke_detector
  - binary_sensor.cellar_water_leak
  - entity: binary_sensor.cellar_door
    show: active
```
