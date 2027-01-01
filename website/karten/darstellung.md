---
description: "Kachel, Halo oder Vollkreis, Größen von klein bis groß, Bild statt Symbol: so passt die Karte ins eigene Home-Assistant-Dashboard."
translation: "cards/appearance/"
---

# Darstellung

<figure markdown="span">
  ![Karte, Halo und Vollkreis](../assets/form-de.webp)
  <figcaption>Dieselbe Karte als Kachel, als Halo und mit Vollkreis.</figcaption>
</figure>

| Option | Bedeutung |
|---|---|
| `shape` | nur `radial`: `card` (Standard, rechteckige Karte) · `halo` – runder Hintergrund, der zum Rand weich in das Dashboard ausblendet (Theme-Hintergrund bzw. Glas bleiben); Kreise und Texte liegen darüber und dürfen in den Auslauf reichen. Statt des Eselsohrs sitzt dann ein Dreh-Symbol ⇄ über dem Raum-Icon, das bei Problemen gelb bzw. rot leuchtet. Die Rückseite (Geräte) bleibt eine normale Karte. Mit `halo` (siehe unten) passt die Form auf jeden Hintergrund |
| `halo` | nur mit `shape: halo` – wie kräftig die runde Scheibe ist: `none` (Standard, keine Scheibe – der Inhalt liegt direkt auf dem Dashboard) · `soft` (dezenter Schein; auf einfarbig dunklen Themes können feine Ringe sichtbar werden) · `theme` (die volle Karte des Themes, z. B. Glas – kräftiger). Der Schein direkt um das Bild in der Mitte bleibt immer. Themes können die Stärke über `--arc-halo-opacity` vorgeben (Standard 0,5) |
| `glow` | Schein direkt um Bild bzw. Raum-Symbol in der Mitte (Karte und Halo): `soft` (Standard, dezentes Weiß) · `theme` (Primärfarbe des Themes, Theme-Variable `--arc-glow-color`) · `none` (kein Schein). Die rote Umrandung und der rote Schein bei Alarm sowie die Scheine der Kreise bleiben davon unberührt |
| `arc` | nur `radial`: wie weit die Elemente das Raum-Icon umkreisen – `180` (Standard, Halbkreis) · `270` (Dreiviertelkreis wie ein Tacho; Kopfwerte unter den Kreisen; bis 9 Elemente) · `360` (Vollkreis; die Kopfwerte stehen klein mit Symbolen unter dem Icon; bis 10 Elemente, die Hinweiszeile (Schimmelrisiko) steht dann nur im Detailfenster). Die Karte ist nur so hoch, wie die Kreise es brauchen |
| `size` | `auto` (Standard, nach Kartenbreite: **l** ab etwa 240 px, darunter **s**, ab etwa 600 px ohne Halo **xl**) · fest `s` · `m` · `l` · `xl`. radial: **xl** Werte links + Kreis rechts, **alle** Elemente ohne „+n“ (ab 8 als voller Ring, die Karte wächst mit) · **l** Kreis oben, Werte darunter · **m** wie l, ohne lange Kreis-Texte und ohne Infozeile der Gerätekarte · **s** 2 Kreise + „+n“, nur Hauptwert, Hinweiszeile nur mit der wichtigsten gelben oder roten Meldung. Eine Warnung steht also in jeder Größe auf der Karte (Ausnahme `arc: 360`). Auf schmalen Karten (`auto`, etwa 240–320 px, z. B. auf dem Handy) stehen höchstens 5 Plätze am Bogen, der Rest unter „+n“ |
| `scale` | Größe des Inhalts, `0.6` … `1.4` (Standard `1`) – Schrift, Kreise, Icon und Abstände gemeinsam; die Karte füllt weiter ihren Platz im Raster. Kombinierbar mit `grid_options.columns` (Breite der Karte) und `size` (wie viel gezeigt wird) |
| `image` | nur `radial`: Bild statt Icon in der Mitte, z. B. `/local/raeume/wohnzimmer.jpg`; läuft nach außen weich aus |
| `image_fit` | nur mit `image`: `contain` (Standard) – ganzes Bild, kleiner in der Mitte, weicher Rand (Produktbilder, freigestellte PNGs) · `cover` – füllt den Kreis und läuft nach außen aus (Raumfotos) |
| `image_style` | Darstellung der Bilder (Mitte und Kreise): `photo` (Standard) · `mono` (Graustufen, ruhig) · `icon` (Umriss in der Symbolfarbe, wirkt wie ein Icon – braucht ein PNG mit transparentem Hintergrund) |
| `show_name` | `true` (Standard) · `false` – Kopfzeile mit Name und Icon ausblenden |
| `header_icons` | `true` (Standard) · `false` – kleine Symbole vor den Kopfwerten (Thermometer, Tropfen …); je Kopfwert mit `icon: mdi:…` überschreiben oder `icon: false` ausblenden |
| `arrange` | Reihenfolge auf dem Bogen: `priority` (Standard – Probleme und Wichtiges oben) oder `sequence` (von links nach rechts in der Reihenfolge der `elements`, z. B. PV1 … PV4) |
| `view` | Startansicht: `values` (Standard) · `devices` |

## Mini-Modus ⇄ Vollmodus

<figure markdown="span">
  ![Mini-Modus: nur Werte, Probleme bleiben sichtbar](../assets/seite-mini-de.webp)
  <figcaption>Mini-Modus: Werte und Ampel, Kreise nur bei Problemen. Die Küche meldet sich: Der Kühlschrank verliert immer wieder kurz die Verbindung.</figcaption>
</figure>

<figure markdown="span">
  ![Vollmodus: alle Kreise](../assets/seite-voll-de.webp)
  <figcaption>Vollmodus: alle Kreise mit Zustand. Ein Tipp auf ein Raum-Icon schaltet alle Karten der Seite um.</figcaption>
</figure>

Ein Tipp auf das Raum-Icon (bzw. -Bild) schaltet alle Karten der Seite zwischen Vollmodus (alle Kreise) und Mini-Modus um. Der Mini-Modus zeigt nur Kreise mit Problem (offline, Alarm, Meldung) – eine ruhige Karte heißt also wirklich „alles in Ordnung“; Werte, Ampel, Hinweiszeile (je nach Größe), Eselsohr und Sicherheitsalarm bleiben. „+n“ am Icon zeigt, wie viele Kreise ausgeblendet sind; Karte und Raum-Icon behalten Größe und Position. Gemerkt wird der Zustand pro Gerät und Dashboard-Seite (Wandpanel im Mini-Modus, Handy im Vollmodus). Startzustand ohne gemerkten Wert: `display: overview` (Mini-Modus) bzw. `details` (Vollmodus, Standard). Gilt fürs Radial-Layout.

## Dichte und Breite

Die Karte passt sich ihrer Breite automatisch an – unter ca. 280 px verschwinden Segment-Texte, unter ca. 200 px bleiben nur Hauptwert und Icons (Farbe trägt die Information).

Karte bearbeiten → Reiter **Layout** → Breite per Regler/Raster einstellen. Oder im YAML:

```yaml
grid_options:
  columns: 6   # 12 = volle Abschnittsbreite (Standard), 6 = halbe
```
