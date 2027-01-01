---
description: "Eine Küchenkarte für Home Assistant mit Kühlschrank, Gefrierfach und Haushaltsgeräten: fertiges YAML zum Kopieren und Anpassen."
translation: "recipes/kitchen/"
---

# Küche & Kühlschrank

Vollständige Karten zum Kopieren: in eine manuelle Karte einfügen, die Entity-IDs gegen die eigenen tauschen, fertig. Die IDs sind erfunden, die Struktur stammt aus echten Karten. `shape: halo` ist überall weggelassen – Geschmackssache.

## Küche mit Kühlschrank und Geräten

<figure markdown="span">
  ![Küche mit Kühlschrank-Kreis](../assets/kueche-de.webp){ width="300" } ![Kühlschrank: Verlauf](../assets/kuehlschrank-verlauf-de.webp){ width="340" }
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
    signals:                                     # offene Tür: der Kreis wird gelb und zeigt dieses Symbol
      - entity: binary_sensor.kuehlschrank_tuer
        icon: mdi:fridge-alert-outline
  - entity: sensor.spuelmaschine_status
    show: active
  - entity: media_player.kueche                  # Titel und Cover während der Wiedergabe
```
