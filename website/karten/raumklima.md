---
description: "Erreicht die Heizung ihr Ziel? Temperatur-Ampel, Schimmelrisiko, Taupunkt und Lüftungshinweise im Raumklima-Fenster der Room Card."
translation: "cards/room-climate/"
---

# Raumklima

Sobald eine Karte eine Raumtemperatur mit Sollwert kennt (Klima-Kanal im Kopf), bewertet sie, ob die Heizung ihr Ziel erreicht, und öffnet beim Tippen das **Raumklima-Fenster**.

## Temperatur-Ampel

Symbol und Zahl der Raumtemperatur zeigen eine Ampel (Grund im Tooltip und im Raumklima-Fenster): bis 0,5 K Abweichung grün, bis 1 K gelb, darüber rot – bewertet über den letzten Zeitraum (`heating_system`): kurze Ausreißer (Tür, Sonne, Dusche) bleiben grün; regelt die Heizung nach und die Temperatur steigt, gelb; steigt sie trotz Heizen nicht, rot („Vorlauf, Ventil oder Pumpe prüfen“). Eine **reine Heizung** wird nur bewertet, wo sie etwas tun kann: wärmer als Soll bei geschlossenen Ventilen ist kein Fehler, aber ab 0,5 K einen gelben Hinweis wert (nie rot); wärmer, obwohl geheizt wird, schon (Ventil/Heizkurve). Zu kalt ohne zu heizen ist in der Heizsaison ein Fehler, in der Übergangszeit höchstens gelb, im Sommer ruhig (`season`, `heating_limit`). Anlagen, die auch kühlen können (Modus `cool`), werden in beide Richtungen bewertet. Heizung aus (`off`): keine Ampel. Ab 26 °C Raumtemperatur gelb mit Tipps (verschatten, wenn ein Vorhang/Rollladen auf der Karte ist; lüften jetzt oder abends/nachts; kühlen, wenn möglich).

Zusätzlich:

- **Erreicht Soll nicht** (`stuck_after`): Hält der Raum beim Nachregeln innerhalb dieser Zeit den damals gültigen Sollwert (Nachtabsenkung inklusive) nie eine Stunde am Stück, wird die Ampel rot (Heizsaison, Kühlen) bzw. gelb (Übergangszeit). Standard `24` (Stunden), `"36h"`, `false` = aus. Aus dem HA-Verlauf, nur für Räume, die gerade nachregeln, höchstens einmal pro Stunde
- **Fenster offen** (`windows`): Heizt die Anlage gegen ein offenes Fenster an, zeigt die Ampel „Fenster offen – Heizung läuft!“ (gelb) statt „zu kalt“. Ruht die Heizung bei offenem Fenster (oft mit abgesenktem Sollwert), ist die Abweichung gewollt: Die Ampel bleibt ruhig und das Raumklima-Fenster zeigt „Fenster offen seit 4 min – Sollwert abgesenkt, Heizung ruht“. Nach dem Schließen hat der Raum 30 Minuten Zeit, sich wieder aufzuwärmen, ohne gelb zu werden. Fensterkontakte (Geräteklasse `window`) auf der Karte zählen automatisch · Im Raumklima-Verlauf erscheint jeder Fensterkontakt als Zeitleiste (offen/zu); Türkontakte (`door`, `garage_door`) nicht

## Raumklima-Fenster

<figure markdown="span">
  ![Raumklima: Steuerung](../assets/raumklima-steuerung-de.webp){ width="330" } ![Raumklima: Verlauf](../assets/raumklima-verlauf-de.webp){ width="330" }
  <figcaption>Steuerung: Sollwert ±, Komfortbereich, Modus, Bewertung der Regelung und Feuchte. Verlauf: Heizphasen hinterlegt, Ventile als Bänder, Feuchte relativ und absolut, Vorhang und Fenster als Zeitleisten.</figcaption>
</figure>

Elemente mit `room_climate: true` (z. B. Vorhang oder Fenster) erscheinen zusätzlich als Zeitleiste im Verlauf des Raumklimas – so siehst du, wie sie auf Temperatur und Feuchte wirken. Bedient werden sie in ihrem eigenen Fenster, das ein Tipp auf den Kreis öffnet; dort stehen auch die Meldungen ihres Geräts. Hat die Karte mehrere Kopfwerte, öffnet jeder davon **ein gemeinsames Fenster „Raumklima“**: Temperatur (Ist/Soll), Luftfeuchte (optional mit absoluter Feuchte als gestrichelte Linie, rechte Achse in g/m³) und Ventile mit gemeinsamer Zeitachse und einer Leselinie.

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

**Fenster offen – Sollwert gesperrt:** Ist ein Fenster des Raums offen (Fensterkontakt auf der Karte oder unter `windows`), sind Plus und Minus gesperrt, das ganze Jahr. Manche Systeme zeigen dann nur vorübergehend einen niedrigen Sollwert (Homematic IP: 12 °C); ein versehentlicher Tipp würde ihn zum dauerhaften machen. Ein Tipp auf das **Schloss** neben dem Hinweis entsperrt die Knöpfe, bis du das Fenster schließt oder das Detailfenster zumachst – die Änderung gilt dann dauerhaft. Kühlschrank und Gefrierschrank sind nicht betroffen, ein nicht erreichbarer Kontakt sperrt nicht. Änderungen in Home Assistant selbst, per Sprache oder durch Automationen hält die Karte nicht auf.

## Feuchte, Taupunkt, Schimmel

Luftfeuchte gegen den empfohlenen Bereich 40–60 % (Umweltbundesamt), Taupunkt und Schimmelrisiko. Auf der Karte steht darunter nur „Schimmelrisiko gering/erhöht/hoch“, den Taupunkt zeigt das Hinweisfeld im Raumklima-Fenster. Mit Außentemperatur schätzt die Karte die Feuchte an der kältesten Wandstelle (Temperaturfaktor nach `building`, DIN 4108-2; ab 80 % Oberflächenfeuchte kann Schimmel wachsen) und sagt, ob Lüften hilft – gerechnet mit der Wassermenge: Die Außenluft, auf Raumtemperatur erwärmt, hätte im Raum eine bestimmte relative Feuchte. Liegt sie mindestens 5 Prozentpunkte unter der jetzigen, heißt es „Lüften hilft – Außenluft wäre hier 48 %“, liegt sie mindestens 3 darüber, „Nicht lüften – Außenluft wäre hier 84 %“; dazwischen schweigt die Karte. Bei offenem Fenster heißt es entsprechend „die Feuchte sinkt“ bzw. „Fenster schließen“. Das Raumklima-Fenster rechnet es vor (Wassermenge draußen und drinnen in g/m³). Ohne Außenwert: über 60 % erhöht, ab 70 % hoch.

**Sommer – Lüftungsempfehlung.** Im Sommer (`season: summer` oder automatisch) steht unter den Kopfwerten statt des Schimmelrisikos, wann sich Lüften lohnt: „Jetzt lüften – bis 7 Uhr“, „Lüften ab 22 Uhr“, „Lüften morgen ab 5 Uhr“. Grundlage ist die Stundenvorhersage der Wetter-Entität (`outdoor` bzw. automatisch gefunden) für die nächsten 24 Stunden: Lohnend ist eine Stunde, wenn es draußen mindestens 5 K kühler ist als im Raum – nur die Temperatur zählt. Gibt es kein solches Zeitfenster, bleibt die Zeile leer. Das Raumklima-Fenster nennt dazu die kühlste Stunde draußen und die Raumtemperatur. Braucht eine Wetter-Entität mit Stundenvorhersage; mit einem reinen Außensensor gibt es keine Empfehlung. Offene Fenster lösen im Sommer keine Warnung aus.

**Sommer – Pollen.** Mit `pollen` stehen rechts in derselben Zeile die Pollenarten mit der höchsten Stufe – erst ab „mittel“ (gelb), bei „hoch“ rot, mit Symbol und Kurzname. Darunter schweigt die Karte. Pollen sind Fakten, keine Empfehlung: Jeder ordnet sie für seine Allergien selbst ein.

**Räume ohne Heizung** (Keller, Garage – Temperatur und Feuchte als einfache Kopfwerte, ohne Klima-Kanal): Symbol und Werte bleiben ruhig; die Hinweiszeile nennt Schimmelrisiko und ob Lüften hilft (höchstens gelb). Im Raumklima-Fenster steht die Einschätzung mit dem Vermerk „unbeheizter Raum“, und ab „erhöht“ mit Tipps: Luftentfeuchter, lüften nur bei kühlerer und trockenerer Außenluft, zeitweise heizen (z. B. mobiler Heizlüfter).

<figure markdown="span">
  ![Meldungen: Fenster offen – die Feuchte sinkt, mit Rechnung](../assets/fenster-meldungen-de.webp){ width="380" }
  <figcaption>Der Reiter „Meldungen“ rechnet vor, warum Lüften gerade hilft.</figcaption>
</figure>

## Luftqualität (CO₂)

Ein CO₂-Sensor im Kopf (Geräteklasse `carbon_dioxide` oder ppm-Sensor mit „co2“ im Namen), nach Umweltbundesamt: unter 1000 ppm grün; 1000–2000 ppm Empfehlung „Luft verbraucht – kurz lüften“ (Symbol bleibt ruhig); über 2000 ppm länger als 15 min gelb „Luft schlecht – jetzt lüften“ – nie rot. Lüftungsdauer nach Außentemperatur (unter 5 °C 3–5 min, bis 15 °C 10–15 min, sonst 20–30 min). Ist zugleich die Feuchte hoch, wird daraus ein Hinweis („CO₂ und Feuchte hoch – lüften“). Detailfenster: Achse 0–2000 ppm, gelber Bereich ab 1000, rote Linie bei 2000, Erklärzeile.

## Einstellungen

| Option | Bedeutung |
|---|---|
| `outdoor` | Wetter-Entität für Außenwerte (Schimmelrisiko, Lüftungshinweis). Ohne Angabe sucht die Karte selbst (`weather.forecast_home`, sonst die erste Wetter-Entität mit Temperatur und Feuchte); `false` schaltet es ab |
| `building` | Wandqualität für die Schimmel-Schätzung an der kältesten Wandstelle: `old` (unsaniert, DIN-Minimum, Temperaturfaktor 0,7) · `standard` (Standard, Wände ab ca. 1995, 0,8) · `insulated` (Außendämmung ab ca. 10 cm, EnEV/GEG, 0,87). Oder direkt `surface_factor: 0.85` (0,5–0,95) |
| `season` | Heizsaison für die Temperatur-Ampel: `auto` (Standard) · `heating` · `summer`. Bei `auto` aus dem gleitenden Mittel der Außentemperatur der letzten 7 Tage (Gewicht 0,8 je Tag, EN 16798-1) gegen die Heizgrenze: darunter − 1 K Heizsaison, darüber + 1 K Sommer, dazwischen Übergangszeit |
| `hints` | Was die Zeile unter den Kopfwerten zeigen darf, als Liste: `comfort` (warum ein Kopfwert gelb/rot ist) · `mould` (Schimmelrisiko) · `airing` (Lüftungsempfehlung im Sommer) · `pollen` (Pollen im Sommer) · `air` (Luftqualität: CO₂/Feuchte – lüften) · `weather` (nur Außenbereich) · `health` und `update` (nur Device Card: Gerätezustand und Updates). Standard: alle; `hints: []` = keine Zeile. Ein Hinweis erscheint nur, wenn Daten da sind |
| `pollen` | Pollen-Sensoren, einer je Art (z. B. DWD Pollenflug) – als Entity-ID oder `{ entity, name, icon }`. Im Sommer erscheinen in der Hinweiszeile die Arten mit der höchsten Stufe der nächsten 24 h (höherer Wert aus heute = Zustand und morgen = Attribut `state_tomorrow`), erst ab „mittel“: gelb ab 2, rot bei 3. Kurzname aus den Anzeigenamen (gemeinsame Wörter am Anfang und Ende fallen weg), Symbol aus HA, sonst `mdi:flower-pollen`. Kein Einfluss auf den Raumstatus |
| `pollen_levels` | Stufen für gelb und rot, Standard `[2, 3]` (DWD-Skala 0–3) |
| `heating_limit` | Heizgrenze (Tagesmittel außen, °C). Standard nach `building`: `old` 16 · `standard` 15 (VDI 3807/2067) · `insulated` 12 |
| `heating_system` | `radiator` (Standard, Heizkörper) · `floor` (Fußbodenheizung). Die Ampel bewertet die Regelung über einen Zeitraum: Heizkörper 1 h (muss beim Nachregeln um mind. 0,2 K/h steigen), Fußbodenheizung 3 h (0,1 K/h) |
| `regulation_window` | Zeitraum zum Testen überschreiben, z. B. `90min` oder `2h` |
| `stuck_after` | „Erreicht Soll nicht“: hält der Raum beim Nachregeln innerhalb dieser Zeit den damals gültigen Sollwert (Nachtabsenkung inklusive) nie eine Stunde am Stück, wird die Ampel rot (Heizsaison, Kühlen) bzw. gelb (Übergangszeit). Standard `24` (Stunden), `"36h"`, `false` = aus. Aus dem HA-Verlauf, nur für Räume, die gerade nachregeln, höchstens einmal pro Stunde |
| `windows` | Fenster-/Türkontakte des Raums; ist einer offen, zeigt die Ampel beim Nachregeln „Fenster offen – Heizung läuft!“ (gelb) statt „zu kalt“. Fensterkontakte (Geräteklasse `window`) auf der Karte zählen automatisch · Im Raumklima-Verlauf erscheint jeder Fensterkontakt als Zeitleiste (offen/zu); Türkontakte (`door`, `garage_door`) nicht |
| `comfort_temp` | Komfortbereich der Raumtemperatur für den Sollwert-Balken im Raumklima-Fenster, Standard `[20, 24]` (EN 16798-1, Wohnräume in der Heizperiode); z. B. `[17, 20]` fürs Schlafzimmer |
