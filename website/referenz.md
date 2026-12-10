# Optionen-Referenz

Alle Optionen auf einen Blick. Ausführlich mit Beispielen auf den Seiten zu [Kopfwerten](karten/kopfwerte.md), [Kreisen](karten/kreise.md), [Raumklima](karten/raumklima.md), [Gesundheit](karten/gesundheit.md) und [Darstellung](karten/darstellung.md).

## Karte

| Option | Beschreibung |
|---|---|
| `name` / `area` | Anzeigename bzw. Bereichs-ID (eines von beiden ist Pflicht) |
| `icon` | Raum-Icon, z. B. `mdi:sofa` |
| `header` | Kopfwerte nebeneinander; der erste ist am größten |
| `elements` | Chips: Entität, Gruppe oder Kanäle |
| `arc` | nur `radial`: wie weit die Elemente das Raum-Icon umkreisen – `180` (Standard, Halbkreis) · `270` (Dreiviertelkreis wie ein Tacho; Kopfwerte unter den Kreisen; bis 9 Elemente) · `360` (Vollkreis; die Kopfwerte stehen klein mit Symbolen unter dem Icon; bis 10 Elemente, die Taupunkt-Zeile steht dann nur im Detailfenster). Die Karte ist nur so hoch, wie die Kreise es brauchen |
| `shape` | nur `radial`: `card` (Standard, rechteckige Karte) · `halo` – runder Hintergrund, der zum Rand weich in das Dashboard ausblendet (Theme-Hintergrund bzw. Glas bleiben); Kreise und Texte liegen darüber und dürfen in den Auslauf reichen. Statt des Eselsohrs sitzt dann ein Dreh-Symbol ⇄ über dem Raum-Icon, das bei Problemen gelb bzw. rot leuchtet. Die Rückseite (Geräte) bleibt eine normale Karte |
| `image` | nur `radial`: Bild statt Icon in der Mitte, z. B. `/local/raeume/wohnzimmer.jpg`; läuft nach außen weich aus |
| `image_fit` | nur mit `image`: `contain` (Standard) – ganzes Bild, kleiner in der Mitte, weicher Rand (Produktbilder, freigestellte PNGs) · `cover` – füllt den Kreis und läuft nach außen aus (Raumfotos) |
| `image_style` | Darstellung der Bilder (Mitte und Kreise): `photo` (Standard) · `mono` (Graustufen, ruhig) · `icon` (Umriss in der Symbolfarbe, wirkt wie ein Icon – braucht ein PNG mit transparentem Hintergrund) |
| `scale` | Größe des Inhalts, `0.6` … `1.4` (Standard `1`) – Schrift, Kreise, Icon und Abstände gemeinsam; die Karte füllt weiter ihren Platz im Raster. Kombinierbar mit `grid_options.columns` (Breite der Karte) und `size` (wie viel gezeigt wird) |
| `size` | `auto` (Standard, nach Kartenbreite) · fest `s` · `m` · `l` · `xl`. radial: **xl** Werte links + Kreis rechts, **alle** Elemente ohne „+n“ (ab 8 als voller Ring, die Karte wächst mit) · **l** Kreis oben, Werte darunter · **m** wie l, ohne Soll-Angabe und Taupunkt-Zeile · **s** 2 Kreise + „+n“, nur Hauptwert |
| `battery` | Batterie-Entität(en), z. B. des Wandthermostats (`binary_sensor` oder `%`-Sensor). Nur wenn schwach: Batterie-leer-Symbol rechts neben den Kopfwerten (gelb, < 10 % rot); das Gerät erscheint außerdem auf der Rückseite |
| `stale_hours` | Gerät gilt als „still“, wenn es so lange nichts gemeldet hat (Standard `24`, `0` = aus) – gelb, Abzeichen 🕓, Rückseite „letzte Meldung vor …“. Gezählt wird die neueste Meldung **aller** Entitäten des Geräts (auch Funk-/Diagnose-Sensoren). Geräte, die sich von Natur aus selten melden, lernt die Karte aus ihrem 7-Tage-Verlauf: Grenze = 2 × längste übliche Pause (höchstens 7 Tage, nie kürzer als `stale_hours`). Gilt nur für Geräte, die von selbst regelmäßig melden (Sensoren für Temperatur, Feuchte, Luft, Helligkeit, Batterie, Signal, Spannung) – Vorhänge, Schalter oder Pumpen, die man tagelang nicht benutzt, sind nie „still“; bei ihnen zählt nur, ob sie erreichbar sind |
| `view` | Startansicht: `values` (Standard) · `devices` |
| `show_name` | `true` (Standard) · `false` – Kopfzeile mit Name und Icon ausblenden |
| `header_icons` | `true` (Standard) · `false` – kleine Symbole vor den Kopfwerten (Thermometer, Tropfen …); je Kopfwert mit `icon: mdi:…` überschreiben oder `icon: false` ausblenden |
| `outdoor` | Wetter-Entität für Außenwerte (Schimmelrisiko, Lüftungshinweis). Ohne Angabe sucht die Karte selbst (`weather.forecast_home`, sonst die erste Wetter-Entität mit Temperatur und Feuchte); `false` schaltet es ab |
| `building` | Wandqualität für die Schimmel-Schätzung an der kältesten Wandstelle: `old` (unsaniert, DIN-Minimum, Temperaturfaktor 0,7) · `standard` (Standard, Wände ab ca. 1995, 0,8) · `insulated` (Außendämmung ab ca. 10 cm, EnEV/GEG, 0,87). Oder direkt `surface_factor: 0.85` (0,5–0,95) |
| `season` | Heizsaison für die Temperatur-Ampel: `auto` (Standard) · `heating` · `summer`. Bei `auto` aus dem gleitenden Mittel der Außentemperatur der letzten 7 Tage (Gewicht 0,8 je Tag, EN 16798-1) gegen die Heizgrenze: darunter − 1 K Heizsaison, darüber + 1 K Sommer, dazwischen Übergangszeit |
| `heating_limit` | Heizgrenze (Tagesmittel außen, °C). Standard nach `building`: `old` 16 · `standard` 15 (VDI 3807/2067) · `insulated` 12 |
| `heating_system` | `radiator` (Standard, Heizkörper) · `floor` (Fußbodenheizung). Die Ampel bewertet die Regelung über einen Zeitraum: Heizkörper 1 h (muss beim Nachregeln um mind. 0,2 K/h steigen), Fußbodenheizung 3 h (0,1 K/h) |
| `regulation_window` | Zeitraum zum Testen überschreiben, z. B. `90min` oder `2h` |
| `stuck_after` | „Erreicht Soll nicht“: hält der Raum beim Nachregeln innerhalb dieser Zeit den damals gültigen Sollwert (Nachtabsenkung inklusive) nie eine Stunde am Stück, wird die Ampel rot (Heizsaison, Kühlen) bzw. gelb (Übergangszeit). Standard `24` (Stunden), `"36h"`, `false` = aus. Aus dem HA-Verlauf, nur für Räume, die gerade nachregeln, höchstens einmal pro Stunde |
| `windows` | Fenster-/Türkontakte des Raums; ist einer offen, zeigt die Ampel beim Nachregeln „Fenster offen – Heizung läuft!“ (gelb) statt „zu kalt“. Fensterkontakte (Geräteklasse `window`) auf der Karte zählen automatisch |
| `link` | Verbindungs-Entität des Geräts, wenn HA keine eigene hat – z. B. bei einem WLAN der Schalter „Aktiviert“. Liefert den Uptime-Verlauf („Aktiv“: an/aus), die Wackelkontakt-Prüfung und die Farbe; ist er aus, gelten die übrigen Entitäten des Geräts als „aus“ statt offline (Clients eines abgeschalteten Gastnetzes) |
| `arrange` | Reihenfolge auf dem Bogen: `priority` (Standard – Probleme und Wichtiges oben) oder `sequence` (von links nach rechts in der Reihenfolge der `elements`, z. B. PV1 … PV4) |
| `uptime` | Zusätzliche Uptime-Verläufe unten in jedem Detailfenster der Karte, z. B. das Internet beim Gateway: `[{ entity: sensor.gateway_wan_latency, name: Internet }]` – eine Verbindungs-Entität nach ihrem Zustand, alles andere nach Verfügbarkeit (keine Latenzwerte = kein Internet) |
| `clients` | Liste der angemeldeten Geräte im Detailfenster eines Clients-Zählers: `{ entity: sensor.wlan_clients, attribute: essid, value: MeinWLAN }` – alle verbundenen Router-Tracker (`device_tracker`), deren Attribut passt, mit Name und „seit“, live aus HA. Für Access Points/Switches `attribute: ap_mac` bzw. `sw_mac` ohne `value`: die Karte nimmt die MAC des Geräts |
| `comfort_temp` | Komfortbereich der Raumtemperatur für den Sollwert-Balken im Raumklima-Fenster, Standard `[20, 24]` (EN 16798-1, Wohnräume in der Heizperiode); z. B. `[17, 20]` fürs Schlafzimmer |

## Kopfwert

Kurzform `sensor.xyz` oder Objekt; für Außenwerte `outdoor: temperature` bzw. `outdoor: humidity` (Quelle wie fürs Schimmelrisiko, nie komfortbewertet) – siehe [Kopfwerte](karten/kopfwerte.md). Objekt-Optionen: `entity`, `attribute`, `name`, `icon`, `target`, `show_target`, `color`, `absolute_humidity`, `lanes`, `lanes_title`, `details`, `tiles`, `controls`, `chart`, `tap_action`, `hold_action`.

## Klima-Kanal

`climate: climate.x` (liest Ist, Soll, Feuchte aus einer Entität) **oder** `current` + optional `target`; optional `actuators` (Stellgrößen, z. B. Ventile): Entität, Liste oder `{ group: [...], display: segments }`; Mitglieder mit Kurzname `{ entity, name: L }`.

## Kreis (Element)

- Entität: `entity`, optional `attribute`, `name`, `icon`, `unit` (Einheit, wenn die Entität keine meldet, z. B. `'%'` für den Duty Cycle eines HmIP-Accesspoints – Anzeige, Achse und Legende), `icon_off` (Symbol im Zustand aus/zu/inaktiv, z. B. `mdi:lightbulb-off-outline`), `image` (Bild statt Symbol im Kreis, z. B. ein Gerätefoto `/local/images/…png`), `image_style` (`photo` wie es ist · `mono` ruhiges Grau · `icon` Umriss des Bildes in der Symbolfarbe – am besten mit freigestelltem PNG; Standard: der Wert der Karte), `pulse` (kupferner Puls, solange das Element arbeitet – bei Saugrobotern und Mährobotern automatisch beim Reinigen/Mähen/Zurückfahren; `pulse: true` für andere aktive Elemente, `false` schaltet ab; Farbe `--arc-working-color`), `details` (weitere Entitäten desselben Geräts fürs Detailfenster – je ein eigener Verlauf, Verbindungen als Uptime – und fürs Abzeichen, z. B. Cloud-Verbindung und Netzwerk-Status eines Accesspoints), `actuators` (Ventile/Stellantriebe des Geräts – im Detailfenster als Öffnungs-Bänder, z. B. alle Kreise eines Fußbodenheizungs-Controllers), `priority` (1–5), `show` (`always` | `active` | `problem`), `states` (je Zustand eigenes Symbol, Text und Farbe, z. B. `standby: { icon: mdi:sleep, name: Schlafmodus, color: neutral }` – gilt auch für die Zeitleiste im Detailfenster), `show_state` (Zustandstext neben dem Icon; Standard: bei Werten mit Einheit sowie bei Rollladen/Vorhang, Schloss, Saugroboter, Alarmanlage, Ventil)
- Kanäle: `channels: [...]`, `tolerance`, `deviation_semantics`, `signals` (z. B. Tür-Sensor)

Aktionen: `tap_action`, `hold_action` – siehe [Editor & Aktionen](editor.md#aktionen).

## Entfernte Optionen

`layout` (nur noch Kreis-Darstellung), `icon_position`, `remember_view`, `flip_animation`, `surface` (v0.4.58; immer Theme-Hintergrund, deckend bei „Transparenz reduzieren“), Element-Gruppen (`group:` als Element; `actuators: { group: […] }` bleibt), Element `flow` (Energiefluss – Kopfwerte mit Farbregel und `lanes` zeigen mehr). Steht eine davon noch in der YAML, zeigt die Karte einen Hinweis.
