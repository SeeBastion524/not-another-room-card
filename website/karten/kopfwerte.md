# Kopfwerte

Die Werte oben auf der Karte (`header`). Der erste ist am größten, die übrigen etwas kleiner daneben.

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
