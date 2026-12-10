# Fehlerbehebung

- **Rotes Ausrufezeichen / Karte leer auf dem Wallpanel, am PC aber ok:** Das Panel nutzt noch die alte Datei aus dem Zwischenspeicher. In **Fully Kiosk** *Clear Cache* (und ggf. *Clear Webstorage*) ausführen und neu laden – auch per Remote Admin (`http://<Panel-IP>:2323`). Grundsätzlich nach jedem Update die `?v=`-Zahl der Ressource erhöhen.
- **Testdatei in den Marketplace-Ordner kopiert, aber nichts ändert sich:** Neben `not-another-room-card.js` legt der Marketplace eine gepackte Kopie `not-another-room-card.js.gz` ab, und Home Assistant liefert bevorzugt diese aus. Die `.gz`-Datei löschen und neu laden. Das nächste Update über den Marketplace ersetzt beide wieder sauber.
- In der Browser-Konsole (F12) zeigt `NOT ANOTHER ROOM CARD vX.Y.Z`, welche Version tatsächlich geladen ist.


- **Hinweis unten in der Karte („Konfiguration prüfen“):** Fehler in der Konfiguration zeigt die Karte unten unter „Konfiguration prüfen“ an – der gültige Teil wird trotzdem dargestellt.
- **„Option … gibt es nicht mehr“:** Die Option wurde entfernt, siehe [Referenz](referenz.md#entfernte-optionen). Zeile aus der YAML löschen.
- **Farbregel greift nicht:** Regeln vergleichen den **Rohwert** der Entität (Entwicklerwerkzeuge → Zustände), nicht den übersetzten Text – z. B. `on` statt „Verbunden“.
