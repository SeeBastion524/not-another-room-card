---
description: "Die erste Raumkarte für Home Assistant in wenigen Minuten: mit einem Namen oder Bereich anfangen, dann Temperatur, Licht und Fenster ergänzen."
translation: "first-card/"
---

# Erste Karte

Eine Room Card braucht nur einen Namen oder einen Bereich. Alles Weitere kommt Schritt für Schritt dazu.

```yaml
type: custom:not-another-room-card
area: wohnzimmer
```

Name und Symbol kommen aus dem Bereich. Mit `name:` und `icon:` lassen sie sich überschreiben.

## Kopfwerte

Die Werte oben, nebeneinander; der erste ist am größten.

```yaml
header:
  - sensor.wohnzimmer_temperatur
  - sensor.wohnzimmer_feuchte
```

Mit einer Heizung wird aus der Temperatur ein **Klima-Kanal** – Ist, Soll und Ventile aus einer Entität, mit Ampel, ob die Heizung ihr Ziel erreicht:

```yaml
header:
  - channels:
      - climate: climate.wohnzimmer
  - entity: climate.wohnzimmer
    attribute: current_humidity
```

Mehr: [Kopfwerte](karten/kopfwerte.md), [Raumklima](karten/raumklima.md).

## Kreise

Um das Raum-Symbol liegen die **Elemente** – Licht, Fenster, Geräte. Die Kurzform ist nur die Entität:

```yaml
elements:
  - light.wohnzimmer_decke
  - cover.wohnzimmer_vorhang
  - entity: binary_sensor.wohnzimmer_fenster
    show: active          # nur sichtbar, wenn offen
```

Tippen schaltet das Licht, öffnet beim Vorhang die Steuerung und bei Sensoren den Verlauf. Halten öffnet immer das Detailfenster. Mehr: [Kreise](karten/kreise.md).

## Wie es weitergeht

- [Darstellung](karten/darstellung.md): Form, Größe, Bild statt Symbol.
- [Gesundheit & Rückseite](karten/gesundheit.md): was das Eselsohr bedeutet.
- [Incident Card](incident-card.md): das ganze Haus auf einen Blick, sobald ein paar Karten stehen – eine Zeile YAML.
- [Rezepte](rezepte/heizung.md): fertige Karten nach Aufgabe – Heizung, unbeheizte Räume, Küche, Netzwerk, Energie, Außen.
- [Mit KI bauen](mit-ki.md): die Referenz zum Kopieren in einen KI-Chat.
- Wer lieber klickt: der [Editor](editor.md).
