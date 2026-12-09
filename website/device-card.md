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

Gesundheit (offline, Batterie, Problem-Sensoren, Updates, „still“, Pause) gilt für das ganze Gerät; die Rückseite zeigt seine Entitäten und – wenn eine Entität des Geräts sie kennt (z. B. `device_tracker` mit Attribut `ip`) – die IP-Adresse zum Kopieren; sonst aus dem `link`-Tracker der Karte oder einem Router-Tracker mit derselben MAC. Das gilt auch für die Rückseite der Room Card.


## So sieht es aus

Übersicht und Details – links ruhig, rechts mit allen Kreisen:

<figure markdown="span">
  ![Smart Meter, Solarbank und PV als Device Cards](assets/balkonkraftwerk.webp){ width="420" }
  <figcaption>Smart Meter, Solarbank und PV: links ruhig, rechts mit WLAN, Cloud, Betriebszustand, Hausabgabe und den vier PV-Eingängen.</figcaption>
</figure>

<figure markdown="span">
  ![Netzwerk-Geräte in der Übersicht](assets/netzwerk-ruhig.webp)
  <figcaption>Netzwerk in der Übersicht: Durchsatz am Gateway, Clients an Switch und Access Points.</figcaption>
</figure>

<figure markdown="span">
  ![Netzwerk-Geräte mit allen Kreisen](assets/netzwerk-details.webp)
  <figcaption>Mit allen Kreisen: Verbindung, LED, Clients und Latenzen ins Internet.</figcaption>
</figure>

Detailfenster mit Bilanz, Betriebszustand und Bändern je PV-Eingang:

<figure markdown="span">
  ![Solarbank: Detailfenster](assets/solarbank-verlauf.webp){ width="340" } ![PV-Module: Gesamt und Aufteilung](assets/pv-verlauf.webp){ width="340" }
  <figcaption>Solarbank: Kacheln mit Zuwachs im Zeitraum, Bilanz als Bänder, Betriebszustand als Zeitleiste. PV: Gesamtleistung und jeder Eingang als eigenes Band – ein schwaches Modul fällt sofort auf.</figcaption>
</figure>

Beispiele: [Gateway, Access Point, WLAN, Smart Meter, PV, Speicher](beispiele.md).
