---
description: "Smart Meter, PV-Module und Batteriespeicher in Home Assistant auf einen Blick: fertige Energie-Karten mit Farbregeln, zum Kopieren."
translation: "recipes/energy/"
---

# Energie

Vollständige Karten zum Kopieren: in eine manuelle Karte einfügen, die Entity-IDs gegen die eigenen tauschen, fertig. Die IDs sind erfunden, die Struktur stammt aus echten Karten. `shape: halo` ist überall weggelassen – Geschmackssache.

## Energie: Smart Meter

Bezug und Einspeisung im Kopf; das Symbol leuchtet, sobald Strom fließt. Farbregeln nehmen den Rohwert (Entwicklerwerkzeuge → Zustände), nicht den übersetzten Text.

```yaml
type: custom:not-another-device-card
entity: sensor.smart_meter_netzbezug
name: Smart Meter
image: /local/images/smartmeter.png
header:
  - entity: sensor.smart_meter_netzbezug
    name: Bezug
    icon: mdi:transmission-tower-export
    color:
      steps:
        - { from: 0, color: neutral }
        - { from: 1, color: ok }
    tiles:                        # kWh im gewählten Zeitraum (Heute / 6 h / 24 h / 3 T); total: true zeigt den Zählerstand klein darunter
      - { entity: sensor.grid_import_kwh, name: Bezug, value: range }
      - { entity: sensor.grid_export_kwh, name: Einspeisung, value: range }
  - entity: sensor.smart_meter_netzeinspeisung
    name: Einspeisung
    icon: mdi:transmission-tower-import
    color:
      steps:
        - { from: 0, color: neutral }
        - { from: 1, color: ok }
elements:
  - entity: binary_sensor.smart_meter_wlan
    name: WLAN
    icon: mdi:wifi
    icon_off: mdi:wifi-off
    color:
      state: { 'on': ok, 'off': crit }
  - entity: sensor.smart_meter_cloud
    name: Cloud
    icon: mdi:cloud-outline
    color:
      state: { online: ok, offline: warn }
  - entity: sensor.smart_meter_netz_status
    name: Netz
    icon: mdi:transmission-tower
    color:
      state: { ok: ok }
```

<figure markdown="span">
  ![Smart Meter: Bezug und Einspeisung, Netz als Bänder, Erreichbarkeit](../assets/smartmeter-verlauf-de.webp){ width="340" }
  <figcaption>Tipp auf den Bezug: die kWh im gewählten Zeitraum, Bedarf, Bezug und Einspeisung als Bänder, darunter die Erreichbarkeit.</figcaption>
</figure>

## Energie: PV-Module

Gesamtleistung im Kopf, die einzelnen Eingänge als Kreise in fester Reihenfolge – und im Detailfenster als Bänder unter dem Gesamtverlauf: ein schwächelndes Modul fällt sofort auf.

<figure markdown="span">
  ![PV-Module: Gesamt und Aufteilung](../assets/pv-verlauf-de.webp){ width="340" }
  <figcaption>Gesamtleistung oben, darunter jeder Eingang als Band.</figcaption>
</figure>

```yaml
type: custom:not-another-device-card
entity: sensor.speicher_solarleistung
name: Photovoltaik
image: /local/images/pv_modul.png
arrange: sequence                 # PV1 … PV4 von links nach rechts
header:
  - entity: sensor.speicher_solarleistung
    name: Gesamt
    color:
      steps:
        - { from: 0, color: neutral }
        - { from: 1, color: sun }
    lanes:
      - { entity: sensor.speicher_pv1, name: PV1 }
      - { entity: sensor.speicher_pv2, name: PV2 }
      - { entity: sensor.speicher_pv3, name: PV3 }
      - { entity: sensor.speicher_pv4, name: PV4 }
    tiles:                        # kWh je Eingang im Zeitraum, aus der Leistung berechnet
      - { entity: sensor.speicher_pv1, name: PV1, value: energy }
      - { entity: sensor.speicher_pv2, name: PV2, value: energy }
      - { entity: sensor.speicher_pv3, name: PV3, value: energy }
      - { entity: sensor.speicher_pv4, name: PV4, value: energy }
elements:
  - { entity: sensor.speicher_pv1, name: PV1 }
  - { entity: sensor.speicher_pv2, name: PV2 }
  - { entity: sensor.speicher_pv3, name: PV3 }
  - { entity: sensor.speicher_pv4, name: PV4 }
```

## Energie: Batteriespeicher (Solarbank)

<figure markdown="span">
  ![Speicher: Bilanz, Betriebszustand, Kacheln](../assets/speicher-verlauf-de.webp){ width="340" }
  <figcaption>Kacheln, Bilanz, Betriebszustand und WLAN-Verbindung.</figcaption>
</figure>

Das ausführlichste Beispiel: Akkustand leuchtet, solange geladen oder entladen wird; Betriebszustand mit eigenem Symbol je Zustand; Fehlercode nur bei echten Fehlern. Im Detailfenster eine **Bilanz** in Bändern (Akku, Hausabgabe, Hausbedarf, PV), Kacheln mit laufenden Summen und eine Seite **Steuerung** für Modus und Lastvorgabe.

```yaml
type: custom:not-another-device-card
entity: sensor.speicher_ladestand
name: Solarbank
image: /local/images/solarbank.png
header:
  - entity: sensor.speicher_ladestand
    name: Akku
    icon: mdi:battery-medium
    color:                        # grün, solange der Betriebszustand lädt oder entlädt
      entity: sensor.speicher_betriebszustand
      state: { charge: ok, charge_ac: ok, discharge: ok, bypass_discharge: ok }
    lanes_title: Bilanz
    lanes:
      - { entity: sensor.speicher_ladestand, name: Akku }
      - { entity: sensor.speicher_hausabgabe, name: Haus }
      - { entity: sensor.system_hausbedarf, name: Bedarf }
      - { entity: sensor.speicher_pv1, name: PV1, color: sun }
      - { entity: sensor.speicher_pv2, name: PV2, color: sun }
    details:
      - sensor.speicher_betriebszustand      # farbige Zeitleiste je Zustand
    tiles:
      - sensor.system_ertrag_gesamt
      - sensor.system_kostenersparnis
    controls:
      - select.speicher_benutzermodus
      - entity: number.speicher_lastvorgabe
        name: Lastvorgabe
        when: { entity: select.speicher_benutzermodus, state: manual }
  - entity: sensor.speicher_ladeleistung
    name: Laden
    icon: mdi:battery-arrow-up
    chart: false                  # steht schon in der Bilanz
    color:
      steps: [{ from: 0, color: neutral }, { from: 1, color: ok }]
  - entity: sensor.speicher_entladeleistung
    name: Entladen
    icon: mdi:battery-arrow-down
    chart: false
    color:
      steps: [{ from: 0, color: neutral }, { from: 1, color: ok }]
elements:
  - entity: binary_sensor.speicher_wlan
    name: WLAN
    icon: mdi:wifi
    icon_off: mdi:wifi-off
    color:
      state: { 'on': ok, 'off': crit }
  - entity: sensor.speicher_betriebszustand
    name: Betrieb
    states:
      charge: { icon: mdi:battery-charging, color: ok }
      discharge: { icon: mdi:battery-arrow-down, color: ok }
      bypass: { icon: mdi:solar-power, color: sun }
      fully_charged: { icon: mdi:battery, color: ok }
      standby: { icon: mdi:sleep, name: Standby, color: neutral }
  - entity: sensor.speicher_hausabgabe
    name: Haus
    icon: mdi:home-lightning-bolt-outline
    color:
      steps: [{ from: 0, color: neutral }, { from: 1, color: ok }]
  - entity: sensor.speicher_fehlercode
    name: Fehler
    icon: mdi:alert-circle-outline
    show: problem                 # nur sichtbar bei einem echten Fehler
    color:
      state: { '0': neutral, '40': neutral }   # 40 = Schlafmodus (Anker), kein Fehler
      default: crit
```
