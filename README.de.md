# Not Another Room Card

[English](README.md) · **Deutsch**

![Not Another Room Card – ruhig im Alltag, spricht, wenn's zählt, erklärt, warum](website/assets/banner-de.webp)

[![Release](https://img.shields.io/github/v/release/SeeBastion524/not-another-room-card)](https://github.com/SeeBastion524/not-another-room-card/releases)
[![Home Assistant](https://img.shields.io/badge/Home%20Assistant-Dashboard-41BDF5?logo=homeassistant&logoColor=white)](https://www.home-assistant.io/)
[![Doku](https://img.shields.io/badge/Doku-deutsch-blue?logo=materialformkdocs&logoColor=white)](https://seebastion524.github.io/not-another-room-card/)
[![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-yellow.svg)](LICENSE)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-Kaffee%20spendieren-FF5E5B?logo=ko-fi&logoColor=white)](https://ko-fi.com/seebastion524)

**Weniger sehen. Mehr wissen.** Raum- und Gerätekarten für Home Assistant, die ruhig bleiben, solange alles gut ist – und in einem Satz sagen, was los ist, wenn nicht.

## Kennst du das?

- Läuft deine Heizung richtig – oder kämpft sie gegen ein offenes Fenster?
- Wächst hinter dem Schrank Schimmel, obwohl dein Hygrometer brave 55 % zeigt?
- Solltest du jetzt lüften – oder holst du dir damit nur feuchte Luft ins Haus?
- Welches Gerät ist gestern dreimal kurz aus dem WLAN geflogen?

**Not Another Room Card beantwortet das – und schweigt, solange es nichts zu sagen gibt.**

<p align="center">
  <img src="website/assets/energie-hero.webp" alt="Drei Gerätekarten: ein Tipp aufs Symbol zeigt alle Kreise, ein zweiter macht sie wieder ruhig; umgedreht stehen die Geräte dahinter" width="90%">
  <br><sub>Ein Tipp aufs Symbol: alle Karten der Seite zeigen ihre Kreise – und wieder ruhig. Umgedreht: die Geräte dahinter.</sub>
</p>

## Was deine Karte dir sagt

<p align="center">
  <img src="website/assets/bad-fenster-mini.webp" alt="Bad: Fenster seit 27 min offen – kühlt aus" width="31%">
  <img src="website/assets/keller-nicht-lueften.webp" alt="Keller: Schimmelrisiko hoch · Nicht lüften – Außenluft wäre hier 84 %" width="31%">
  <img src="website/assets/keller-rauchalarm.webp" alt="Keller im Rauchalarm: der ganze Raum rot" width="31%">
</p>

Keine Zahlenwand, sondern Sätze – echte Beispiele von der Karte:

- „Fenster seit 20 min offen – der Raum kühlt aus, Stoßlüften 3–5 min reicht“
- „Nicht lüften – Außenluft wäre hier 84 %“
- „Fenster offen – die Feuchte sinkt, draußen ist die Luft trockener“
- „Heizt, aber die Temperatur steigt nicht – Vorlauf, Ventil oder Pumpe prüfen“
- „Kühlschrank: getrennt – nicht im Netzwerk“
- „Update 1.6.2 verfügbar“

Und wenn es wirklich zählt – Rauch, Wasser, Gas –, wird der ganze Raum rot.

## Drei Versprechen

### Ruhig, solange alles gut ist

Farbe trägt Information: **farblos** heißt alles gut, **gelb** heißt „schau mal“, **rot** heißt „jetzt“. Im **Mini-Modus** zeigt die Karte nur Werte und das Auffällige; ein Tipp aufs Raum-Symbol schaltet alle Karten der Seite in den Vollmodus und zurück – gemerkt pro Gerät, damit das Wandpanel ruhig bleibt und das Handy alles zeigt.

<p align="center">
  <img src="website/assets/kueche-mini.webp" alt="Küche im Mini-Modus: nur Werte" width="31%">
  <img src="website/assets/kueche-voll.webp" alt="Küche im Vollmodus: alle Kreise" width="31%">
  <img src="website/assets/arbeitszimmer-regelt-nach.webp" alt="Mini-Modus mit einer Zeile: Heizung regelt nach" width="31%">
</p>

### Klug, wenn es zählt

- **Heizung:** Erreicht der Raum seinen Sollwert? Kurze Ausreißer bleiben grün, „steigt trotz Heizen nicht“ wird rot – mit dem Hinweis, wo du suchen solltest. Ventile, Heizphasen und Fenster auf einer Zeitachse.
- **Schimmel an der kalten Wand:** Die Karte schätzt die Feuchte an der kältesten Stelle, nicht nur in der Raumluft.
- **Lüften mit Rechnung:** Ob Außenluft hilft, entscheidet die Wassermenge, nicht die relative Feuchte. Die Karte rechnet sie dir vor.
- **Kühlschrank, Außenbereich, Pollen:** Kühlzonen mit Grenzwerten, amtliche Unwetterwarnungen, Pollenflug im Sommer.

<p align="center">
  <img src="website/assets/schlafzimmer-lueften-hilft.webp" alt="Meldungen: Fenster offen – die Feuchte sinkt, mit Rechnung" width="48%">
  <img src="website/assets/keller-meldungen.webp" alt="Meldungen: Nicht lüften – draußen ist die Luft feuchter, mit Rechnung" width="48%">
</p>
<p align="center">
  <img src="website/assets/raumklima-kueche-verlauf.webp" alt="Raumklima: Temperatur, Feuchte, Ventile und Rollo auf einer Zeitachse" width="45%">
</p>

### Ehrlich zu deinen Geräten

Ein Tipp auf ⇄ dreht die Karte um: hinten stehen alle Geräte des Raums, Probleme zuerst – getrennt, instabil, schwache Batterie, Update verfügbar, mit Modell, Firmware und IP. Die Karte findet das selbst; Cloud-Geräte (Miele, Tuya, Anker) verbindest du mit einer Zeile `link` mit ihrem Router-Eintrag. Ist ein Gerät absichtlich aus, tippst du auf **Pause**: ruhiges Grau statt Fehler, bis es wirklich wieder da ist.

<p align="center">
  <img src="website/assets/rueckseite-getrennt.webp" alt="Küche: Kühlschrank getrennt – umdrehen, Gerät aufklappen" width="42%">
</p>

## Zwei Karten. Eine Datei.

- 🏠 **Room Card** (`custom:not-another-room-card`) – ein Raum: Kopfwerte wie Temperatur und Feuchte, darum Kreise für Licht, Fenster, Geräte.
- 🔌 **Device Card** (`custom:not-another-device-card`) – ein Gerät im selben Look: Router, Access Point, WLAN, Smart Meter, PV, Batteriespeicher.

Beide stecken in derselben Datei – einmal installiert, beide da.

<p align="center">
  <img src="website/assets/smartmeter-verlauf.webp" alt="Smart Meter: Bezug und Einspeisung, Netz als Bänder, Erreichbarkeit" width="40%">
  <img src="website/assets/solarbank-verlauf.webp" alt="Solarbank: Kacheln, Bilanz in Bändern, Betriebszustand" width="37%">
</p>

## Was du nicht brauchst

| | typische Raumkarte | Not Another Room Card |
|---|---|---|
| Aussehen anpassen | card-mod und eigenes CSS | Farben aus deinem Theme, Form und Größe als Option |
| Logik | Templates und Jinja | eingebaut: Heizung, Schimmel, Lüften, Geräte |
| Batterien, Ausfälle, Updates | jede Entität einzeln eintragen | findet die Karte selbst |
| Werte | zeigt sie | sagt, was sie bedeuten |
| Wandpanel | viele Karten, viele Abhängigkeiten | eine Datei unter 100 kB, zeichnet nur bei Änderungen neu |

Kein card-mod, keine Templates, keine Begleit-Integration, kein eigenes JavaScript. Getestet gegen rund 21.000 Raumzustände; eine fehlerhafte Konfiguration zeigt die Karte selbst an.

## Start in 60 Sekunden

1. **Installieren** über den Marketplace (ab Home Assistant 2026.11): *Einstellungen → Marketplace → Über Link hinzufügen* → `https://github.com/SeeBastion524/not-another-room-card` → im Reiter *Durchstöbern* „Not Another Room Card“ öffnen → *Installieren* → Browser neu laden.
   *Oder manuell:* `not-another-room-card.js` aus dem neuesten [Release](https://github.com/SeeBastion524/not-another-room-card/releases) nach `/config/www/` kopieren und unter *Einstellungen → Dashboards → ⋮ → Ressourcen* `/local/not-another-room-card.js?v=1` als *JavaScript-Modul* eintragen.
2. **Karte anlegen** – im visuellen Editor (Bereich wählen, Thermostat und Feuchte als Kopfwerte, Fenster und Licht als Kreise) oder per YAML:

```yaml
type: custom:not-another-room-card
area: wohnzimmer
header:
  - channels:
      - climate: climate.wohnzimmer
  - entity: sensor.wohnzimmer_feuchte
    absolute_humidity: true
elements:
  - binary_sensor.wohnzimmer_fenster
  - light.wohnzimmer_decke
```

3. **Das kommt von selbst dazu:** Außentemperatur aus deiner Wetter-Entität, Schimmelrisiko und Lüftungshinweise, Batterien, Ausfälle und Updates der Geräte im Raum.

**Aussehen:** Die Bilder zeigen das Theme Frosted Glass (dunkel) mit `shape: halo`. Die Karte übernimmt die Farben deines Themes – helle und dunkle Standard-Themes funktionieren, `shape: card` gibt die klassische Kachel.

Lieber mit KI bauen? Die Seite [Mit KI bauen](https://seebastion524.github.io/not-another-room-card/mit-ki/) hat eine kompakte Referenz zum Kopieren – und die Karte zeigt dir sofort, wenn eine Option nicht passt.

## Dokumentation

**[seebastion524.github.io/not-another-room-card](https://seebastion524.github.io/not-another-room-card/)** – Installation, erste Karte, Rezepte nach Aufgabe (Heizung, Schimmel & Lüften, Kühlschrank, Netzwerk, Energie), alle Meldungen von A–Z und die Optionen-Referenz. Auch auf [Englisch](https://seebastion524.github.io/not-another-room-card/en/).

## Stand

Täglich im Einsatz auf zwei Wandpanels. Version 0.x heißt: Optionen können sich noch ändern, und nicht jede Integration ist getestet – Rückmeldungen sind sehr willkommen.

## Mitmachen

Fehler und Wünsche gern als [Issue](https://github.com/SeeBastion524/not-another-room-card/issues). Auf der Rückseite jeder Karte kopiert **„Für Fehlerbericht kopieren“** alles Nötige – anonymisiert. Wer selbst bauen will: [CONTRIBUTING.md](CONTRIBUTING.md).

## ☕ Unterstützen

Die Karte ist kostenlos und bleibt es. Wenn sie dir den Alltag erleichtert, freue ich mich über einen Kaffee.

[![Unterstütze mich auf Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/seebastion524)

## Lizenz

MIT
