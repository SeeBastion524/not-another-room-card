---
description: "Das ganze Haus in einem Satz: was gerade Aufmerksamkeit braucht und was heute, gestern und in der Woche los war – als Karte oder Badge."
translation: "incident-card/"
---

# Incident Card

Das ganze Haus in einem Satz: „Alles ruhig“ oder „2 Dinge brauchen dich“. Dazu, was heute, gestern und in der Woche war – auch wenn es sich längst erledigt hat.

<figure markdown="span">
  ![Incident Card: als Badge, mit den Meldungen von jetzt und mit denen des Tages](assets/incident-de.webp)
</figure>

```yaml
type: custom:not-another-incident-card
```

Mehr braucht es nicht. Die Karte sucht sich alle Raum- und Gerätekarten des Dashboards, auf dem sie liegt, auch in Stapeln, Abschnitten und auf anderen Seiten, und fragt sie, was sie melden. Eine zweite Liste musst du nicht pflegen: Änderst du eine Raumkarte, weiß die Incident Card davon.

## Jetzt, Tag und Woche

| Ansicht | zeigt |
|---|---|
| **Jetzt** | was gerade gelb oder rot ist, das Schwerste zuerst |
| **Tag** | jede Meldung mit Beginn, Dauer und eigener Zeitleiste von 0 bis 24 Uhr. Die Pfeile blättern durch die letzten sieben Tage |
| **Woche** | je Tag eine Zeile mit allen Meldungen, darunter **Am häufigsten**: was mindestens dreimal vorkam. Ein Tipp auf einen Tag öffnet seine Liste |

<figure markdown="span">
  ![Incident Card: Tag mit Zeitleisten, Woche mit einer Zeile je Tag](assets/tag-woche-de.webp)
</figure>

Ein Tipp auf eine Meldung öffnet das Detailfenster des Geräts oder des Raums, dasselbe wie auf seiner Karte. Solange du in *Tag* oder *Woche* bist, zeigt ein Punkt am Reiter *Jetzt*, dass gerade etwas ansteht. Nach zwei Minuten ohne Berührung kehrt die Karte zur Startansicht zurück.

## Was in der Liste steht

- **Nur Gelb und Rot.** Tipps und Updates bleiben auf den Karten.
- **Das Schwerste zuerst:** Rauch, CO, Gas und Wasser, dann Rot, dann Gelb.
- **Kleinkram zählt nicht.** In *Tag* und *Woche* steht Gelbes erst ab fünf Minuten Dauer, ebenso ein Geräteausfall. Anderes Rot steht immer da, und *Jetzt* zeigt alles sofort. Was sich am Tag wiederholt, ist ein Eintrag mit „3×“.
- **Eine Ursache, ein Eintrag.** Ist ein Gateway weg oder verschwinden mindestens drei Geräte gleichzeitig, steht das einmal da, mit der Zahl der betroffenen Geräte. Ein Neustart von Home Assistant ist keine Meldung.
- **Dauerhaft** nennt am Ende in einer Zeile, was schon seit dem Vortag so ist, etwa Schimmelrisiko im Keller. Es zählt nicht mit. Steht sonst nichts an, sagt die Karte „Nichts Neues“ statt „Alles ruhig“.
- **Pausierte Geräte** fehlen, solange sie pausiert sind.

Auf der Karte stehen höchstens fünf Einträge (`max`), der Rest hinter „+n weitere Meldungen“.

## Als Badge in der Kopfleiste

Dasselbe als kleines Haus oben auf der Seite. Ein Tipp öffnet die ganze Karte in einem Fenster. Im Dashboard unter *Badge hinzufügen* auswählen oder per YAML in die Ansicht schreiben:

```yaml
badges:
  - type: custom:not-another-incident-badge
    text: true      # optional: zwei Zeilen Text wie bei den Badges von Home Assistant
```

| Haus | heißt |
|---|---|
| grün | alles ruhig |
| grau | nur Dauerhaftes, nichts Neues |
| gelb oder rot, mit Zahl | so viele Dinge brauchen dich, in der Farbe des schwersten |

Ein Badge gehört in Home Assistant zu einer Seite. Für mehrere Seiten trägst du es je Seite ein. Gerechnet wird trotzdem nur einmal.

## Optionen

Alle sind freiwillig und gelten für Karte und Badge.

| Option | Bedeutung |
|---|---|
| `name` | steht klein unter der Überschrift. Ohne Angabe bleibt er weg |
| `view` | Startansicht: `now` (Standard) · `day` · `week` |
| `max` | höchstens so viele Einträge auf der Karte, Standard `5` |
| `exclude` | Karten, die nicht gefragt werden, nach ihrem Namen oder Bereich: `[Garage, Keller]` |
| `include` | nur diese Karten fragen. Neue Karten kommen dann nicht von selbst dazu |
| `dashboard` | Karten von einem anderen Dashboard oder von mehreren, so wie es in der Adresszeile steht: `wandpanel` oder `[wandpanel, dashboard-energie]` |
| `text` | nur Badge: `true` zeigt den Satz neben dem Haus |

Im [visuellen Editor](editor.md) stehen alle Karten mit einem Haken, nach Seiten geordnet. Abwählen trägt die Karte unter `exclude` ein.

## Gut zu wissen

- **Beim ersten Mal dauert es.** Die Karte liest den Verlauf der letzten sieben Tage und rechnet nach, was deine Karten damals gesagt hätten. Auf einem langsamen Wandpanel sind das rund 45 Sekunden, im Hintergrund. Danach merkt sich der Browser die fertigen Tage und holt nur das neue Stück.
- **Gerechnet wird mit deinen heutigen Karten.** Änderst du eine Karte oder installierst ein Update, beginnt die Rechnung neu, und vergangene Tage können etwas anders aussehen.
- **Der Verlauf kommt von Home Assistant.** Standard sind dort zehn Tage. Hebt dein Home Assistant weniger auf, sagt die Karte, ab wann es Daten gibt. Entitäten, die nicht aufgezeichnet werden, nennt sie ebenfalls.
- **Warnungen aus der Wettervorhersage** (Böen, Starkregen, Glätte, UV) stehen nur bei *Jetzt*, denn Home Assistant speichert alte Vorhersagen nicht. Amtliche Warnungen stehen auch im Rückblick.
- **Automatisch erzeugte Dashboards** (Strategien) enthalten keine Karten, die sich auslesen lassen. Dann mit `dashboard` ein anderes nennen.
