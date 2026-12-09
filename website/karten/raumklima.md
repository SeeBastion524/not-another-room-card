# Raumklima

Sobald eine Karte eine Raumtemperatur mit Sollwert kennt (Klima-Kanal im Kopf), bewertet sie, ob die Heizung ihr Ziel erreicht, und öffnet beim Tippen das **Raumklima-Fenster**.

## Temperatur-Ampel

Symbol und Zahl der Raumtemperatur zeigen eine Ampel (Grund im Tooltip und im Raumklima-Fenster): bis 0,5 K Abweichung grün, bis 1 K gelb, darüber rot – bewertet über den letzten Zeitraum (`heating_system`): kurze Ausreißer (Tür, Sonne, Dusche) bleiben grün; regelt die Heizung nach und die Temperatur steigt, gelb; steigt sie trotz Heizen nicht, rot („Vorlauf, Ventil oder Pumpe prüfen“). Eine **reine Heizung** wird nur bewertet, wo sie etwas tun kann: wärmer als Soll bei geschlossenen Ventilen ist kein Fehler, aber ab 0,5 K einen gelben Hinweis wert (nie rot); wärmer, obwohl geheizt wird, schon (Ventil/Heizkurve). Zu kalt ohne zu heizen ist in der Heizsaison ein Fehler, in der Übergangszeit höchstens gelb, im Sommer ruhig (`season`, `heating_limit`). Anlagen, die auch kühlen können (Modus `cool`), werden in beide Richtungen bewertet. Heizung aus (`off`): keine Ampel. Ab 26 °C Raumtemperatur gelb mit Tipps (verschatten, wenn ein Vorhang/Rollladen auf der Karte ist; lüften jetzt oder abends/nachts; kühlen, wenn möglich).

Zusätzlich:

- **Erreicht Soll nicht** (`stuck_after`): Hält der Raum beim Nachregeln innerhalb dieser Zeit den damals gültigen Sollwert (Nachtabsenkung inklusive) nie eine Stunde am Stück, wird die Ampel rot (Heizsaison, Kühlen) bzw. gelb (Übergangszeit). Standard `24` (Stunden), `"36h"`, `false` = aus. Aus dem HA-Verlauf, nur für Räume, die gerade nachregeln, höchstens einmal pro Stunde
- **Fenster offen** (`windows`): Heizt die Anlage gegen ein offenes Fenster an, zeigt die Ampel „Fenster offen – Heizung läuft!“ (gelb) statt „zu kalt“. Ruht die Heizung bei offenem Fenster (oft mit abgesenktem Sollwert), ist die Abweichung gewollt: Die Ampel bleibt ruhig und das Raumklima-Fenster zeigt „Fenster offen seit 4 min – Sollwert abgesenkt, Heizung ruht“. Nach dem Schließen hat der Raum 30 Minuten Zeit, sich wieder aufzuwärmen, ohne gelb zu werden. Fensterkontakte (Geräteklasse `window`) auf der Karte zählen automatisch

## Raumklima-Fenster

<figure markdown="span">
  ![Raumklima: Steuerung](../assets/raumklima-steuerung.webp){ width="320" } ![Raumklima: Verlauf](../assets/raumklima-verlauf.webp){ width="300" }
  <figcaption>Steuerung: Sollwert ±, Komfortbereich, Modus, Bewertung der Regelung und Feuchte – darunter der Vorhang als Raumklima-Element. Verlauf: Heizphasen hinterlegt, Ventile als Bänder, Feuchte relativ und absolut.</figcaption>
</figure>

Elemente mit `room_climate: true` (z. B. Vorhang oder Fenster) gehören mit dazu: Steuerung, Verlauf als Zeitleiste und Geräte; langes Drücken auf so ein Element öffnet ebenfalls das Raumklima. Hat die Karte mehrere Kopfwerte, öffnet jeder davon **ein gemeinsames Fenster „Raumklima“**: Temperatur (Ist/Soll), Luftfeuchte (optional mit absoluter Feuchte als gestrichelte Linie, rechte Achse in g/m³) und Ventile mit gemeinsamer Zeitachse und einer Leselinie.

```yaml
header:
  - channels:
      - climate: climate.bad
        actuators: sensor.bad_ventil
  - entity: climate.bad
    attribute: current_humidity
    absolute_humidity: true
```

**Sollwert:** Plus/Minus ändern um einen Schritt des Thermostats (meist 0,5 K); gesendet wird 1 s nach dem letzten Tipp – dreimal Plus ist ein Befehl. Dazwischen ein Balken nur zur Anzeige (reagiert nicht auf Wischen, Scrollen verstellt nichts): grün der Komfortbereich (`comfort_temp`), weich nach gelb auslaufend, ein Strich für den Sollwert, ein Punkt für die Ist-Temperatur; Skala 15–28 °C, bei Bedarf weiter.

## Feuchte, Taupunkt, Schimmel

Luftfeuchte gegen den empfohlenen Bereich 40–60 % (Umweltbundesamt), Taupunkt und Schimmelrisiko. Mit Außentemperatur schätzt die Karte die Feuchte an der kältesten Wandstelle (Temperaturfaktor nach `building`, DIN 4108-2; ab 80 % Oberflächenfeuchte kann Schimmel wachsen) und gibt einen Lüftungshinweis, wenn die Außenluft deutlich trockener ist. Ohne Außenwert: über 60 % erhöht, ab 70 % hoch.

**Räume ohne Heizung** (Keller, Garage – Temperatur und Feuchte als einfache Kopfwerte, ohne Klima-Kanal): Die Karte bleibt ruhig, denn eine dauerhafte Warnung hilft dort niemandem. Im Raumklima-Fenster steht die Einschätzung trotzdem, mit dem Vermerk „unbeheizter Raum“, höchstens gelb, und ab „erhöht“ mit Tipps: Luftentfeuchter, lüften nur bei kühlerer und trockenerer Außenluft, zeitweise heizen (z. B. mobiler Heizlüfter).

## Luftqualität (CO₂)

Ein CO₂-Sensor im Kopf (Geräteklasse `carbon_dioxide` oder ppm-Sensor mit „co2“ im Namen), nach Umweltbundesamt: unter 1000 ppm grün; 1000–2000 ppm Empfehlung „Luft verbraucht – kurz lüften“ (Symbol bleibt ruhig); über 2000 ppm länger als 15 min gelb „Luft schlecht – jetzt lüften“ – nie rot. Lüftungsdauer nach Außentemperatur (unter 5 °C 3–5 min, bis 15 °C 10–15 min, sonst 20–30 min). Ist zugleich die Feuchte hoch, wird daraus ein Hinweis („CO₂ und Feuchte hoch – lüften“). Detailfenster: Achse 0–2000 ppm, gelber Bereich ab 1000, rote Linie bei 2000, Erklärzeile.

## Einstellungen

| Option | Bedeutung |
|---|---|
| `outdoor` | Wetter-Entität für Außenwerte (Schimmelrisiko, Lüftungshinweis). Ohne Angabe sucht die Karte selbst (`weather.forecast_home`, sonst die erste Wetter-Entität mit Temperatur und Feuchte); `false` schaltet es ab |
| `building` | Wandqualität für die Schimmel-Schätzung an der kältesten Wandstelle: `old` (unsaniert, DIN-Minimum, Temperaturfaktor 0,7) · `standard` (Standard, Wände ab ca. 1995, 0,8) · `insulated` (Außendämmung ab ca. 10 cm, EnEV/GEG, 0,87). Oder direkt `surface_factor: 0.85` (0,5–0,95) |
| `season` | Heizsaison für die Temperatur-Ampel: `auto` (Standard) · `heating` · `summer`. Bei `auto` aus dem gleitenden Mittel der Außentemperatur der letzten 7 Tage (Gewicht 0,8 je Tag, EN 16798-1) gegen die Heizgrenze: darunter − 1 K Heizsaison, darüber + 1 K Sommer, dazwischen Übergangszeit |
| `heating_limit` | Heizgrenze (Tagesmittel außen, °C). Standard nach `building`: `old` 16 · `standard` 15 (VDI 3807/2067) · `insulated` 12 |
| `heating_system` | `radiator` (Standard, Heizkörper) · `floor` (Fußbodenheizung). Die Ampel bewertet die Regelung über einen Zeitraum: Heizkörper 1 h (muss beim Nachregeln um mind. 0,2 K/h steigen), Fußbodenheizung 3 h (0,1 K/h) |
| `regulation_window` | Zeitraum zum Testen überschreiben, z. B. `90min` oder `2h` |
| `stuck_after` | „Erreicht Soll nicht“: hält der Raum beim Nachregeln innerhalb dieser Zeit den damals gültigen Sollwert (Nachtabsenkung inklusive) nie eine Stunde am Stück, wird die Ampel rot (Heizsaison, Kühlen) bzw. gelb (Übergangszeit). Standard `24` (Stunden), `"36h"`, `false` = aus. Aus dem HA-Verlauf, nur für Räume, die gerade nachregeln, höchstens einmal pro Stunde |
| `windows` | Fenster-/Türkontakte des Raums; ist einer offen, zeigt die Ampel beim Nachregeln „Fenster offen – Heizung läuft!“ (gelb) statt „zu kalt“. Fensterkontakte (Geräteklasse `window`) auf der Karte zählen automatisch |
| `comfort_temp` | Komfortbereich der Raumtemperatur für den Sollwert-Balken im Raumklima-Fenster, Standard `[20, 24]` (EN 16798-1, Wohnräume in der Heizperiode); z. B. `[17, 20]` fürs Schlafzimmer |
