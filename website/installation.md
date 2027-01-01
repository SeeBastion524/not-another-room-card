---
description: "Not Another Room Card in Home Assistant installieren: über den Marketplace (früher HACS) oder von Hand – und was nach einem Update zu tun ist."
translation: "installation/"
---

# Installation

## Voraussetzungen

- **Home Assistant** – entwickelt und getestet mit einem aktuellen Home Assistant (Stand Dezember 2026). Für die Installation über den Marketplace ab 2026.11.
- **Keine weiteren Abhängigkeiten:** kein card-mod, keine Begleit-Integration, keine Templates, kein eigenes JavaScript. Eine einzige Datei.
- **Verläufe** kommen aus dem eingebauten Verlauf von Home Assistant (Recorder) – was dort gespeichert wird, zeigt das Detailfenster.
- **Optional:** eine Wetter-Entität. Die Karte findet sie selbst und nutzt die Außentemperatur für Schimmelrisiko und Lüftungshinweise.
- **Themes:** Alle Farben kommen aus deinem Theme, helle und dunkle Standard-Themes funktionieren. Entwickelt wurde die Karte auf **Frosted Glass (dunkel)** – mit diesem Theme und `shape: halo` harmoniert sie besonders gut.

## Über den Marketplace (empfohlen)

Ab Home Assistant 2026.11 ist der Marketplace (Nachfolger von HACS) eingebaut.

1. *Einstellungen → Marketplace → Über Link hinzufügen*
2. `https://github.com/SeeBastion524/not-another-room-card` eintragen und bestätigen. Damit kennt der Marketplace das Repo – **installiert ist die Karte noch nicht**, unter *Installiert* taucht sie erst nach dem nächsten Schritt auf.
3. Reiter *Durchstöbern* → nach „Not Another Room Card“ suchen → öffnen → **Installieren**, Version wählen.
4. Browser neu laden (am Wandpanel ggf. App-Cache leeren). Der Marketplace trägt die Ressource selbst ein (`/local/community/not-another-room-card/not-another-room-card.js?v=…`) und meldet künftige Updates.
5. Weiter mit der [ersten Karte](erste-karte.md).

!!! tip "Vorher manuell installiert?"
    Dann zuerst die alte Ressource `/local/not-another-room-card.js` unter *Einstellungen → Dashboards → ⋮ → Ressourcen* löschen, sonst lädt die Karte doppelt. Bis zur Installation zeigen die Dashboards kurz Fehlerkarten – die Konfiguration bleibt erhalten.

!!! note "GitHub-Verbindung"
    Für „Über Link hinzufügen“ fragt der Marketplace einmalig nach einer Verbindung mit GitHub.

## Manuell

1. **Datei holen:** Auf GitHub unter [*Releases*](https://github.com/SeeBastion524/not-another-room-card/releases) die neueste Version öffnen und `not-another-room-card.js` herunterladen.
2. **Ablegen:** Die Datei nach `/config/www/` kopieren (z. B. mit dem Add-on *Studio Code Server* oder *File Editor*).
3. **Ressource eintragen:** *Einstellungen → Dashboards → ⋮ → Ressourcen → Ressource hinzufügen*
   - URL: `/local/not-another-room-card.js?v=1`
   - Typ: *JavaScript-Modul*
   - Bei jeder neuen Version die Zahl hinter `?v=` erhöhen.
4. **Browser neu laden** (am Wallpanel ggf. App-Cache leeren). In der Browser-Konsole erscheint `NOT ANOTHER ROOM CARD v…`.
5. **Karte anlegen:** [Erste Karte](erste-karte.md).


## Nach einem Update

Über den Marketplace: Update installieren und Browser neu laden. Manuell installiert: Bei jeder neuen Version die Zahl hinter `?v=` in der Ressource erhöhen, sonst lädt der Browser die alte Datei. Auf Wandpanels zusätzlich den Zwischenspeicher leeren, siehe [Fehlerbehebung](fehlerbehebung.md).
