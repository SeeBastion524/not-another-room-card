# Not Another Room Card

[English](README.md) · **Deutsch**

[![Home Assistant](https://img.shields.io/badge/Home%20Assistant-Dashboard-41BDF5?logo=homeassistant&logoColor=white)](https://www.home-assistant.io/)
[![Lovelace](https://img.shields.io/badge/Lovelace-Room%20%26%20Device%20Card-03a9f4)](https://www.home-assistant.io/dashboards/)
[![Bundle](https://img.shields.io/badge/Bundle-~73%20kB%20gzip-brightgreen)](#)
[![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-yellow.svg)](LICENSE)
[![Doku](https://img.shields.io/badge/Doku-deutsch-blue?logo=materialformkdocs&logoColor=white)](https://seebastion524.github.io/not-another-room-card/)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-Kaffee%20spendieren-FF5E5B?logo=ko-fi&logoColor=white)](https://ko-fi.com/seebastion524)
[![Release](https://img.shields.io/github/v/release/SeeBastion524/not-another-room-card)](https://github.com/SeeBastion524/not-another-room-card/releases)
[![Stars](https://img.shields.io/github/stars/SeeBastion524/not-another-room-card?style=flat)](https://github.com/SeeBastion524/not-another-room-card/stargazers)

**Weniger sehen. Mehr wissen.**

**Kennst du das?**

- Läuft deine Heizung eigentlich richtig – oder kämpft sie gegen ein offenes Fenster, ein hängendes Ventil, eine zu niedrige Vorlauftemperatur?
- Ist die Luft im Schlafzimmer schon verbraucht – und wie lange solltest du bei 3 °C draußen lüften, ohne auszukühlen?
- Wächst hinter dem Schrank Schimmel, obwohl dein Hygrometer brave 55 % zeigt?
- Ist der Kühlschrank wirklich kalt genug – oder steht die Tür seit zehn Minuten offen?
- Welches Gerät ist gestern dreimal kurz aus dem WLAN geflogen?
- Welches PV-Modul liefert weniger als die anderen – und warum ist der Akku schon wieder leer?
- Und warum muss eine Raumkarte, die all das weiß, aussehen wie ein Flugzeug-Cockpit?

**Not Another Room Card beantwortet diese Fragen – und schweigt, solange es nichts zu sagen gibt.**

![Raumkarten eines Stockwerks mit allen Kreisen](website/assets/uebersicht-details.webp)
<p align="center"><sub>Ein Stockwerk mit allen Details: Temperatur mit Sollwert, Feuchte und Taupunkt – darum Kreise für Ventile, Fenster, Licht und Geräte. Gelb heißt „schau mal“.</sub></p>

> [!WARNING]
> **Noch in Entwicklung.** Die Karten laufen täglich auf meinen eigenen Wandpanels – aber nicht jede Option ist mit jeder Integration und jedem Gerät getestet. Version 0.x heißt: Es kann noch Fehler geben, und Optionen können sich ändern. Rückmeldungen und Fehlerberichte sind sehr willkommen.

## Was es so noch nicht gab

- 🔴 **Meldungen genau dort, wo sie hingehören:** Rauch, Wasser, Gas, schwache Batterie, offline, Wackelkontakt, Firmware-Update. Die Karte findet die passenden Sensoren der Geräte selbst und zeigt das Ereignis als kleines Abzeichen am betroffenen Kreis. Ein Sicherheitsalarm färbt den ganzen Raum rot und steht oben als Hinweis.
- ⇄ **Die Karte umdrehen:** Ein Tipp auf das Dreh-Symbol ⇄ (bzw. das Eselsohr) wendet die Karte. Hinten stehen alle Geräte des Raums, Probleme zuerst, mit Modell, Firmware, Entity-IDs und einem Pause-Knopf für Geräte, die gerade absichtlich aus sind.
- ⏸ **Pause statt Dauerfehler:** Die Gartenpumpe ist im Winter abgebaut, ihr Zwischenstecker ausgesteckt? Auf der Rückseite das Gerät pausieren: Es zeigt ein ruhiges graues „Pause“ statt eines Fehlers. Ist der Stecker wieder online, überwacht die Karte es von selbst weiter.
- ◯ **Halo statt Kasten:** Mit `shape: halo` verschwindet der Kartenrahmen. Ein runder Schein läuft weich ins Dashboard aus, Kreise und Werte schweben darüber. Das Dashboard wirkt wie ein Grundriss, nicht wie eine Kachelwand.
- ◐ **Ruhig oder ausführlich, mit einem Tipp:** Ein Tipp aufs Raum-Icon schaltet alle Karten der Seite um. In der Übersicht stehen nur die Werte, Kreise nur bei Problemen; in den Details alles. Gemerkt wird das pro Gerät: Das Wandpanel bleibt ruhig, das Handy zeigt alles.
- ⤢ **Passt sich dem Platz an:** `size: auto` wählt nach Kartenbreite s, m, l oder xl, von der kleinen Kachel mit dem Hauptwert bis zum vollen Ring mit allen Kreisen. `scale` vergrößert alles gemeinsam, etwa für ein Wandpanel, auf das man aus drei Metern schaut.

<p align="center">
  <img src="website/assets/umdrehen.webp" alt="Übersicht, Details und Rückseite einer Raumkarte" width="45%">
  <br><sub>Ruhig → Details → umgedreht: Ein Tipp aufs Raum-Icon zeigt alle Kreise, ein Tipp auf ⇄ die Geräte dahinter. Das rote ⇄ verrät schon vorne, dass der Kühlschrank ständig kurz offline ist.</sub>
</p>

## Auf den ersten Blick clean. Auf den zweiten ganz tief.

- ⚪🟡🔴 **Ein Blick:** Ist die Karte farblos, ist alles gut. Gelb heißt „schau mal“, rot heißt „jetzt“.
- 👆 **Ein Tipp:** Licht schalten, Vorhang fahren, Sollwert ändern.
- ✋ **Gedrückt halten:** das Detailfenster mit allen Verläufen auf einer Zeitachse, Ventilen als Bändern, Uptime wie auf einer Statusseite und der Steuerung.

<p align="center">
  <img src="website/assets/wohnzimmer.webp" alt="Wohnzimmer: ruhige Übersicht und Details" width="60%">
  <br><sub>Links die Übersicht: nur Werte, „+6“ ausgeblendete Kreise. Rechts nach einem Tipp aufs Raum-Icon: alle Kreise mit Zustand.</sub>
</p>
<p align="center">
  <img src="website/assets/raumklima-steuerung.webp" alt="Raumklima: Steuerung" width="45%">
  <img src="website/assets/raumklima-verlauf.webp" alt="Raumklima: Verlauf" width="28%">
  <br><sub>Raumklima-Fenster: Sollwert mit Komfortbereich, Regelabweichung und Schimmelrisiko – daneben Temperatur, Feuchte und Ventile auf einer Zeitachse.</sub>
</p>
<p align="center">
  <img src="website/assets/kueche.webp" alt="Küche: Vorderseite mit rotem Dreh-Symbol" width="38%">
  <img src="website/assets/rueckseite.webp" alt="Rückseite: Geräte mit Problem zuerst" width="43%">
  <br><sub>Umdrehen: Das Dreh-Symbol ⇄ leuchtet rot, weil der Kühlschrank ständig kurz offline ist. Die Rückseite nennt das Gerät, den Grund, die Entity-IDs zum Kopieren und einen Pause-Knopf.</sub>
</p>

## Was unter der Haube steckt

- 🔥 **Heizungs-Check:** Erreicht der Raum seinen Sollwert? Kurze Ausreißer bleiben grün. „Steigt trotz Heizen nicht“ wird rot, mit dem Hinweis, wo du suchen solltest. Läuft die Heizung bei offenem Fenster, sagt die Karte es dir.
- 💧 **Schimmel und Taupunkt:** Die Karte schätzt die Feuchte an der kältesten Stelle der Wand, nicht nur in der Raumluft. Unbeheizte Räume wie der Keller bleiben ruhig und bekommen im Detailfenster praktische Tipps.
- 🌬️ **Lüften mit Ansage:** CO₂ nach den Werten des Umweltbundesamts, mit einer Lüftungsdauer, die zur Außentemperatur passt.
- 🩺 **Gerätegesundheit ohne eine Zeile Konfiguration:** Geräte offline, schwache Batterien, Wackelkontakte, Firmware-Updates, Rauch- und Wassermelder.
- ⚡ **Energie verstehen:** PV-Eingänge, Akku und Hausbedarf als Bilanz auf einer Zeitachse. So siehst du, warum der Akku leer ist.
- 📶 **Netzwerk im Griff:** Router, Access Points, das Gäste-WLAN mit QR-Code zum Scannen direkt am Panel.
- 🪶 **Leicht auf dem Wandpanel:** eine Datei, rund 73 kB, die nur neu zeichnet, wenn sich etwas ändert. Die Farben kommen aus deinem Theme.

## Zwei Karten

- 🏠 **Room Card** (`custom:not-another-room-card`) – ein Raum: Kopfwerte wie Temperatur und Feuchte, darum Kreise für Licht, Fenster, Geräte.
- 🔌 **Device Card** (`custom:not-another-device-card`) – ein Gerät im selben Look: Router, Access Point, WLAN, Smart Meter, PV, Batteriespeicher.

<p align="center">
  <img src="website/assets/balkonkraftwerk.webp" alt="Device Cards: Smart Meter, Solarbank, PV" width="40%">
  <img src="website/assets/solarbank-verlauf.webp" alt="Solarbank: Bilanz und Betriebszustand" width="38%">
  <br><sub>Device Cards für Smart Meter, Solarbank und PV – ruhig und mit allen Kreisen. Daneben die Solarbank: Kacheln, Bilanz in Bändern, Betriebszustand als Zeitleiste.</sub>
</p>

## Voraussetzungen

- **Home Assistant** – entwickelt und getestet mit einem aktuellen Home Assistant (Stand Dezember 2026). Für die Installation über den Marketplace ab 2026.11.
- **Keine weiteren Abhängigkeiten:** kein card-mod, keine Begleit-Integration, keine Templates, kein eigenes JavaScript. Eine einzige Datei.
- **Verläufe** kommen aus dem eingebauten Verlauf von Home Assistant (Recorder) – was dort gespeichert wird, zeigt das Detailfenster.
- **Optional:** eine Wetter-Entität. Die Karte findet sie selbst und nutzt die Außentemperatur für Schimmelrisiko und Lüftungshinweise.
- **Themes:** Alle Farben kommen aus deinem Theme, helle und dunkle Standard-Themes funktionieren. Entwickelt wurde die Karte auf **Frosted Glass (dunkel)** – mit diesem Theme und `shape: halo` harmoniert sie besonders gut, so wie auf den Bildern.

## Schnellstart

1. **Installieren** – über den Marketplace (ab Home Assistant 2026.11):
   1. *Einstellungen → Marketplace → Über Link hinzufügen*, `https://github.com/SeeBastion524/not-another-room-card` eintragen. Damit ist das Repo bekannt, aber noch nicht installiert.
   2. Reiter *Durchstöbern* → nach „Not Another Room Card“ suchen → öffnen → *Installieren*, Version wählen.
   3. Browser neu laden. Der Marketplace trägt die Ressource selbst ein.

   *Oder manuell:* `not-another-room-card.js` aus dem neuesten [Release](https://github.com/SeeBastion524/not-another-room-card/releases) nach `/config/www/` kopieren und unter *Einstellungen → Dashboards → ⋮ → Ressourcen* `/local/not-another-room-card.js?v=1` als *JavaScript-Modul* eintragen.
2. Karte anlegen:

```yaml
type: custom:not-another-room-card
area: wohnzimmer
header:
  - channels:
      - climate: climate.wohnzimmer
  - entity: climate.wohnzimmer
    attribute: current_humidity
elements:
  - light.wohnzimmer_decke
  - cover.wohnzimmer_vorhang
```

## Dokumentation

Ausführlich, mit Beispielen zum Kopieren: **[seebastion524.github.io/not-another-room-card](https://seebastion524.github.io/not-another-room-card/)** – u. a. [Installation](https://seebastion524.github.io/not-another-room-card/installation/), [Beispiele](https://seebastion524.github.io/not-another-room-card/beispiele/) und die [Optionen-Referenz](https://seebastion524.github.io/not-another-room-card/referenz/). Auch auf [Englisch](https://seebastion524.github.io/not-another-room-card/en/). Die Quellen liegen in [`website/`](website/) (Deutsch) und [`website-en/`](website-en/) (Englisch).

## Entwicklung

- `npm ci` · `npm test` (Kernlogik) · `npm run test:ui` (Detailfenster-Anfragen der Karte) · `npm run build` → `dist/not-another-room-card.js`
- Doku-Seite lokal: `uvx zensical@0.1.6 serve` oder `pip install zensical==0.1.6 && zensical serve` (Inhalt in `website/`, Einstellungen in `zensical.toml`).
- Fehler und Wünsche gern als [Issue](https://github.com/SeeBastion524/not-another-room-card/issues).

## ☕ Unterstützen

Die Karte ist kostenlos und bleibt es. Wenn sie dir den Alltag erleichtert, freue ich mich über einen Kaffee – das ist freiwillig und hilft, die nächste Version zu bauen.

[![Unterstütze mich auf Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/seebastion524)

## Lizenz

MIT
