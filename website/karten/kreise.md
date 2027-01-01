---
description: "Licht, Vorhang, Fenster, Steckdose, Kühlschrank: die Kreise um das Raum-Symbol, was ein Tipp auslöst und wie man sie in YAML einrichtet."
translation: "cards/circles/"
---

# Kreise (Elemente)

Die Kreise um das Raum-Symbol (`elements`). Kurzform ist die Entität, ausführlich ein Objekt:

```yaml
elements:
  - light.decke
  - entity: cover.vorhang
    name: Vorhang
    icon_off: mdi:curtains-closed
    priority: 4
```

## Bedienung

*Tippen* löst die naheliegende Aktion aus – Schalter/Licht umschalten, Rollladen/Vorhang und Heizung/Kühlschrank → Steuerung, Sensoren → Verlauf, Szenen/Skripte ausführen. *Lange drücken* (½ s) öffnet immer das Detailfenster mit den Reitern **Steuerung · Verlauf · Geräte** (nur die, für die es Inhalt gibt). Unter *Geräte* stehen die verwendeten Entity-IDs mit Kopier-Button. Pro Element überschreibbar mit `tap:` `auto` | `toggle` | `control` | `history` | `run` | `more-info` | `none`.

Im Detailfenster stehen die Zeiträume Heute (seit 0:00) · 6 h · 24 h (Standard) · 3 Tage zur Wahl; über den Verlauf fahren zeigt die Werte an einer Leselinie. Die Fußzeile zeigt die beteiligten Geräte als Ampelpunkte – ein Tipp dreht die Karte auf die Rückseite und klappt das Gerät auf.

Eigene Aktionen wie in den HA-Karten (Seite wechseln, Skript starten) gehen mit `tap_action` / `hold_action`, siehe [Editor & Aktionen](../editor.md#aktionen).

## Sichtbarkeit und Reihenfolge

**Sichtbarkeit** (`show`): `always` (Standard) · `active` (nur wenn an/offen/> 0 oder bei Problem) · `problem` (nur bei Problem, z. B. nicht erreichbar, Grenzwert überschritten, Tür offen). **Priorität** (`priority` 1–5, Standard 3): höhere Werte stehen weiter vorne.

Reihenfolge auf dem Bogen = Wichtigkeit – Probleme zuerst (oben in der Mitte), dann Ventile, dann nach `priority`. Bis 5 Elemente normal groß, 6–7 kleiner, ab 8 stehen 6 auf dem Bogen und „+n“ klappt den Rest als Chips darunter auf. Schmale Karten (etwa 240–320 px, z. B. auf dem Handy) haben höchstens 5 Plätze, noch schmalere zeigen 2 Kreise + „+n“. Das Glühen um das Raum-Icon bleibt neutral (für spätere Ideen reserviert) – ob geheizt wird, zeigen die Ventilfarben. Detailfenster eines Elements: Titel ist der Gerätename (eigener `name` hat Vorrang), darunter der Raum. Verdeckt „+n“ einen gelben oder roten Kreis, bekommt es dessen Farbe.

## Farbregeln

Die Regel `color` gilt für Kopfwerte und Kreise. Farben als Name (`neutral`, `active`, `ok`, `info`, `warn`, `crit`, `cold`, `warm`, `sun`) oder CSS-Farbe. Mit `entity` bewertet die Regel eine andere Entität (z. B. Akkustand grün, solange der Betriebszustand `charge` ist). Bei Kopfwerten färbt die Regel das Symbol, die Zahl bleibt ruhig (z. B. Netzbezug grün, PV-Leistung `sun` gelb ab 1 W). Die Namen lassen sich im Theme umfärben, z. B. `arc-warm-color: rgb(240, 128, 100)` (Standard für „warm“: Kupfer `rgb(214, 140, 96)`). Offene Ventile/Stellantriebe sind im Kreis (Symbol und Balken) ruhig grün wie `ok`, umfärbbar mit `arc-actuator-color`; im Detailfenster bleiben Öffnungs-Bänder und Heizphasen kupfern.

```yaml
- entity: sensor.wz1
  icon: mdi:pipe-valve
  color:
    steps:            # ab Wert …
      - { from: 0, color: neutral }
      - { from: 1, color: warm }
      - { from: 90, color: crit }
- entity: cover.vorhang
  color:
    state: { open: active, closed: neutral }
- entity: sensor.router_status
  color:
    state: { connected: ok, disconnected: crit }
    default: warn     # jeder andere Zustand
```

## Je Zustand eigenes Symbol

Mit `states` bekommt jeder Zustand ein eigenes Symbol, einen eigenen Text und eine eigene Farbe – gut für Betriebsarten. Dieselben Farben und Namen nutzt die Zeitleiste im Detailfenster.

```yaml
- entity: sensor.speicher_betriebszustand
  states:
    charge: { icon: mdi:battery-charging, color: ok }
    standby: { icon: mdi:sleep, name: Ruht, color: neutral }
```

## Besondere Kreise

- Netzwerkgeräte als `device_tracker` des Routers (devolo, Access Points …) zeigen „verbunden“ / „getrennt“ statt „Zuhause“.
- **Bilder** (`image.*`, z. B. der WLAN-QR-Code der UniFi-Integration): Tippen öffnet das Detailfenster mit dem Bild groß auf weißem Grund – zum Scannen direkt am Panel, live aus HA.
- **Bestätigen:** `confirm: true` (oder ein eigener Text) an einem Element – der erste Tipp zeigt „nochmal tippen“, erst ein zweiter innerhalb von 4 s schaltet bzw. löst aus (z. B. „Passwort neu generieren“).
- **Mediaplayer** (`media_player.*` als Element): während der Wiedergabe steht der Titel unter dem Kreis (sonst App bzw. Quelle), das Cover ersetzt das Symbol (eigenes `image` hat Vorrang), Tooltip „Titel · Künstler · App“; pausiert blasser; aus oder im Leerlauf nur das Symbol.
- **Anwesenheit:** Ist ein Präsenz-, Belegungs- oder Bewegungsmelder (binary_sensor `presence`/`occupancy`/`motion`) auf der Karte an, erscheint ein kleines Personen-Symbol am Raum-Icon bzw. neben dem Namen. Weitere Sensoren (auch z. B. ein `input_boolean`) über `occupancy: [...]`, `occupancy: false` schaltet den Hinweis ab.
- **Duty Cycle** (Sensoren mit `duty_cycle` in der ID, z. B. Homematic-IP-Accesspoints): Detailfenster „Funkauslastung (Duty Cycle)“ mit Achse 0–100 %, gelbem Bereich ab 80 % (Befehle verzögert), roter Linie bei 100 % (Sendestopp) und einer Erklärzeile; ohne eigene `color`-Regel färbt sich der Kreis ab 80 % gelb, ab 100 % rot; Einheit % auch ohne `unit`.
- **Zähler** (ganze Zahlen ohne Einheit, z. B. Clients, Personen) erscheinen im Detailfenster als Treppe mit dezenter Fläche und ganzzahliger Achse ab 0 – keine schrägen Linien zwischen den Meldungen.

## Alle Optionen

- Entität: `entity`, optional `attribute`, `name`, `icon`, `unit` (Einheit, wenn die Entität keine meldet, z. B. `'%'` für den Duty Cycle eines HmIP-Accesspoints – Anzeige, Achse und Legende), `icon_off` (Symbol im Zustand aus/zu/inaktiv, z. B. `mdi:lightbulb-off-outline`), `image` (Bild statt Symbol im Kreis, z. B. ein Gerätefoto `/local/images/…png`), `image_style` (`photo` wie es ist · `mono` ruhiges Grau · `icon` Umriss des Bildes in der Symbolfarbe – am besten mit freigestelltem PNG; Standard: der Wert der Karte), `pulse` (kupferner Puls, solange das Element arbeitet – bei Saugrobotern und Mährobotern automatisch beim Reinigen/Mähen/Zurückfahren; `pulse: true` für andere aktive Elemente, `false` schaltet ab; Farbe `--arc-working-color`), `details` (weitere Entitäten desselben Geräts fürs Detailfenster – je ein eigener Verlauf, Verbindungen als Uptime – und fürs Abzeichen, z. B. Cloud-Verbindung und Netzwerk-Status eines Accesspoints), `actuators` (Ventile/Stellantriebe des Geräts – im Detailfenster als Öffnungs-Bänder, z. B. alle Kreise eines Fußbodenheizungs-Controllers), `link` (Router-Eintrag des Geräts, wenn seine Integration keine Netzwerkdaten kennt – Cloud-Geräte wie Kühlschrank oder Vorhangschalter gibt es in HA oft zweimal: von der Cloud-Integration und vom Router; `link: device_tracker.kuehlschrank_wlan` verknüpft sie – IP auf der Rückseite, Uptime-Verlauf, „getrennt“; gilt für das ganze Gerät des Kreises), `priority` (1–5), `show` (`always` | `active` | `problem`), `states` (je Zustand eigenes Symbol, Text und Farbe, z. B. `standby: { icon: mdi:sleep, name: Schlafmodus, color: neutral }` – gilt auch für die Zeitleiste im Detailfenster), `show_state` (Zustandstext neben dem Icon; Standard: bei Werten mit Einheit sowie bei Rollladen/Vorhang, Schloss, Saugroboter, Alarmanlage, Ventil)
- Kanäle: `channels: [...]`, `tolerance`, `deviation_semantics`, `signals` (z. B. Tür-Sensor: Entität oder `{entity, icon}`). Solange ein Signal an ist, wird der Kreis gelb und zeigt dessen `icon`; er bleibt dabei an seinem Platz
