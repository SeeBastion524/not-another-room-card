---
description: "A kitchen card for Home Assistant with fridge, freezer and appliances: ready-made YAML to copy and adapt."
translation: "rezepte/kueche/"
---

# Kitchen & fridge

Complete cards to copy: paste into a manual card, swap the entity ids for your own, done. The ids are made up, the structure comes from real cards. `shape: halo` is left out everywhere – a matter of taste.

## Kitchen with fridge and appliances

<figure markdown="span">
  ![Kitchen with a fridge circle](../assets/kueche-en.webp){ width="300" } ![Fridge: history](../assets/kuehlschrank-verlauf-en.webp){ width="340" }
  <figcaption>Fridge and freezer as one circle; in the history with the recommended range.</figcaption>
</figure>

Fridge and freezer as one circle with two channels; `limit` means: above the setpoint is bad, below does not matter.

```yaml
type: custom:not-another-room-card
area: kitchen
header:
  - sensor.kitchen_temperature
  - sensor.kitchen_humidity
elements:
  - name: Fridge
    channels:
      - climate: climate.fridge
      - climate: climate.freezer
    deviation_semantics: limit
    tolerance: 1
    signals:                                    # open door: the circle turns yellow and shows this icon
      - entity: binary_sensor.fridge_door
        icon: mdi:fridge-alert-outline
  - entity: sensor.dishwasher_status
    show: active
  - entity: media_player.kitchen                # title and cover during playback
```
