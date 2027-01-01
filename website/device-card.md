---
description: "Eine Karte für ein einzelnes Gerät in Home Assistant: Router, Switch, Access Point, NAS oder Drucker mit Werten, Verbindung und Firmware."
translation: "device-card/"
---

# Device Card

Ein Gerät im Look der Room Card – z. B. je eine Karte pro Router, Switch oder Access Point auf einer Netzwerk-Seite.

```yaml
type: custom:not-another-device-card
entity: sensor.gateway_cpu_auslastung   # irgendeine Entität des Geräts (oder device: <Geräte-ID>)
image: /local/images/gateway.png        # Produktbild in der Mitte (optional)
shape: halo
info: [model, firmware]
```

| Option | Bedeutung |
|---|---|
| `entity` / `device` | Welches Gerät: eine beliebige Entität des Geräts **oder** die Geräte-ID (eines von beiden ist Pflicht) |
| `name` | Standard: Name des Geräts in HA |
| `elements` / `header` | wie bei der Room Card. Ohne Angabe zeigt die Karte die **Hauptentitäten** des Geräts als Kreise (ohne Diagnose-/Konfigurations-, ausgeblendete und deaktivierte Entitäten, ohne Knöpfe/Updates) |
| `info` | ruhige Zeile unter den Werten. Standard `[model, firmware]`; möglich: `model` · `firmware` · `manufacturer` · `area`, beliebige Entitäten (z. B. die IP-Adresse) oder ausführlich `{ entity: …, attribute: …, icon: mdi:… }` bzw. `{ key: firmware, icon: mdi:memory }`, oder fester Text für Angaben, die HA nicht kennt: `{ text: 5 GHz, icon: mdi:wifi }`; `false` blendet sie aus |
| alle übrigen | wie Room Card: `arc`, `shape`, `scale`, `size`, `image`, `image_fit` … |

**Hinweiszeile:** Unter den Werten steht sparsam, was mit dem Gerät los ist – nur wenn etwas ist: „Nicht erreichbar seit 2 h“, „Batterie 8 % – 2× AAA tauschen“ (Typ aus Battery Notes), der Name eines Problem-Sensors („Überhitzung“), „Keine neuen Werte seit 3 Tagen – Batterie oder Funk prüfen“, „Verbindung instabil“, und als neutraler Tipp „Update 1.4.2 verfügbar“ bzw. „Update läuft – 45 %“. Höchstens zwei Aussagen, rot vor gelb vor Tipp; ist das Gerät nicht erreichbar, steht nur das da. Dienste (Wetter, Cloud) und pausierte Geräte bleiben still. Ein Tipp auf die Zeile dreht die Karte auf die Rückseite. Schalter: `hints: [health]` ohne Updates, `hints: [update]` nur Updates, `hints: []` gar nicht.

Gesundheit (offline, Batterie, Problem-Sensoren, Updates, „still“, Pause) gilt für das ganze Gerät; die Rückseite zeigt seine Entitäten und – wenn eine Entität des Geräts sie kennt (z. B. `device_tracker` mit Attribut `ip`) – die IP-Adresse zum Kopieren; sonst aus dem `link`-Tracker der Karte (gilt für das Gerät der Karte, auch wenn der Tracker in HA ein eigenes Gerät ist – typisch bei Cloud-Integrationen) oder einem Router-Tracker mit derselben MAC. Auf der Room Card verknüpft `link` am Kreis den Router-Eintrag mit dem Gerät des Kreises.

## So sieht es aus

<figure markdown="span">
  ![Device Card: ruhig, mit einem Hinweis und umgedreht](assets/device-de.webp)
</figure>

Im Vollmodus mit allen Kreisen:

<figure markdown="span">
  ![Smart Meter, Speicher und Photovoltaik als Device Cards](assets/energie-de.webp)
  <figcaption>Energie: Ein Kreis leuchtet, solange etwas fließt.</figcaption>
</figure>

<figure markdown="span">
  ![Gateway, Switch und Access Point als Device Cards](assets/netzwerk-de.webp)
  <figcaption>Netzwerk: Durchsatz am Gateway, Clients an Switch und Access Point.</figcaption>
</figure>

Detailfenster mit Bilanz, Betriebszustand und Bändern je PV-Eingang:

<figure markdown="span">
  ![Speicher: Detailfenster](assets/speicher-verlauf-de.webp){ width="330" } ![Photovoltaik: Gesamt und Aufteilung](assets/pv-verlauf-de.webp){ width="330" }
  <figcaption>Speicher: Kacheln mit Zuwachs im Zeitraum, Bilanz als Bänder, Betriebszustand als Zeitleiste. Photovoltaik: Gesamtleistung und jeder Eingang als eigenes Band – ein schwaches Modul (hier PV3) fällt sofort auf.</figcaption>
</figure>

Rezepte: [Netzwerk (Gateway, Access Point, WLAN)](rezepte/netzwerk.md) · [Energie (Smart Meter, PV, Speicher)](rezepte/energie.md).
