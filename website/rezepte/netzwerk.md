---
description: "Gateway, Access Point, Switch und Gäste-WLAN mit QR-Code auf einer Netzwerk-Seite in Home Assistant: fertige Karten zum Kopieren."
translation: "recipes/network/"
---

# Netzwerk

Vollständige Karten zum Kopieren: in eine manuelle Karte einfügen, die Entity-IDs gegen die eigenen tauschen, fertig. Die IDs sind erfunden, die Struktur stammt aus echten Karten. `shape: halo` ist überall weggelassen – Geschmackssache.

## Netzwerk: Gateway

Device Card: ein Gerät, Name, Modell und Firmware aus HA. `uptime` ergänzt einen Verlauf „Internet“ – keine Latenzwerte heißt kein Internet.

<figure markdown="span">
  ![Gateway, Switch und Access Point](../assets/netzwerk-de.webp)
  <figcaption>Gateway mit Latenz ins Internet, Switch und Access Point mit Clients.</figcaption>
</figure>

```yaml
type: custom:not-another-device-card
entity: sensor.gateway_cpu_auslastung
image: /local/images/gateway.png
info: [model, firmware]
uptime:
  - entity: sensor.gateway_wan_latenz
    name: Internet
header:
  - entity: sensor.gateway_rx
    name: Download
  - entity: sensor.gateway_tx
    name: Upload
elements:
  - entity: sensor.gateway_clients
    name: Clients
  - entity: sensor.gateway_cpu_auslastung
    name: CPU
    color:
      steps:
        - { from: 0, color: neutral }
        - { from: 80, color: warn }
  - entity: update.gateway_firmware
    show: problem                 # nur wenn ein Update ansteht
```

## Netzwerk: Access Point / Switch

Die Liste der verbundenen Geräte steht im Detailfenster des Clients-Zählers. Beim Access Point findet die Karte die Clients über die MAC des Geräts.

```yaml
type: custom:not-another-device-card
entity: sensor.ap_flur_clients
image: /local/images/access-point.png
clients:
  entity: sensor.ap_flur_clients
  attribute: ap_mac               # Switch: sw_mac – liefert HA aber nicht immer
elements:
  - entity: sensor.ap_flur_clients
    name: Clients
  - entity: sensor.ap_flur_kanal_5ghz
    name: 5 GHz
```

## WLAN mit Gast-Zugang (QR-Code, Passwort)

Ein WLAN als „Gerät“: `link` ist der Schalter „Aktiviert“ – ist er aus, gelten die Clients als „aus“, nicht als offline. QR-Code groß zum Scannen, Passwort neu erzeugen nur nach zweitem Tipp.

```yaml
type: custom:not-another-device-card
entity: switch.gast_wlan_aktiviert
name: Gast-WLAN
icon: mdi:wifi-star
link: switch.gast_wlan_aktiviert
info:
  - { text: 2,4 + 5 GHz, icon: mdi:wifi }
clients:
  entity: sensor.gast_wlan_clients
  attribute: essid
  value: Gast
elements:
  - entity: switch.gast_wlan_aktiviert
    name: Aktiv
  - entity: sensor.gast_wlan_clients
    name: Clients
  - entity: image.gast_wlan_qr_code
    name: QR-Code
  - entity: button.gast_wlan_passwort_neu
    name: Neues Passwort
    confirm: true                 # erst der zweite Tipp innerhalb von 4 s löst aus
```
