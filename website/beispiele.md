# Beispiele

Jedes Beispiel ist eine vollständige Karte: in eine manuelle Karte kopieren, die Entity-IDs gegen die eigenen tauschen, fertig. Die IDs sind erfunden (`sensor.wohnzimmer_…`), die Struktur stammt aus echten Karten.

Grundsatz: **Die Karte zeigt nur, was konfiguriert ist** – alles Weitere (Gerätegesundheit, Uptime, Raumklima-Bewertung, Fehler-Hinweise) ergibt sich daraus ohne zusätzliche Optionen.

Für alle Karten gleich und daher in den Beispielen weggelassen: `shape: halo` (runder Hintergrund ohne Rand) – Geschmackssache.

---

## 1. Raum mit Heizkörpern

Temperatur mit Sollwert und Ventilen, Luftfeuchte, Fenster, Licht und Vorhang. Tippen auf die Temperatur öffnet das Raumklima-Fenster (Sollwert ±, Komfortbereich, Taupunkt, Schimmelrisiko, Lüftungshinweis).

```yaml
type: custom:not-another-room-card
area: wohnzimmer                 # Name und Symbol aus dem Bereich
outdoor: sensor.aussen_temperatur
building: standard               # old | standard | insulated – für Schimmelrisiko und Heizgrenze
header:
  - channels:
      - climate: climate.wohnzimmer
        actuators:               # Ventile: Ampel „heizt / steigt nicht“ und Bänder im Verlauf
          group:
            - entity: sensor.wohnzimmer_ventil_links
              name: L
            - entity: sensor.wohnzimmer_ventil_rechts
              name: R
  - entity: climate.wohnzimmer
    attribute: current_humidity
    absolute_humidity: true      # zusätzlich g/m³ im Verlauf
elements:
  - entity: light.wohnzimmer_decke
    icon_off: mdi:ceiling-light-outline
  - entity: cover.wohnzimmer_vorhang
    room_climate: true           # erscheint auch im Raumklima-Fenster
  - entity: binary_sensor.wohnzimmer_fenster
    show: active                 # nur sichtbar, wenn offen
```

Ist das Fenster offen, während die Heizung nachregelt, steht „Fenster offen – Heizung läuft!“ statt „zu kalt“. Fensterkontakte auf der Karte zählen dafür automatisch; andere über `windows: [...]`.

## 2. Raum mit Fußbodenheizung

Fußbodenheizung reagiert träge – die Karte wartet länger, bevor sie meldet. Schlafzimmer kühler: eigener Komfortbereich.

<figure markdown="span">
  ![Raumklima mit drei Heizkreisen als Bänder](assets/raumklima-verlauf.webp){ width="320" }
  <figcaption>Drei Heizkreise als Bänder, Heizphasen hinterlegt.</figcaption>
</figure>

```yaml
type: custom:not-another-room-card
area: schlafzimmer
heating_system: floor            # längeres Zeitfenster für „steigt nicht“
comfort_temp: [17, 20]           # grüner Bereich am Sollwert-Balken
header:
  - channels:
      - climate: climate.schlafzimmer
        actuators: sensor.fbh_kreis_schlafzimmer
  - entity: sensor.schlafzimmer_feuchte
elements:
  - binary_sensor.schlafzimmer_fenster
  - entity: sensor.schlafzimmer_co2  # über 1000 ppm Hinweis, über 2000 ppm länger als 15 min gelb
```

Der Fußbodenheizungs-Controller selbst (alle Kreise auf einen Blick) passt gut als Element auf eine Technik-Karte:

```yaml
  - entity: binary_sensor.fbh_controller_verbindung
    name: FBH
    actuators:
      - sensor.fbh_kreis_wohnzimmer
      - sensor.fbh_kreis_kueche
      - sensor.fbh_kreis_schlafzimmer
```

## 3. Raum ohne Heizung (Keller, Garage)

Nur Messwerte und Sicherheit. Rauch-, Wasser- und Gasmelder brauchen keine Option: Löst einer aus, wird die Karte rot und zeigt oben einen Hinweis. Das Schimmelrisiko steht nur im Raumklima-Fenster (Tipp auf die Temperatur), mit Tipps für unbeheizte Räume – die Karte selbst bleibt ruhig.

```yaml
type: custom:not-another-room-card
name: Keller
icon: mdi:stairs-down
header:
  - sensor.keller_temperatur
  - sensor.keller_feuchte
elements:
  - binary_sensor.keller_rauchmelder
  - binary_sensor.keller_wassermelder
  - entity: binary_sensor.keller_tuer
    show: active
```

## 4. Küche mit Kühlschrank und Geräten

<figure markdown="span">
  ![Küche mit Kühlschrank-Kreis](assets/kueche.webp){ width="260" } ![Kühlschrank: Verlauf](assets/kuehlschrank-verlauf.webp){ width="340" }
  <figcaption>Kühlschrank und Gefrierfach als ein Kreis; im Verlauf mit empfohlenem Bereich.</figcaption>
</figure>

Kühlschrank und Gefrierfach als ein Kreis mit zwei Kanälen; `limit` heißt: über dem Sollwert ist schlecht, darunter egal.

```yaml
type: custom:not-another-room-card
area: kueche
header:
  - sensor.kueche_temperatur
  - sensor.kueche_feuchte
elements:
  - name: Kühlschrank
    channels:
      - climate: climate.kuehlschrank
      - climate: climate.gefrierschrank
    deviation_semantics: limit
    tolerance: 1
    signals: [binary_sensor.kuehlschrank_tuer]   # offene Tür = Problem
  - entity: sensor.spuelmaschine_status
    show: active
  - entity: media_player.kueche                  # Titel und Cover während der Wiedergabe
```

## 5. Netzwerk: Gateway

Device Card: ein Gerät, Name, Modell und Firmware aus HA. `uptime` ergänzt einen Verlauf „Internet“ – keine Latenzwerte heißt kein Internet.

<figure markdown="span">
  ![Gateway, Switch und Access Points](assets/netzwerk-details.webp)
  <figcaption>Gateway mit Latenzen, Switch und Access Points mit Clients.</figcaption>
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

## 6. Netzwerk: Access Point / Switch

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

## 7. WLAN mit Gast-Zugang (QR-Code, Passwort)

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

## 8. Energie: Smart Meter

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

## 9. Energie: PV-Module

Gesamtleistung im Kopf, die einzelnen Eingänge als Kreise in fester Reihenfolge – und im Detailfenster als Bänder unter dem Gesamtverlauf: ein schwächelndes Modul fällt sofort auf.

<figure markdown="span">
  ![PV-Module: Gesamt und Aufteilung](assets/pv-verlauf.webp){ width="360" }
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

## 10. Energie: Batteriespeicher (Solarbank)

<figure markdown="span">
  ![Solarbank: Bilanz, Betriebszustand, Kacheln](assets/solarbank-verlauf.webp){ width="380" }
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

---

## 11. Terrasse mit Gartenpumpe (Pause im Winter)

Kein Raumklima, nur Außenwerte – und eine Pumpe, deren Zwischenstecker im Winter ausgesteckt ist. Auf der Rückseite pausiert, bleibt die Karte ruhig, bis der Stecker im Frühjahr wieder online ist ([Pause](karten/gesundheit.md#pause-erwartet-offline)).

![Terrasse: Pumpe offline, pausieren, Karte ruhig](assets/pause.webp){ width="300" }

```yaml
type: custom:not-another-room-card
area: terrasse
name: Terrasse
icon: mdi:balcony
shape: halo
header:
  - outdoor: temperature
  - outdoor: humidity
elements:
  - entity: switch.gartenpumpe
    name: Wasserpumpe
    icon: mdi:water-pump
    details:
      - sensor.gartenpumpe_leistung
      - sensor.gartenpumpe_energie
      - - binary_sensor.gartenpumpe_ueberhitzung   # Störungen teilen sich ein Diagramm
        - binary_sensor.gartenpumpe_ueberlast
```

---

## Bausteine im Überblick

| Möchte ich … | Option |
|---|---|
| einen Kreis nur zeigen, wenn etwas los ist | `show: active` (an/offen/> 0) oder `show: problem` |
| Kreise in fester Reihenfolge | `arrange: sequence` an der Karte |
| eine Farbe nach Wert / Zustand | `color: { steps: [...] }` bzw. `color: { state: {...} }` |
| eine Farbe nach einer anderen Entität | `color: { entity: …, state: {...} }` |
| je Zustand eigenes Symbol / Text | `states:` am Element |
| Teilwerte über die Zeit vergleichen | `lanes:` am Kopfwert |
| weitere Verläufe im Detailfenster | `details:` an Element oder Kopfwert |
| laufende Summen (Ertrag, Ersparnis) | `tiles:` am Kopfwert |
| kWh im gewählten Zeitraum (Bezug, Einspeisung) | `tiles:` mit `value: range` |
| kWh aus einem Leistungssensor (W) | `tiles:` mit `value: energy` |
| eine Einstellung bedienen | `controls:` am Kopfwert, optional mit `when` |
| erst nach zweitem Tipp schalten | `confirm: true` |
| eine andere Seite öffnen / Skript starten | `tap_action` / `hold_action` (wie in HA-Karten) |
| Internet-Verfügbarkeit am Router | `uptime: [{ entity: …, name: Internet }]` |
| verbundene Geräte auflisten | `clients:` |
