---
description: "Eine Terrassenkarte für Home Assistant mit Außenwerten und einer Gartenpumpe, die im Winter Pause macht: fertiges YAML zum Kopieren."
translation: "recipes/outdoors/"
---

# Außenbereich

Vollständige Karten zum Kopieren: in eine manuelle Karte einfügen, die Entity-IDs gegen die eigenen tauschen, fertig. Die IDs sind erfunden, die Struktur stammt aus echten Karten. `shape: halo` ist überall weggelassen – Geschmackssache.

## Terrasse mit Gartenpumpe (Pause im Winter)

Kein Raumklima, nur Außenwerte – und eine Pumpe, deren Zwischenstecker im Winter ausgesteckt ist. Auf der Rückseite pausiert, bleibt die Karte ruhig, bis der Stecker im Frühjahr wieder online ist ([Pause](../karten/gesundheit.md#pause-erwartet-offline)).

<figure markdown="span">
  ![Terrasse: Pumpe offline, pausieren, Karte ruhig](../assets/pause-de.webp)
  <figcaption>Die Pumpe ist abgebaut: einmal pausieren, und die Karte bleibt ruhig.</figcaption>
</figure>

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
