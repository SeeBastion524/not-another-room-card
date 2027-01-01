---
description: "Gateway, access point, switch and guest Wi-Fi with QR code on one network view in Home Assistant: ready-made cards to copy."
translation: "rezepte/netzwerk/"
---

# Network

Complete cards to copy: paste into a manual card, swap the entity ids for your own, done. The ids are made up, the structure comes from real cards. `shape: halo` is left out everywhere – a matter of taste.

## Network: gateway

Device Card: one device, name, model and firmware from HA. `uptime` adds an “Internet” history – no latency values means no internet.

<figure markdown="span">
  ![Gateway, switch and access point](../assets/netzwerk-en.webp)
  <figcaption>Gateway with the latency to the internet, switch and access point with clients.</figcaption>
</figure>

```yaml
type: custom:not-another-device-card
entity: sensor.gateway_cpu_utilization
image: /local/images/gateway.png
info: [model, firmware]
uptime:
  - entity: sensor.gateway_wan_latency
    name: Internet
header:
  - entity: sensor.gateway_rx
    name: Download
  - entity: sensor.gateway_tx
    name: Upload
elements:
  - entity: sensor.gateway_clients
    name: Clients
  - entity: sensor.gateway_cpu_utilization
    name: CPU
    color:
      steps:
        - { from: 0, color: neutral }
        - { from: 80, color: warn }
  - entity: update.gateway_firmware
    show: problem                 # only when an update is pending
```

## Network: access point / switch

The list of connected devices shows in the detail window of the client counter. For an access point the card finds the clients via the device's MAC.

```yaml
type: custom:not-another-device-card
entity: sensor.ap_hallway_clients
image: /local/images/access-point.png
clients:
  entity: sensor.ap_hallway_clients
  attribute: ap_mac               # switch: sw_mac – HA does not always provide it
elements:
  - entity: sensor.ap_hallway_clients
    name: Clients
  - entity: sensor.ap_hallway_channel_5ghz
    name: 5 GHz
```

## Wi-Fi with guest access (QR code, password)

A Wi-Fi network as a “device”: `link` is the “enabled” switch – while it is off, the clients count as “off”, not offline. QR code large for scanning, a new password only after a second tap.

```yaml
type: custom:not-another-device-card
entity: switch.guest_wifi_enabled
name: Guest Wi-Fi
icon: mdi:wifi-star
link: switch.guest_wifi_enabled
info:
  - { text: 2.4 + 5 GHz, icon: mdi:wifi }
clients:
  entity: sensor.guest_wifi_clients
  attribute: essid
  value: Guest
elements:
  - entity: switch.guest_wifi_enabled
    name: Active
  - entity: sensor.guest_wifi_clients
    name: Clients
  - entity: image.guest_wifi_qr_code
    name: QR code
  - entity: button.guest_wifi_regenerate_password
    name: New password
    confirm: true                 # only a second tap within 4 s triggers
```
