# Unbeheizte Räume

Vollständige Karten zum Kopieren: in eine manuelle Karte einfügen, die Entity-IDs gegen die eigenen tauschen, fertig. Die IDs sind erfunden, die Struktur stammt aus echten Karten. `shape: halo` ist überall weggelassen – Geschmackssache.

## Raum ohne Heizung (Keller, Garage)

Nur Messwerte und Sicherheit. Rauch-, Wasser- und Gasmelder brauchen keine Option: Löst einer aus, wird die Karte rot und zeigt oben einen Hinweis. Werte und Symbol bleiben ruhig; die Hinweiszeile nennt Schimmelrisiko und ob Lüften hilft, das Raumklima-Fenster (Tipp auf die Temperatur) rechnet es vor und gibt Tipps für unbeheizte Räume.

<figure markdown="span">
  ![Keller: Schimmelrisiko hoch · Nicht lüften](../assets/keller-nicht-lueften.webp){ width="260" } ![Keller: Meldungen mit Rechnung](../assets/keller-meldungen.webp){ width="380" }
  <figcaption>Keller: Die Zeile sagt, was los ist – das Fenster rechnet vor, warum Lüften gerade nicht hilft.</figcaption>
</figure>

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
