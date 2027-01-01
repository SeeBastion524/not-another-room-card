---
description: "A terrace card for Home Assistant with outdoor values and a garden pump that takes a break in winter: ready-made YAML to copy."
translation: "rezepte/aussen/"
---

# Outdoors

Complete cards to copy: paste into a manual card, swap the entity ids for your own, done. The ids are made up, the structure comes from real cards. `shape: halo` is left out everywhere – a matter of taste.

## Terrace with garden pump (paused in winter)

No room climate, outdoor values only – and a pump whose smart plug is unplugged in winter. Paused on the back, the card stays calm until the plug is back online in spring ([pause](../cards/health.md#pause-expected-offline)).

<figure markdown="span">
  ![Terrace: pump offline, pause, card calm](../assets/pause-en.webp)
  <figcaption>The pump is stored away: pause it once, and the card stays calm.</figcaption>
</figure>

```yaml
type: custom:not-another-room-card
area: terrace
name: Terrace
icon: mdi:balcony
shape: halo
header:
  - outdoor: temperature
  - outdoor: humidity
elements:
  - entity: switch.garden_pump
    name: Water pump
    icon: mdi:water-pump
    details:
      - sensor.garden_pump_power
      - sensor.garden_pump_energy
      - - binary_sensor.garden_pump_overheating   # faults share one chart
        - binary_sensor.garden_pump_overload
```
