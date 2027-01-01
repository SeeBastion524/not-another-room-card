---
description: "Wie die Karten denken: Stille heißt alles gut, jede Farbe erklärt sich in einem Satz, und jedes Gerät hat einen Puls."
translation: "basics/"
---

# So denkt die Karte

## Vier Regeln

1. **Stille ist das Signal.** Ist alles in Ordnung, zeigt die Karte fast nichts: Werte, keine Farbe. Eine ruhige Karte heißt wirklich „alles gut“.
2. **Jede Farbe erklärt sich.** Jede gelbe oder rote Markierung hat einen Satz in Alltagssprache – in der Hinweiszeile kurz, im Detailfenster vollständig. Alle Sätze stehen unter [Meldungen von A–Z](meldungen.md).
3. **Eine Zeitachse für alles.** Ist und Soll, Ventile, Fenster, Ausfälle und Pausen stehen im Detailfenster immer auf derselben Achse.
4. **Jedes Gerät hat einen Puls.** Ob ein Gerät zuverlässig ist, zeigt die Karte schon vorne – als kleines Abzeichen und am Dreh-Symbol ⇄ –, nicht erst im Detailfenster.

Und dazu: **Die Karte zeigt nur, was du konfigurierst.** Alles Weitere – Gerätegesundheit, Erreichbarkeit, Raumklima-Bewertung – leitet sie daraus ab, ohne zusätzliche Optionen.

## Farben

| Farbe | heißt | Beispiel |
|---|---|---|
| keine | alles in Ordnung | Raum am Sollwert, Fenster zu |
| gelb | schau mal | Fenster seit 20 min offen, Schimmelrisiko erhöht, Batterie schwach |
| rot | jetzt | Rauch, Wasser, Gerät getrennt, Heizung erreicht den Sollwert nicht |
| grau | pausiert oder absichtlich aus | Gartenpumpe im Winter, WLAN abgeschaltet |
| blau (Abzeichen und Text) | Hinweis ohne Handlungsdruck | Update verfügbar |

Die Farbtöne kommen aus deinem Theme (`--arc-*` → Variablen von Home Assistant → Standard), siehe [Darstellung](karten/darstellung.md).

## Mini-Modus und Vollmodus

Ein Tipp auf das Raum-Symbol schaltet **alle Karten der Seite** um:

- **Mini-Modus:** Werte, Hinweiszeile und nur die Kreise, die etwas zu sagen haben. „+n“ am Symbol zeigt, wie viele Kreise gerade ruhen.
- **Vollmodus:** alle Kreise mit ihrem Zustand.

Gemerkt wird das pro Gerät und Dashboard-Seite – das Wandpanel bleibt im Mini-Modus, das Handy zeigt alles. Startzustand ohne gemerkten Wert: `display: overview` (Mini) oder `details` (Voll, Standard).

<figure markdown="span">
  ![Room Card: im Mini-Modus ruhig, mit einem Hinweis und im Vollmodus](assets/room-de.webp)
</figure>

<figure markdown="span">
  ![Drei Gerätekarten: ein Tipp zeigt alle Kreise, umgedreht die Geräte](assets/film-energie-de.webp)
  <figcaption>Ein Tipp aufs Symbol: alle Karten der Seite zeigen ihre Kreise – und wieder ruhig. Umgedreht: die Geräte dahinter.</figcaption>
</figure>

## Bedienen

- **Tippen** auf einen Kreis: schalten, wo es geht (Licht, Vorhang), sonst der Verlauf. Eigene Aktionen mit `tap_action`.
- **Halten:** das **Detailfenster** des Kreises bzw. Kopfwerts.
- **Tipp auf ⇄** (oder das Eselsohr): die **Rückseite** mit allen Geräten.

## Das Detailfenster

Jedes Detailfenster ist gleich aufgebaut; was nichts zu sagen hat, entfällt:

1. **Warum** – ein Banner oben mit dem wichtigsten gelben oder roten Grund, „+n“ für weitere; alle im Reiter **Meldungen**.
2. **Jetzt** – Werte und Steuerung (Reiter **Steuerung**): Sollwert, Modus, Vorhang …
3. **Verlauf** – die eine Zeitachse (Reiter **Verlauf**), Zeitraum Heute, 6 h, 24 h, 3 Tage.
4. **Erreichbarkeit** – eine Leiste wie auf einer Statusseite: verfügbar in %, Ausfälle.
5. **Geräte** – die Fußzeile mit den beteiligten Geräten und ihrem Zustand.

<figure markdown="span">
  ![Raumklima: Steuerung mit Banner oben](assets/fenster-steuerung-de.webp){ width="330" } ![Raumklima: Verlauf mit Heizphasen, Ventilen und Vorhang](assets/raumklima-verlauf-de.webp){ width="330" }
  <figcaption>Links das Banner mit dem Grund, darunter die Steuerung; der Sollwert ist gesperrt, solange das Fenster offen ist. Rechts ein Verlauf auf einer Zeitachse.</figcaption>
</figure>

## Drei Karten, ein Maßstab

Was auf der Room Card gelb ist, ist es auch auf der Device Card und in der Liste der [Incident Card](incident-card.md). Alle drei fragen dieselbe Logik und sagen dieselben Sätze. Was du auf einer Karte pausierst, ist auf allen still.

## Die Rückseite

Alle Geräte des Raums, Probleme zuerst: Modell, Firmware, IP (mit Kopier-Knopf), Entity-IDs, Pause und **Für Fehlerbericht kopieren**. Mehr unter [Gesundheit & Rückseite](karten/gesundheit.md).

<figure markdown="span">
  ![Küche: Kühlschrank nicht erreichbar – umdrehen, aufklappen](assets/film-getrennt-de.webp){ width="340" }
  <figcaption>Der Kühlschrank ist weg: umdrehen, Gerät aufklappen.</figcaption>
</figure>
