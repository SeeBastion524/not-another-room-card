# Editor & Aktionen

## Editor

Im Karten-Editor von Home Assistant erscheint ein Formular: oben die Karten-Optionen (Name, Bereich, Symbol, Darstellung, Raumklima, Geräte & Diagnose), darunter **Kopfwerte** und **Elemente** als Listen – Entität hinzufügen, mit den Pfeilen sortieren, entfernen, per Stift bearbeiten (ab v0.4.59). Je Eintrag: Entität, Name, Symbol, Anzeigen, Wichtigkeit, Tippen, Zustandstext, weitere Verläufe …; unter „Erweitert“ die verschachtelten Optionen (Farbregel, `states`, `lanes`, `details`, `controls`) als kleine YAML-Felder. Klima-Kanäle werden als YAML bearbeitet. Das Formular zeigt die Standardwerte; gespeichert wird nur, was davon abweicht – ausdrücklich gesetzte Standardwerte verschwinden dabei aus der YAML. Eine neue Karte startet mit dem ersten Bereich (Room Card) bzw. einer Geräte-Entität (Device Card) als Vorschlag.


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
