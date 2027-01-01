---
description: "Die Rückseite der Karte zeigt, welche Geräte hinter einem Raum stecken: Batterie, Verbindung, Ausfälle und Updates – ohne Einrichtung."
translation: "cards/health/"
---

# Gesundheit & Rückseite

Jede Karte achtet auf die Geräte hinter ihren Entitäten – ohne zusätzliche Konfiguration.

## Rückseite

<figure markdown="span">
  ![Umdrehen einer Raumkarte](../assets/film-umdrehen-de.webp){ width="340" }
  <figcaption>Mini-Modus → Vollmodus → umgedreht: Ein Tipp aufs Raum-Icon zeigt alle Kreise, ein Tipp auf die Ecke die Geräte dahinter. Die gelbe Ecke verrät schon vorne, dass der Kühlschrank immer wieder kurz offline ist.</figcaption>
</figure>

<figure markdown="span">
  ![Küche: gelbe Ecke bei instabilem Gerät](../assets/kueche-de.webp){ width="300" } ![Rückseite mit instabilem Kühlschrank](../assets/rueckseite-de.webp){ width="300" }
  <figcaption>Vorderseite: gelbe Ecke, Abzeichen am Kühlschrank-Kreis. Rückseite: das instabile Gerät zuerst, aufgeklappt mit Modell, Firmware, Entity-IDs und Pause-Knopf; der Rest als „4 Geräte in Ordnung“.</figcaption>
</figure>

Das kleine **Eselsohr** oben rechts dreht die Karte auf die Geräteseite und wieder zurück. Es ist neutral, wenn alles in Ordnung ist, **gelb** bei schwacher Batterie und **rot**, wenn eine Entität nicht erreichbar ist, fehlt oder eine Batterie fast leer ist (< 10 %). Die Rückseite listet die beteiligten Geräte, Probleme zuerst; Antippen klappt Modell/Firmware und die Entity-IDs mit Kopier-Button auf (Admins zusätzlich: Link zur Geräteseite). Als Gerätebatterie zählen `binary_sensor` mit `device_class: battery` sowie Batterie-Sensoren der Kategorie *Diagnose* – Ladestände von Stromspeichern also nicht.

**Mit [Battery Notes](https://github.com/andrew-codechimp/HA-Battery-Notes):** Die Karte erkennt die Entitäten von Battery Notes am Gerät und zählt sie nicht als zusätzliche Batterie. Gelb wird ein Gerät dann, wenn Battery Notes die Batterie als schwach meldet – also mit der Schwelle, die dort eingestellt ist, im selben Moment wie dessen Benachrichtigung. Rot unter 10 % bleibt immer. Auf der Rückseite stehen Batterietyp und letzter Wechsel („CR2032 · gewechselt 02.11.2025“). Ohne Battery Notes gelten die eigenen Schwellen (< 25 % gelb, < 10 % rot).

Geräte mit Problem, Pause oder Update stehen oben; die übrigen sind zu „n Geräte in Ordnung“ zusammengefasst (aufklappbar).

## Was als Problem zählt

Nicht erreichbare oder fehlende Entitäten, **getrennte Netzwerkgeräte** (der Router meldet das Gerät als abwesend – rot „getrennt – nicht im Netzwerk“, auch wenn eine Cloud-Integration seine Werte weiter als verfügbar zeigt; ist ein Gerät öfter bewusst aus: Label „Erwartet offline“), Gerätebatterien und – automatisch – die Problem-Sensoren der beteiligten Geräte: `device_class` *problem* und *tamper* gelb, *connectivity* (WLAN-/Cloud-Verbindung) gelb, wenn sie **aus** ist, *smoke*, *gas*, *carbon_monoxide*, *moisture*, *safety* rot. Verfügbare Firmware-Updates (`update.*`) erscheinen als Hinweis, ohne das Eselsohr einzufärben. In HA ausgeblendete Entitäten werden ignoriert – so lassen sich laute Sensoren stummschalten. **Dienste** – was HA als Dienst statt als Gerät führt, z. B. Wetter, amtliche Warnungen, Cloud-Schnittstellen – färben nie etwas: man kann nichts tun. Ist ein Dienst weg, steht auf der Rückseite mit grauem Punkt „Dienst nicht erreichbar seit 23:10“ (bei amtlichen Warnungen „– eigene Grenzen aktiv“), ohne Pause-Knopf und ohne „instabil“. Auf der Vorderseite zeigt ein kleines Abzeichen oben rechts am Kreis bzw. Chip das Ereignis des Geräts dahinter (nicht erreichbar, Update, Batterie, Wasser, Rauch, Problem, Pause … – sonst ein Punkt in der Problemfarbe).

**Still:** Gerät gilt als „still“, wenn es so lange nichts gemeldet hat (Standard `24`, `0` = aus) – gelb, Abzeichen 🕓, Rückseite „letzte Meldung vor …“. Gezählt wird die neueste Meldung **aller** Entitäten des Geräts (auch Funk-/Diagnose-Sensoren). Geräte, die sich von Natur aus selten melden, lernt die Karte aus ihrem 7-Tage-Verlauf: Grenze = 2 × längste übliche Pause (höchstens 7 Tage, nie kürzer als `stale_hours`). Gilt nur für Geräte, die von selbst regelmäßig melden (Sensoren für Temperatur, Feuchte, Luft, Helligkeit, Batterie, Signal, Spannung) – Vorhänge, Schalter oder Pumpen, die man tagelang nicht benutzt, sind nie „still“; bei ihnen zählt nur, ob sie erreichbar sind

**Batterien:** Batterie-Entität(en), z. B. des Wandthermostats (`binary_sensor` oder `%`-Sensor). Nur wenn schwach: Batterie-leer-Symbol rechts neben den Kopfwerten (gelb, < 10 % rot); das Gerät erscheint außerdem auf der Rückseite

## Sicherheitsereignisse

Rauch, Kohlenmonoxid, Gas, Wasser und allgemeine Gefahr – erkannt an der Geräteklasse des binary_sensors, ohne Konfiguration – haben Vorrang vor allem anderen. Oben auf der Karte erscheint ein roter Hinweis („Rauch · Rauchwarnmelder“, bei mehreren „+1“; Tippen öffnet den Sensor), die Karte bzw. das Raum-Icon leuchtet rot, das Element wird rot. Erfasst werden die Entitäten der Karte und die Sensoren ihrer Geräte. Reihenfolge: Rauch > CO > Gas > Wasser > Gefahr.

## Verbindung und Uptime

<figure markdown="span">
  ![Kühlschrank: Verlauf mit Erreichbarkeit](../assets/kuehlschrank-verlauf-de.webp){ width="340" }
  <figcaption>Erreichbarkeit wie auf einer Statusseite: 60 Balken, gelb = kurzer Ausfall, rot = Ausfall; oben rechts Verfügbarkeit und Anzahl der Ausfälle.</figcaption>
</figure>

Ein Gerät, das gerade verbunden ist, aber in den letzten 24 h immer wieder kurz weg war, wird gelb (mehr als 3 kurze Ausfälle oder zusammen über 1 % des Tages) bzw. rot (mehr als 10 oder über 5 %) – die Anteile zählen erst ab 2 Ausfällen: ein einzelner Ausfall ist kein Wackelkontakt, er bleibt im Uptime-Verlauf sichtbar. Nur Ausfälle unter 30 min zählen: ein ausgeschaltetes oder abwesendes Gerät (NAS aus, Handy unterwegs) ist nicht instabil, und wer gerade getrennt ist, bekommt den Hinweis nie. Gemessen über den Verbindungssensor des Geräts (Router-Gerät, Verbindungszustand, WLAN-/Netzwerk-Sensor; die eigene Verbindung vor der Cloud), sonst über seine Erreichbarkeit – aus dem HA-Verlauf, höchstens ein Abruf pro Karte und Stunde. Geräteseite: „instabil: 5 kurze Ausfälle in 24 h (7 min)“.

Jedes Detailfenster eines Elements endet mit einem Uptime-Verlauf – Funk oder WLAN egal. Zeigt es schon eine Verbindung (WLAN-, Cloud-, Netzwerk-Sensor, Router-Gerät), bleibt es dabei; sonst die Verbindung des Geräts selbst (Router-Gerät, Verbindungszustand, WLAN-Sensor – z. B. bei Clients oder Latenzen eines Gateways), und erst ohne solchen Sensor „Erreichbarkeit“ aus der eigenen Verfügbarkeit (nicht verfügbar = Ausfall), je Gerät einer (Rauchmelder, Türkontakt, Thermostate, Ventile …). Ist das Element selbst ein Funksignal (RSSI, dBm), ersetzt die Erreichbarkeit dessen Kurve. Einheitliche Namen: **WLAN-Verbindung**, **Cloud-Verbindung**, **Netzwerk-Verbindung**, **Erreichbarkeit** – bei mehreren gleicher Art mit Gerätenamen („Erreichbarkeit · Links“).

Verbindungs-Zustände (Router-Geräte, `connectivity`-Sensoren, UniFi-„Zustand“) zeigen im Detailfenster einen **Uptime-Verlauf** wie eine Statusseite: 60 Balken, grün = verbunden, gelb = kurzer Ausfall, rot = Ausfall, oben rechts die Bewertung des ganzen Zeitraums: Verfügbarkeit in % und Anzahl/Dauer der Ausfälle (einzelne Balken per Tooltip).

| Option | Bedeutung |
|---|---|
| `link` | Verbindungs-Entität des Geräts, wenn HA keine eigene hat – z. B. bei einem WLAN der Schalter „Aktiviert“, oder der Router-Eintrag (`device_tracker`) eines Cloud-Geräts. Liefert den Uptime-Verlauf, die Wackelkontakt-Prüfung, „getrennt“ und die IP-Adresse; ein Schalter, der aus ist, lässt die übrigen Entitäten des Geräts als „aus“ statt offline gelten (Clients eines abgeschalteten Gastnetzes). Auf der Device Card gilt `link` immer für ihr Gerät, auch wenn der Tracker in HA zu einem anderen Gerät gehört. Für einzelne Kreise: `link` am Element (siehe [Kreise](kreise.md#alle-optionen)) |
| `uptime` | Zusätzliche Uptime-Verläufe unten in jedem Detailfenster der Karte, z. B. das Internet beim Gateway: `[{ entity: sensor.gateway_wan_latency, name: Internet }]` – eine Verbindungs-Entität nach ihrem Zustand, alles andere nach Verfügbarkeit (keine Latenzwerte = kein Internet) |
| `clients` | Liste der angemeldeten Geräte im Detailfenster eines Clients-Zählers: `{ entity: sensor.wlan_clients, attribute: essid, value: MeinWLAN }` – alle verbundenen Router-Tracker (`device_tracker`), deren Attribut passt, mit Name und „seit“, live aus HA. Für Access Points/Switches `attribute: ap_mac` bzw. `sw_mac` ohne `value`: die Karte nimmt die MAC des Geräts |

## Pause (erwartet offline)

Auf der Rückseite (Eselsohr) hat jedes Gerät einen Knopf **Pause** (nur für Admins). Ein pausiertes Gerät zeigt offline „Pause“ in Grau statt eines Fehlers – kein rotes Eselsohr, kein Vorrang im Radial-Layout. Ist es wirklich wieder da – erreichbar, bei Netzwerkgeräten sieht der Router es wieder –, hebt die Karte die Pause selbst auf (Knopf **Fortsetzen**): der nächste Ausfall ist wieder ein Fehler. Die Pause hält auch über Neustarts von Home Assistant. Gespeichert wird die Pause als Label „Erwartet offline“ am Gerät in Home Assistant – alle Panels und Browser sehen denselben Stand, und unter *Einstellungen → Bereiche, Labels & Zonen → Labels* findest du alle pausierten Geräte.

<figure markdown="span">
  ![Terrasse: Pumpe pausiert, Karte ruhig](../assets/pause-de.webp)
  <figcaption>Die Pumpe ist abgebaut und pausiert: Der Kreis zeigt grau „Pause“, die Karte bleibt ruhig.</figcaption>
</figure>

**Beispiel: Gartenpumpe im Winter.** Die Wasserpumpe auf der Terrasse wird im Herbst abgebaut, damit sie nicht einfriert. Der Zwischenstecker (z. B. ein Shelly Plug), der sie schaltet, liegt bis zum Frühjahr ausgesteckt im Schrank. Ohne Pause wäre die Terrassen-Karte den ganzen Winter rot.

1. Karte umdrehen (⇄ bzw. Eselsohr), den Zwischenstecker aufklappen, **Pause** tippen.
2. Die Karte bleibt ruhig; auf der Rückseite steht das Gerät grau mit „Pause“, auf der Vorderseite trägt sein Kreis ein kleines Pause-Abzeichen.
3. Im Frühjahr den Stecker wieder einstecken – sobald er sich meldet, setzt die Karte die Überwachung automatisch fort. Fällt er danach aus, ist das wieder ein echter Fehler.

Dasselbe passt für alles, was bewusst zeitweise vom Netz ist: die Weihnachtsbeleuchtung, der Heizlüfter im Sommer, das Ferienhaus-Gerät außerhalb der Saison.
