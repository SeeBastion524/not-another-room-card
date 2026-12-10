# Not Another Room Card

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

<figure markdown="span">
  ![Raumkarten eines Stockwerks mit allen Kreisen](assets/uebersicht-details.webp)
  <figcaption>Ein Stockwerk mit allen Details: Temperatur mit Sollwert, Feuchte und Taupunkt – darum Kreise für Ventile, Fenster, Licht und Geräte. Gelb heißt „schau mal“.</figcaption>
</figure>

!!! warning "Noch in Entwicklung"
    Die Karten laufen täglich auf meinen eigenen Wandpanels – aber nicht jede Option ist mit jeder Integration und jedem Gerät getestet. Version 0.x heißt: Es kann noch Fehler geben, und Optionen können sich ändern. Rückmeldungen und Fehlerberichte sind sehr willkommen.

## Was es so noch nicht gab

- 🔴 **Meldungen genau dort, wo sie hingehören:** Rauch, Wasser, Gas, schwache Batterie, offline, Wackelkontakt, Firmware-Update. Die Karte findet die passenden Sensoren der Geräte selbst und zeigt das Ereignis als kleines Abzeichen am betroffenen Kreis. Ein Sicherheitsalarm färbt den ganzen Raum rot und steht oben als Hinweis.
- ⇄ **Die Karte umdrehen:** Ein Tipp auf das Dreh-Symbol ⇄ (bzw. das Eselsohr) wendet die Karte. Hinten stehen alle Geräte des Raums, Probleme zuerst, mit Modell, Firmware, Entity-IDs und einem Pause-Knopf für Geräte, die gerade absichtlich aus sind.
- ⏸ **Pause statt Dauerfehler:** Die Gartenpumpe ist im Winter abgebaut, ihr Zwischenstecker ausgesteckt? Auf der Rückseite das Gerät pausieren: Es zeigt ein ruhiges graues „Pause“ statt eines Fehlers. Ist der Stecker wieder online, überwacht die Karte es von selbst weiter. [Mehr dazu](karten/gesundheit.md#pause-erwartet-offline)
- ◯ **Halo statt Kasten:** Mit `shape: halo` verschwindet der Kartenrahmen. Ein runder Schein läuft weich ins Dashboard aus, Kreise und Werte schweben darüber. Das Dashboard wirkt wie ein Grundriss, nicht wie eine Kachelwand.
- ◐ **Ruhig oder ausführlich, mit einem Tipp:** Ein Tipp aufs Raum-Icon schaltet alle Karten der Seite um. In der Übersicht stehen nur die Werte, Kreise nur bei Problemen; in den Details alles. Gemerkt wird das pro Gerät: Das Wandpanel bleibt ruhig, das Handy zeigt alles.
- ⤢ **Passt sich dem Platz an:** `size: auto` wählt nach Kartenbreite s, m, l oder xl, von der kleinen Kachel mit dem Hauptwert bis zum vollen Ring mit allen Kreisen. `scale` vergrößert alles gemeinsam, etwa für ein Wandpanel, auf das man aus drei Metern schaut.

<figure markdown="span">
  ![Übersicht, Details und Rückseite einer Raumkarte](assets/umdrehen.webp){ width="430" }
  <figcaption>Ruhig → Details → umgedreht: Ein Tipp aufs Raum-Icon zeigt alle Kreise, ein Tipp auf ⇄ die Geräte dahinter. Das rote ⇄ verrät schon vorne, dass der Kühlschrank ständig kurz offline ist.</figcaption>
</figure>

## Auf den ersten Blick clean. Auf den zweiten ganz tief.

<figure markdown="span">
  ![Wohnzimmer: ruhige Übersicht und Details](assets/wohnzimmer.webp){ width="520" }
  <figcaption>Links die Übersicht: nur Werte, „+6“ ausgeblendete Kreise. Rechts nach einem Tipp aufs Raum-Icon: alle Kreise mit Zustand.</figcaption>
</figure>

- ⚪🟡🔴 **Ein Blick:** Ist die Karte farblos, ist alles gut. Gelb heißt „schau mal“, rot heißt „jetzt“.
- 👆 **Ein Tipp:** Licht schalten, Vorhang fahren, Sollwert ändern.
- ✋ **Gedrückt halten:** das Detailfenster mit allen Verläufen auf einer Zeitachse, Ventilen als Bändern, Uptime wie auf einer Statusseite und der Steuerung.

## Was unter der Haube steckt

- 🔥 **Heizungs-Check:** Erreicht der Raum seinen Sollwert? Kurze Ausreißer bleiben grün. „Steigt trotz Heizen nicht“ wird rot, mit dem Hinweis, wo du suchen solltest. Läuft die Heizung bei offenem Fenster, sagt die Karte es dir.
- 💧 **Schimmel und Taupunkt:** Die Karte schätzt die Feuchte an der kältesten Stelle der Wand, nicht nur in der Raumluft.
- 🌬️ **Lüften mit Ansage:** CO₂ nach den Werten des Umweltbundesamts, mit einer Lüftungsdauer, die zur Außentemperatur passt.
- 🩺 **Gerätegesundheit ohne eine Zeile Konfiguration:** Geräte offline, schwache Batterien, Wackelkontakte, Firmware-Updates, Rauch- und Wassermelder.
- ⚡ **Energie verstehen:** PV-Eingänge, Akku und Hausbedarf als Bilanz auf einer Zeitachse. So siehst du, warum der Akku leer ist.
- 📶 **Netzwerk im Griff:** Router, Access Points, das Gäste-WLAN mit QR-Code zum Scannen direkt am Panel.
- 🪶 **Leicht auf dem Wandpanel:** eine Datei, rund 73 kB, die nur neu zeichnet, wenn sich etwas ändert. Die Farben kommen aus deinem Theme.

<figure markdown="span">
  ![Raumklima: Steuerung](assets/raumklima-steuerung.webp){ width="300" } ![Raumklima: Verlauf](assets/raumklima-verlauf.webp){ width="300" }
  <figcaption>Raumklima-Fenster: Sollwert mit Komfortbereich, Regelabweichung und Schimmelrisiko – daneben Temperatur, Feuchte und Ventile auf einer Zeitachse.</figcaption>
</figure>

<figure markdown="span">
  ![Küche: Vorderseite mit rotem Dreh-Symbol](assets/kueche.webp){ width="300" } ![Rückseite: Geräte mit Problem zuerst](assets/rueckseite.webp){ width="330" }
  <figcaption>Umdrehen: Das Dreh-Symbol ⇄ leuchtet rot, weil der Kühlschrank ständig kurz offline ist. Die Rückseite nennt das Gerät, den Grund, die Entity-IDs zum Kopieren und einen Pause-Knopf.</figcaption>
</figure>

## Zwei Karten

- 🏠 **Room Card** (`custom:not-another-room-card`) – ein Raum: Kopfwerte wie Temperatur und Feuchte, darum Kreise für Licht, Fenster, Geräte.
- 🔌 **Device Card** (`custom:not-another-device-card`) – ein Gerät im selben Look: Router, Access Point, WLAN, Smart Meter, PV, Batteriespeicher.

<figure markdown="span">
  ![Device Cards für Smart Meter, Solarbank und PV](assets/balkonkraftwerk.webp){ width="360" } ![Solarbank: Bilanz und Betriebszustand](assets/solarbank-verlauf.webp){ width="320" }
  <figcaption>Device Cards für Smart Meter, Solarbank und PV – ruhig und mit allen Kreisen. Daneben die Solarbank: Kacheln, Bilanz in Bändern, Betriebszustand als Zeitleiste.</figcaption>
</figure>

## Los geht's

1. [Installation](installation.md)
2. [Erste Karte](erste-karte.md)
3. [Beispiele](beispiele.md) zum Kopieren

## ☕ Unterstützen

Die Karte ist kostenlos und bleibt es. Wenn sie dir den Alltag erleichtert, freue ich mich über einen [Kaffee auf Ko-fi](https://ko-fi.com/seebastion524) – freiwillig, und er fließt direkt in die nächste Version.

[![Unterstütze mich auf Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/seebastion524)
