---
description: "Temperatur, Luftfeuchte, Leistung oder Datenrate groß oben auf der Karte: alle Optionen für Kopfwerte, mit Farbregeln und YAML-Beispielen."
translation: "cards/header/"
---

# Kopfwerte

Die Werte oben auf der Karte (`header`). Der erste ist am größten, die übrigen etwas kleiner daneben. Die Zahl steht vorn, die Einheit klein dahinter (`21,4 °C`, `58 %`, `366 W`, `0,0 Mbit/s`) – erst der Wert, dann die Einheit. Einen Sollwert („Soll …“) zeigt der Kopf nicht; den gibt es im Detailfenster.

## Kurzform und Objekt

```yaml
header:
  - sensor.temperatur                 # Kurzform
  - entity: climate.wohnzimmer        # Objekt
    attribute: current_humidity
    name: Feuchte
    icon: mdi:water-percent
```

Als Objekt:

- `entity`, optional `attribute` (z. B. `current_humidity` eines Thermostats)
- `name`, `icon` (`false` blendet das Symbol aus)
- `color` – Farbregel fürs Symbol (siehe unten)
- `show: active` – nur anzeigen, solange der Wert aktiv ist (Farbregel nicht `neutral`, ohne Regel > 0 bzw. an). Gedacht für Werte, die sich ausschließen: Netzbezug ↔ Einspeisung, Laden ↔ Entladen – nicht für Werte, die gleichzeitig laufen (Download/Upload). Der erste, große Kopfwert bleibt immer stehen, auch bei 0; nicht erreichbare Werte bleiben sichtbar. Damit beide nicht gleich aussehen, unterschiedliche Farben vergeben, z. B. Bezug `cold`, Einspeisung `sun`.
- `absolute_humidity` – `true` (aus Temperatur und Feuchte berechnet) oder ein Sensor; im Detailfenster als zweite Linie in g/m³
- fürs Detailfenster: `lanes` + `lanes_title` (Anteile als Bänder), `details` (weitere Verläufe; innere Listen teilen sich ein Diagramm), `tiles` (Kacheln mit Wert und Zuwachs im Zeitraum; als Objekt `{ entity, name, icon, value: range }` steht die Menge im Zeitraum groß (höchstens 2 Nachkommastellen) – z. B. kWh Bezug heute oder in den letzten 24 h; den Zählerstand darunter gibt es nur mit `total: true`; `value: energy` rechnet aus einem Leistungssensor (W/kW) die kWh im Zeitraum, z. B. je PV-Eingang ohne eigenen Zähler), `controls` (Bedienelemente, optional mit `when`), `chart: false` (kein eigener Verlauf)
- `tap_action`, `hold_action` – siehe [Editor & Aktionen](../editor.md#aktionen)

## Außenwerte (`outdoor`)

Für Terrasse, Balkon oder Garten – Räume ohne eigene Sensoren:

```yaml
header:
  - outdoor: temperature
  - outdoor: humidity
```

Die Karte nimmt dieselbe Außenquelle wie für Schimmelrisiko und Lüften: die Karten-Option `outdoor:` (Wetter-Entität oder Außensensor; bei einem Sensor wird die Feuchte vom selben Gerät genommen), sonst die gefundene Wetter-Entität. Findet sie keine, steht der Wert sichtbar als „fehlt“ da. Außenwerte werden **nie** am Komfortbereich für Innenräume gemessen: keine gelbe Feuchte bei 95 % im Nebel, kein Komfortband im Detailfenster, und sie zählen nicht als Raumfeuchte für Taupunkt oder Schimmel. Die Temperatur steht wie in den Räumen mit einer Nachkommastelle („6,3 °C“). Optional: `name`, `icon`, `color`, `tap_action`, `hold_action`.

## Klima-Kanal

`climate: climate.x` (liest Ist, Soll, Feuchte aus einer Entität) **oder** `current` + optional `target`; optional `actuators` (Stellgrößen, z. B. Ventile): Entität, Liste oder `{ group: [...], display: segments }`; Mitglieder mit Kurzname `{ entity, name: L }`.

```yaml
header:
  - channels:
      - climate: climate.bad
        actuators: sensor.bad_ventil
  - entity: climate.bad
    attribute: current_humidity
    absolute_humidity: true
```

## Farbe

Eine `color`-Regel färbt das **Symbol** des Kopfwerts, die Zahl bleibt ruhig – z. B. Netzbezug grün, sobald Strom fließt. Aufbau wie bei den [Kreisen](kreise.md#farbregeln).

```yaml
- entity: sensor.netzbezug
  icon: mdi:transmission-tower-export
  color:
    steps:
      - { from: 0, color: neutral }
      - { from: 1, color: ok }
```

## Ein Detailfenster für alle Kopfwerte

Tippen auf einen Kopfwert öffnet ein gemeinsames Detailfenster für den ganzen Kopf: alle Werte auf einer Zeitachse mit einer Leselinie. Hat die Karte nur einen Kopfwert, heißt das Fenster wie sein Gerät.
