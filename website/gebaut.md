---
description: "Was in der einen JavaScript-Datei steckt: Aufbau, Tests, Größe und wie man an den Karten für Home Assistant mitbaut."
translation: "built/"
---

# So ist die Karte gebaut

Für alle, die mitbauen, einen Fehler selbst finden oder einfach wissen wollen, was in der Datei steckt.

## Aufbau

- **Eine Datei:** `not-another-room-card.js` enthält alle drei Karten, das Badge, den visuellen Editor und beide Sprachen. Gebaut aus TypeScript mit [Lit](https://lit.dev) als einziger Abhängigkeit.
- **Größenbudget:** höchstens 150 kB gzip – der Build bricht sonst ab. Die Karte zeichnet nur neu, wenn sich eine ihrer Entitäten ändert, und hält keine Dauer-Timer.
- **Theme first:** Alle Farben und Abstände kommen aus Theme-Variablen (`--arc-*` → Variable von Home Assistant → Standard). Kein eigenes `backdrop-filter`, wenn das Theme Glas liefert.
- **Nachrechnen statt Mitschreiben:** Die Incident Card speichert nichts in Home Assistant. Sie legt die vorhandenen Karten unsichtbar an, gibt ihnen die Zustände und die Uhrzeit von damals und fragt sie nach ihren Gründen. So gibt es keine zweite Logik, und jedes Gerät zeigt dieselbe Liste.
- **Gründe als Vertrag:** Jede Farbe hat einen Grund mit stabilem Code (`regulation.not_reaching`, `device.disconnected` …) und einen Satz je Sprache – daraus entstehen Hinweiszeile, Banner, Rückseite und der Fehlerbericht. Die Liste steht unter [Meldungen von A–Z](meldungen.md).

## Bauen und testen

Voraussetzung: Node.js (aktuelle LTS).

```bash
npm ci            # Abhängigkeiten exakt nach package-lock.json
npm test          # Kernlogik (Unit-Tests)
npm run test:ui   # Karte und Detailfenster gegen Fixtures und Invarianten
npm run build     # dist/not-another-room-card.js – mit Typprüfung und Größenprüfung
```

- **Fixtures:** echte und konstruierte Haushalte (Registry-Ausschnitt und Zustände) in `test-ui/fixtures/`. Jede Änderung muss das festgehaltene Verhalten bestätigen oder bewusst neu schreiben (`UPDATE_FIXTURES=1`).
- **Invarianten:** ein Test geht rund 21.000 Raumzustände durch und prüft Regeln wie „jede Farbe hat einen Satz“, „vorne offline heißt hinten nicht erreichbar“ oder „eine Pause hält, bis das Gerät wirklich zurück ist“. Neue Logik bekommt neue Invarianten.
- **Erzeugte Doku:** `node scripts/docs-pages.mjs` schreibt die Meldungsliste und die KI-Referenz aus Sprachdateien und Optionstypen; ein Test meldet, wenn sie veraltet sind.

## Doku lokal

```bash
uvx zensical@0.1.6 serve                       # deutsch, Inhalt in website/
uvx zensical@0.1.6 serve -f zensical.en.toml   # englisch, Inhalt in website-en/
```

## Mitmachen

Fehler und Wünsche als [Issue](https://github.com/SeeBastion524/not-another-room-card/issues) – am besten mit dem Text von **Für Fehlerbericht kopieren**. Pull Requests sind willkommen; Texte für Nutzer immer auf Deutsch und Englisch.
