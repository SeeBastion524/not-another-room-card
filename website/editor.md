---
description: "Was der grafische Editor der Karten kann, was nur per YAML geht, und welche Aktionen beim Tippen und Halten möglich sind."
translation: "editor/"
---

# Editor & Aktionen

## Editor

Der Editor ist der Einstieg zur ersten guten Karte; alles Weitere geht per YAML (Code-Editor) – auch gut mit einer KI.

- **Oben:** Name, Bereich, Symbol, Bild (Device Card: Gerät, Name, Symbol, Bild und **Verbindung** – Router-Eintrag eines Cloud-Geräts oder der Schalter, der es ein- und ausschaltet). Darunter eingeklappt **Darstellung** (zuerst Form, Größe, Ansicht), **Raumklima** und **Geräte**.
- **Kopfwerte und Elemente** als Listen: Entität hinzufügen, mit den Pfeilen sortieren, entfernen, per Stift bearbeiten. Ein **Thermostat** (`climate.*`) wird als Kopfwert automatisch zum Klima-Kanal – mit Sollwert, Regel-Ampel und Raumklima-Fenster. Je Kopfwert: Entität, Name, Symbol, **absolute Feuchte**, Anzeigen; je Element: Entität, Name, Symbol, Bild, Anzeigen, Tippen, Teil des Raumklima-Fensters. Unter „Erweitert“ der Rest, verschachtelte Optionen (Farbregel, `states`, `lanes`, `details`, `controls`) als kleine YAML-Felder.
- **Nur per YAML:** Klima-Kanäle im Detail (Ventile, Kühlschrank, `tolerance`), `comfort_temp`, `heating_limit`, `stuck_after`, `stale_hours`, `view`, `uptime`, der `link` der Room Card und weitere – siehe [Referenz](referenz.md). Der Editor behält sie beim Speichern unverändert.
- **Hinweise:** Was die Karte an der Konfiguration bemängelt (unbekannter Wert, fehlende Entität, falscher `link`), steht auch oben im Editor.
- Das Formular zeigt die Standardwerte; gespeichert wird nur, was davon abweicht – ausdrücklich gesetzte Standardwerte verschwinden dabei aus der YAML. Eine neue Karte startet mit dem ersten Bereich (Room Card) bzw. einer Geräte-Entität (Device Card).

### Incident Card und Badge

Der Editor listet alle Raum- und Gerätekarten des Dashboards, nach Seiten geordnet, jede mit einem Haken. Ohne Haken wird eine Karte nicht gefragt. Dazu Startansicht, Anzahl der Einträge und die Dashboards, aus denen die Karten kommen, beim Badge außerdem der Text neben dem Haus. Unten kopiert **Für Fehlerbericht kopieren** die Meldungen der letzten sieben Tage ohne Namen. Solange du bearbeitest, zeigt die Vorschau nur, was jetzt ist; den Verlauf rechnet die Karte danach.

## Aktionen

Kopfwerte und Elemente verstehen `tap_action` und `hold_action` mit denselben Aktionen wie die eingebauten Karten (`navigate`, `perform-action`, `url`, `more-info`, `toggle`, `none`, auch mit `confirmation`). Home Assistant führt sie selbst aus. Ohne Angabe bleibt das Verhalten der Karte: Tippen schaltet oder öffnet den Verlauf, Halten öffnet das Detailfenster.

```yaml
elements:
  - entity: sensor.solarbank_ladestand
    tap_action:
      action: navigate
      navigation_path: /dashboard-energie/0
    hold_action:
      action: perform-action
      perform_action: script.solarbank_manuell
      confirmation:
        text: Solarbank auf manuell stellen?
```
