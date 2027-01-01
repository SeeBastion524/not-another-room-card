---
description: "A card for a single device in Home Assistant: router, switch, access point, NAS or printer with values, connection and firmware."
translation: "device-card/"
---

# Device Card

One device in the look of the Room Card – e.g. one card each for router, switch or access point on a network view.

```yaml
type: custom:not-another-device-card
entity: sensor.gateway_cpu_utilization   # any entity of the device (or device: <device id>)
image: /local/images/gateway.png         # product picture in the centre (optional)
shape: halo
info: [model, firmware]
```

| Option | Meaning |
|---|---|
| `entity` / `device` | Which device: any entity of the device **or** the device ID (one of the two is required) |
| `name` | Default: the device name in HA |
| `elements` / `header` | as for the Room Card. Without them the card shows the device's **main entities** as circles (without diagnostic/configuration, hidden and disabled entities, without buttons/updates) |
| `info` | calm line below the values. Default `[model, firmware]`; possible: `model` · `firmware` · `manufacturer` · `area`, any entities (e.g. the IP address) or in long form `{ entity: …, attribute: …, icon: mdi:… }` or `{ key: firmware, icon: mdi:memory }`, or fixed text for facts HA does not know: `{ text: 5 GHz, icon: mdi:wifi }`; `false` hides it |
| everything else | as for the Room Card: `arc`, `shape`, `scale`, `size`, `image`, `image_fit` … |

Health (offline, battery, problem sensors, updates, “silent”, pause) applies to the whole device; the back shows its entities and – if an entity of the device knows it (e.g. a `device_tracker` with an `ip` attribute) – the IP address to copy; otherwise from the card's `link` tracker or a router tracker with the same MAC. The same applies to the back of the Room Card.

## What it looks like

<figure markdown="span">
  ![Device Card: calm, with a hint, and flipped over](assets/device-en.webp)
</figure>

In full mode with all circles:

<figure markdown="span">
  ![Smart meter, battery and solar as device cards](assets/energie-en.webp)
  <figcaption>Energy: a circle lights up while something is flowing.</figcaption>
</figure>

<figure markdown="span">
  ![Gateway, switch and access point as device cards](assets/netzwerk-en.webp)
  <figcaption>Network: throughput at the gateway, clients at switch and access point.</figcaption>
</figure>

Detail windows with balance, operating mode and a band per solar input:

<figure markdown="span">
  ![Battery: detail window](assets/speicher-verlauf-en.webp){ width="330" } ![Solar: total and split](assets/pv-verlauf-en.webp){ width="330" }
  <figcaption>Battery: tiles with the increase over the range, balance as bands, operating mode as a timeline. Solar: total power and every input as its own band – a weak panel (PV3 here) stands out right away.</figcaption>
</figure>

Recipes: [network (gateway, access point, Wi-Fi)](recipes/network.md) · [energy (smart meter, solar, home battery)](recipes/energy.md).
