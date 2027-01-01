---
description: "Fertige Home-Assistant-Karten für beheizte Räume: mit Heizkörpern oder Fußbodenheizung, Sollwert, Ventilen und Raumklima. Zum Kopieren."
translation: "recipes/heating/"
---

# Heizung

Vollständige Karten zum Kopieren: in eine manuelle Karte einfügen, die Entity-IDs gegen die eigenen tauschen, fertig. Die IDs sind erfunden, die Struktur stammt aus echten Karten. `shape: halo` ist überall weggelassen – Geschmackssache.

## Raum mit Heizkörpern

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
    room_climate: true           # auch als Zeitleiste im Raumklima-Verlauf
  - entity: binary_sensor.wohnzimmer_fenster
    show: active                 # nur sichtbar, wenn offen
```

Ist das Fenster offen, während die Heizung nachregelt, steht „Fenster offen – Heizung läuft!“ statt „zu kalt“. Fensterkontakte auf der Karte zählen dafür automatisch; andere über `windows: [...]`.

## Raum mit Fußbodenheizung

Fußbodenheizung reagiert träge – die Karte wartet länger, bevor sie meldet. Schlafzimmer kühler: eigener Komfortbereich.

<figure markdown="span">
  ![Raumklima mit drei Heizkreisen als Bänder](../assets/raumklima-fussboden-de.webp){ width="340" }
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
