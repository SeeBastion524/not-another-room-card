---
description: "Karte bleibt leer, zeigt eine alte Version oder meldet ein Gerät zu Unrecht? Häufige Fragen und Lösungen, auch für Wandtablets mit Fully Kiosk."
translation: "troubleshooting/"
---

# Fehlerbehebung

## Häufige Fragen

**Die Karte ist leer oder zeigt ein rotes Ausrufezeichen – am PC geht's.**
Das Gerät nutzt noch die alte Datei aus dem Zwischenspeicher. Browser neu laden; in **Fully Kiosk** *Clear Cache* (und ggf. *Clear Webstorage*) ausführen – auch per Remote Admin. Bei manueller Installation nach jedem Update die `?v=`-Zahl der Ressource erhöhen. In der Browser-Konsole (F12) zeigt `NOT ANOTHER ROOM CARD vX.Y.Z`, welche Version geladen ist.

**Ich habe eine Testdatei in den Marketplace-Ordner kopiert, aber nichts ändert sich.**
Neben `not-another-room-card.js` liegt eine gepackte Kopie `not-another-room-card.js.gz`, und Home Assistant liefert bevorzugt diese aus. Die `.gz`-Datei löschen und neu laden. Das nächste Update über den Marketplace ersetzt beide wieder.

**Unten auf der Karte oder oben im Editor steht „Konfiguration prüfen“.**
Die Karte hat etwas an der Konfiguration gefunden – der Text nennt die Stelle (z. B. `elements[2].link`). Der gültige Teil wird trotzdem angezeigt.

**„Option … gibt es nicht mehr“.**
Die Option wurde entfernt, siehe [Referenz](referenz.md#entfernte-optionen). Die Zeile aus der YAML löschen.

**Eine Farbregel greift nicht.**
Regeln vergleichen den **Rohwert** der Entität (*Entwicklerwerkzeuge → Zustände*), nicht den übersetzten Text – also `on` statt „Verbunden“, `open` statt „Offen“.

**Ein Gerät ist rot „getrennt“, obwohl es läuft.**
„Getrennt“ kommt vom Router-Eintrag des Geräts (`device_tracker`, z. B. UniFi): Er meldet das Gerät als abwesend. Prüfen, ob der `link` auf den richtigen Eintrag zeigt (IP auf der Rückseite mit der App des Geräts vergleichen) und ob der Router es gerade sieht. Manche Geräte schalten ihr WLAN zum Stromsparen ab – dann ist „instabil“ oder eine Pause die ehrlichere Lösung.

**Auf der Rückseite fehlt die IP eines Geräts.**
Die IP kommt aus einem Router-Eintrag. Cloud-Geräte (Miele, Tuya, Anker …) haben keinen eigenen – mit `link: device_tracker.…` am Kreis (bzw. an der Gerätekarte) wird er verbunden. Erscheint das Gerät nicht in der UniFi-Integration, dort zur Verfolgung freigeben.

**Ein Gerät steht doppelt auf der Rückseite.**
Der Router-Eintrag ist in HA ein eigenes Gerät. Mit `link` am Kreis gehört er zum richtigen Gerät und verschwindet als eigener Eintrag.

**Ein Gerät ist absichtlich aus – die Karte meldet es trotzdem.**
Auf der Rückseite **Pause** tippen: ruhiges Grau statt Fehler. Die Pause hält auch über Neustarts, bis das Gerät wirklich wieder erreichbar ist – dann hebt die Karte sie selbst auf.

**Ein Kreis ist grau und zeigt keinen Text.**
Home Assistant kennt den Zustand gerade nicht (`unknown`), etwa bei einem Vorhang nach einem Stopp. Das Gerät ist erreichbar – kein Fehler.

**Die Incident Card sagt „Keine Karten gefunden“.**
Auf dem Dashboard liegt keine Raum- oder Gerätekarte, oder es erzeugt seine Karten automatisch. Mit `dashboard` ein anderes nennen, siehe [Incident Card](incident-card.md#optionen).

**In der Incident Card fehlt etwas, das auf einer Karte gelb war.**
*Tag* und *Woche* lassen kurzes Gelb und kurze Ausfälle unter fünf Minuten weg, ebenso Tipps und Updates. Was seit dem Vortag ansteht, steht unter „Dauerhaft“.

**Temperaturen in °F.**
Die Karte rechnet in der Einheit von Home Assistant. `comfort_temp` und `heating_limit` stehen in derselben Einheit.

**Uhrzeiten mit 12 oder 24 Stunden.**
Die Karten folgen dem Zeitformat in deinem Home-Assistant-Profil.

## Fehler melden

Auf der Rückseite der Karte **Für Fehlerbericht kopieren** tippen und den Text in ein [Issue](https://github.com/SeeBastion524/not-another-room-card/issues) einfügen. Er enthält Konfiguration, Zustände und die Gründe der Karte – **anonymisiert**: keine Namen, IP- oder MAC-Adressen; nur Namen, die du selbst in der Konfiguration geschrieben hast, bleiben. Vor dem Einfügen kurz prüfen. Bei der Incident Card steht der Knopf unten im Editor.

<figure markdown="span">
  ![Umdrehen und „Für Fehlerbericht kopieren“ tippen](assets/film-export-de.webp){ width="340" }
  <figcaption>Umdrehen, tippen, einfügen.</figcaption>
</figure>
