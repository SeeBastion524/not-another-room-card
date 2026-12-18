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

Mini and full mode – left calm, right with all circles:

<figure markdown="span">
  ![Smart meter, home battery and solar as device cards](assets/balkonkraftwerk.webp){ width="420" }
  <figcaption>Smart meter, home battery and solar: left calm, right with Wi-Fi, cloud, operating mode, output to the house and the four solar inputs.</figcaption>
</figure>

<figure markdown="span">
  ![Network devices in mini mode](assets/netzwerk-ruhig.webp)
  <figcaption>Network in mini mode: throughput at the gateway, clients at switch and access points.</figcaption>
</figure>

<figure markdown="span">
  ![Network devices with all circles](assets/netzwerk-details.webp)
  <figcaption>With all circles: connection, LED, clients and latencies to the internet.</figcaption>
</figure>

Detail windows with balance, operating mode and a band per solar input:

<figure markdown="span">
  ![Home battery: detail window](assets/solarbank-verlauf.webp){ width="340" } ![Solar panels: total and split](assets/pv-verlauf.webp){ width="340" }
  <figcaption>Home battery: tiles with the increase over the range, balance as bands, operating mode as a timeline. Solar: total power and every input as its own band – a weak panel stands out right away.</figcaption>
</figure>

Recipes: [network (gateway, access point, Wi-Fi)](recipes/network.md) · [energy (smart meter, solar, home battery)](recipes/energy.md).
