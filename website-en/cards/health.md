---
description: "The back of the card shows the devices behind a room: battery, connection, outages and updates – without any setup."
translation: "karten/gesundheit/"
---

# Health & back side

Every card watches the devices behind its entities – without any extra configuration.

## Back side

<figure markdown="span">
  ![Flipping a room card](../assets/film-umdrehen-en.webp){ width="340" }
  <figcaption>Mini mode → full mode → flipped: a tap on the room icon shows all circles, a tap on the corner the devices behind them. The yellow corner already tells you on the front that the fridge keeps dropping offline.</figcaption>
</figure>

<figure markdown="span">
  ![Kitchen: yellow corner for an unstable device](../assets/kueche-en.webp){ width="300" } ![Back side with an unstable fridge](../assets/rueckseite-en.webp){ width="300" }
  <figcaption>Front: yellow corner, badge on the fridge circle. Back: the unstable device first, expanded with model, firmware, entity IDs and pause button; the rest as “4 devices fine”.</figcaption>
</figure>

The small **dog-ear** at the top right flips the card to the device side and back. It is neutral when all is well, **amber** for a weak battery and **red** when an entity is unreachable or missing or a battery is almost empty (< 10 %). The back lists the devices involved, problems first; a tap expands model/firmware and the entity IDs with a copy button (admins also get a link to the device page). Device batteries are `binary_sensor`s with `device_class: battery` and battery sensors of the *diagnostic* category – so not the charge level of a home battery.

**With [Battery Notes](https://github.com/andrew-codechimp/HA-Battery-Notes):** the card recognises Battery Notes' entities on the device and does not count them as an extra battery. A device turns amber when Battery Notes reports its battery as low – with the threshold set there, at the same moment as its notification. Red below 10 % always stays. The back shows battery type and last replacement (“CR2032 · replaced 11/02/2025”). Without Battery Notes the card's own thresholds apply (< 25 % amber, < 10 % red).

Devices with a problem, pause or update come first; the others are summarised as “n devices OK” (expandable).

## What counts as a problem

Unreachable or missing entities, device batteries and – automatically – the problem sensors of the devices involved: `device_class` *problem* and *tamper* amber, *connectivity* (Wi-Fi/cloud connection) amber while it is **off**, *smoke*, *gas*, *carbon_monoxide*, *moisture*, *safety* red. Available firmware updates (`update.*`) show as a hint without colouring the dog-ear. Entities hidden in HA are ignored – that is how you silence noisy sensors. On the front a small badge at the top right of the circle or chip shows the event of the device behind it (unreachable, update, battery, water, smoke, problem, pause … – otherwise a dot in the problem colour).

**Silent:** a device counts as “silent” if it has not reported for this long (option `stale_hours`, default `24`, `0` = off) – amber, badge 🕓, back side “last report … ago”. The newest report of **all** entities of the device counts (radio/diagnostic sensors too). Devices that naturally report rarely are learned from their 7-day history: limit = 2 × the longest usual gap (at most 7 days, never shorter than `stale_hours`). Only for devices that report regularly by themselves (sensors for temperature, humidity, air, illuminance, battery, signal, voltage) – curtains, switches or pumps that nobody uses for days are never “silent”; for them only reachability counts.

**Batteries:** battery entity/entities, e.g. of the wall thermostat (`binary_sensor` or `%` sensor), option `battery`. Only when weak: an empty-battery icon to the right of the header values (amber, < 10 % red); the device also appears on the back.

## Safety events

Smoke, carbon monoxide, gas, water and general danger – detected by the binary sensor's device class, without configuration – take priority over everything else. A red banner appears on top of the card (“Smoke · smoke detector”, with several “+1”; a tap opens the sensor), the card or room icon glows red, the element turns red. Covered are the card's entities and the sensors of their devices. Order: smoke > CO > gas > water > danger.

## Connection and uptime

<figure markdown="span">
  ![Fridge: history with reachability](../assets/kuehlschrank-verlauf-en.webp){ width="340" }
  <figcaption>Reachability like a status page: 60 bars, yellow = short outage, red = outage; top right the availability and the number of outages.</figcaption>
</figure>

A device that is connected right now but kept dropping out briefly over the last 24 h turns amber (more than 3 short outages or together more than 1 % of the day) or red (more than 10 or more than 5 %). Only outages under 30 min count: a device that is switched off or away (NAS off, phone out) is not unstable, and a device that is disconnected right now never gets the hint. Measured via the device's connection sensor (router device, connection state, Wi-Fi/network sensor; its own connection before the cloud), otherwise via its reachability – from the HA history, at most one request per card and hour. Device page: “unstable: 5 short outages in 24 h (7 min)”.

Every detail window of an element ends with an uptime history – radio or Wi-Fi alike. If it already shows a connection (Wi-Fi, cloud, network sensor, router device), that one is used; otherwise the device's own connection (router device, connection state, Wi-Fi sensor – e.g. for clients or latencies of a gateway), and only without such a sensor “reachability” from its own availability (unavailable = outage), one per device (smoke detector, door contact, thermostats, valves …). If the element itself is a radio signal (RSSI, dBm), the reachability replaces its curve. Uniform names: **Wi-Fi connection**, **cloud connection**, **network connection**, **reachability** – with several of the same kind with the device name (“reachability · left”).

Connection states (router devices, `connectivity` sensors, UniFi “state”) show an **uptime history** in the detail window like a status page: 60 bars, green = connected, amber = short outage, red = outage, top right the rating of the whole period: availability in % and number/duration of outages (single bars via tooltip).

| Option | Meaning |
|---|---|
| `link` | Connection entity of the device if HA has none of its own – e.g. the “enabled” switch of a Wi-Fi network. Provides the uptime history (“active”: on/off), the flaky-connection check and the colour; while it is off, the device's other entities count as “off” instead of offline (clients of a switched-off guest network) |
| `uptime` | Extra uptime histories at the bottom of every detail window of the card, e.g. the internet at the gateway: `[{ entity: sensor.gateway_wan_latency, name: Internet }]` – a connection entity by its state, anything else by availability (no latency values = no internet) |
| `clients` | List of connected devices in the detail window of a client counter: `{ entity: sensor.wifi_clients, attribute: essid, value: MyWiFi }` – all connected router trackers (`device_tracker`) whose attribute matches, with name and “since”, live from HA. For access points/switches `attribute: ap_mac` or `sw_mac` without `value`: the card uses the device's MAC |

## Pause (expected offline)

On the back (dog-ear) every device has a **Pause** button (admins only). A paused device that is offline shows a grey “pause” instead of an error – no red dog-ear, no priority on the arc. Once it is really back – reachable, and for network devices seen by the router again – the card lifts the pause by itself (button **Resume**): the next outage is an error again. The pause holds across Home Assistant restarts. The pause is stored as the label “Expected offline” on the device in Home Assistant – all panels and browsers see the same state, and *Settings → Areas, labels & zones → Labels* lists all paused devices.

<figure markdown="span">
  ![Terrace: pump paused, card calm](../assets/pause-en.webp)
  <figcaption>The pump is stored away and paused: the circle shows a grey “paused”, the card stays calm.</figcaption>
</figure>

**Example: garden pump in winter.** The water pump on the terrace is taken down in autumn so it does not freeze. The smart plug (e.g. a Shelly Plug) that switches it stays unplugged in the cupboard until spring. Without pause the terrace card would be red all winter.

1. Flip the card (⇄ or dog-ear), expand the smart plug, tap **Pause**.
2. The card stays calm; on the back the device is grey with “pause”, on the front its circle carries a small pause badge.
3. In spring plug it back in – as soon as it reports, the card resumes monitoring by itself. If it drops out after that, it is a real fault again.

The same works for anything that is off the grid on purpose for a while: the Christmas lights, the fan heater in summer, the holiday-home device off season.
