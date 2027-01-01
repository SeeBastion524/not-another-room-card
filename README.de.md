# Not Another Room Card

[English](README.md) · **Deutsch**

![Not Another Room Card: drei Karten für Haus, Raum und Gerät – weniger sehen, mehr wissen](website/assets/banner-de.webp)

[![Release](https://img.shields.io/github/v/release/SeeBastion524/not-another-room-card)](https://github.com/SeeBastion524/not-another-room-card/releases)
[![Home Assistant](https://img.shields.io/badge/Home%20Assistant-Dashboard-41BDF5?logo=homeassistant&logoColor=white)](https://www.home-assistant.io/)
[![Doku](https://img.shields.io/badge/Doku-deutsch-blue?logo=materialformkdocs&logoColor=white)](https://seebastion524.github.io/not-another-room-card/)
[![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-yellow.svg)](LICENSE)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-Kaffee%20spendieren-FF5E5B?logo=ko-fi&logoColor=white)](https://ko-fi.com/seebastion524)

**Weniger sehen. Mehr wissen.** Drei Karten für Home Assistant: fürs Haus, für den Raum, fürs Gerät. Sie bleiben ruhig, solange alles gut ist – und sagen in einem Satz, was los ist.

## Kennst du das?

- Läuft deine Heizung richtig – oder kämpft sie gegen ein offenes Fenster?
- Wächst hinter dem Schrank Schimmel, obwohl dein Hygrometer brave 55 % zeigt?
- Solltest du jetzt lüften – oder holst du dir damit nur feuchte Luft ins Haus?
- Welches Gerät ist gestern dreimal kurz aus dem WLAN geflogen?
- Und was war heute Nacht sonst noch los?

**Not Another Room Card beantwortet das – und schweigt, solange es nichts zu sagen gibt.**

## Drei Karten, die zusammenspielen

**Jede Karte hat ihren eigenen Blick.** Fällt dein NAS aus, sagt dir die Incident Card, dass etwas los ist. Die Room Card zeigt, wo. Und die Device Card weiß, seit wann und was das Gerät sonst noch meldet. So gehst du vom Überblick ins Detail, immer nur so tief, wie du gerade willst.

<p align="center">
  <img src="website/assets/karten-de.webp" alt="Ein ausgefallenes NAS auf drei Karten: Incident Card (Haus), Room Card (Büro), Device Card (NAS)" width="90%">
</p>

Alle drei stecken in einer Datei: einmal installiert, alle da. Fang mit einem Raum an, der Rest wächst mit.

### Haus: die Incident Card

Sie liest mit, was deine anderen Karten sagen, und sortiert es: das Schwerste zuerst, Dauerzustände in einer Zeile am Ende. *Tag* und *Woche* zeigen auch, was sich längst erledigt hat. Als Badge in der Kopfleiste braucht sie fast keinen Platz: Ein grünes Haus heißt „alles ruhig“, eine Zahl heißt „schau mal“, und ein Tipp öffnet die ganze Karte.

<p align="center">
  <img src="website/assets/incident-de.webp" alt="Incident Card: als Badge in der Kopfleiste, mit den Meldungen von jetzt und mit denen des Tages" width="90%">
</p>

Eine eigene Liste brauchst du dafür nicht. Die Incident Card fragt die Karten, die schon auf deinem Dashboard liegen.

### Raum: die Room Card

Kopfwerte wie Temperatur und Feuchte, darum Kreise für Licht, Fenster und Geräte. Im Mini-Modus bleibt davon nur, was auffällt.

<p align="center">
  <img src="website/assets/room-de.webp" alt="Room Card: ruhig im Alltag, mit einem Hinweis zum offenen Fenster und mit allen Kreisen" width="90%">
</p>

### Gerät: die Device Card

Ein Gerät im selben Look: Router, Access Point, WLAN, NAS, Smart Meter, PV, Batteriespeicher.

<p align="center">
  <img src="website/assets/device-de.webp" alt="Device Card: ruhig im Alltag, mit einem Hinweis zur instabilen Verbindung und umgedreht mit den Gerätedaten" width="90%">
</p>

## Was deine Karte dir sagt

<p align="center">
  <img src="website/assets/meldungen-de.webp" alt="Bad: Lüften hilft. Keller: Nicht lüften. Küche im Rauchalarm: der ganze Raum rot" width="90%">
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

### Klug, wenn es zählt

- **Heizung:** Erreicht der Raum seinen Sollwert? Kurze Ausreißer bleiben grün, „steigt trotz Heizen nicht“ wird rot – mit dem Hinweis, wo du suchen solltest. Ventile, Heizphasen und Fenster auf einer Zeitachse.
- **Schimmel an der kalten Wand:** Die Karte schätzt die Feuchte an der kältesten Stelle, nicht nur in der Raumluft.
- **Lüften mit Rechnung:** Ob Außenluft hilft, entscheidet die Wassermenge, nicht die relative Feuchte. Die Karte rechnet sie dir vor.
- **Kühlschrank, Außenbereich, Pollen:** Kühlzonen mit Grenzwerten, amtliche Unwetterwarnungen, Pollenflug im Sommer.

### Ehrlich zu deinen Geräten

Ein Tipp auf ⇄ dreht die Karte um: hinten stehen alle Geräte des Raums, Probleme zuerst – getrennt, instabil, schwache Batterie, Update verfügbar, mit Modell, Firmware und IP. Die Karte findet das selbst; Cloud-Geräte (Miele, Tuya, Anker) verbindest du mit einer Zeile `link` mit ihrem Router-Eintrag. Ist ein Gerät absichtlich aus, tippst du auf **Pause**: ruhiges Grau statt Fehler, bis es wirklich wieder da ist.

## Was du nicht brauchst

| | typische Raumkarte | Not Another Room Card |
|---|---|---|
| Aussehen anpassen | card-mod und eigenes CSS | Farben aus deinem Theme, Form und Größe als Option |
| Logik | Templates und Jinja | eingebaut: Heizung, Schimmel, Lüften, Geräte |
| Batterien, Ausfälle, Updates | jede Entität einzeln eintragen | findet die Karte selbst |
| Werte | zeigt sie | sagt, was sie bedeuten |
| Wandpanel | viele Karten, viele Abhängigkeiten | eine Datei unter 150 kB, zeichnet nur bei Änderungen neu |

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
4. **Das ganze Haus auf einen Blick:** Sobald ein paar Karten stehen, genügt eine Zeile – als Karte oder als Badge in der Kopfleiste.

```yaml
type: custom:not-another-incident-card
# als Badge:
# type: custom:not-another-incident-badge
```

**Aussehen:** Die Bilder zeigen die echten Karten mit einem erfundenen Haus in dunklen Farben. Bei dir übernehmen sie die Farben deines Themes, hell wie dunkel. `shape: halo` lässt Raum- und Gerätekarten ohne Kachel in den Hintergrund auslaufen.

Lieber mit KI bauen? Die Seite [Mit KI bauen](https://seebastion524.github.io/not-another-room-card/mit-ki/) hat eine kompakte Referenz zum Kopieren – und die Karte zeigt dir sofort, wenn eine Option nicht passt.

## Dokumentation

**[seebastion524.github.io/not-another-room-card](https://seebastion524.github.io/not-another-room-card/)** – Installation, erste Karte, Rezepte nach Aufgabe (Heizung, Schimmel & Lüften, Kühlschrank, Netzwerk, Energie), alle Meldungen von A–Z und die Optionen-Referenz. Auch auf [Englisch](https://seebastion524.github.io/not-another-room-card/en/).

## Stand

Täglich im Einsatz auf zwei Wandpanels. Version 0.x heißt: Optionen können sich noch ändern, und nicht jede Integration ist getestet – Rückmeldungen sind sehr willkommen.

## Mitmachen

Fehler und Wünsche gern als [Issue](https://github.com/SeeBastion524/not-another-room-card/issues). Auf der Rückseite der Raum- und Gerätekarten (bei der Incident Card im Editor) kopiert **„Für Fehlerbericht kopieren“** alles Nötige – anonymisiert. Wer selbst bauen will: [CONTRIBUTING.md](CONTRIBUTING.md).

## ☕ Unterstützen

Die Karte ist kostenlos und bleibt es. Wenn sie dir den Alltag erleichtert, freue ich mich über einen Kaffee.

[![Unterstütze mich auf Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/seebastion524)

## Lizenz

MIT
