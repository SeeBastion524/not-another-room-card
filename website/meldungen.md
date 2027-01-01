---
description: "Jeder Satz, den die Karten sagen können, von A bis Z: was eine gelbe oder rote Meldung bedeutet, nach Bereich sortiert."
translation: "messages/"
---

# Meldungen von A–Z

Jeder Satz, den die Karte sagen kann – nach Bereich, alphabetisch. Diese Seite wird aus den Sprachdateien der Karte erzeugt und ist damit immer auf dem Stand der Karte.

**Farben:** Rot heißt „jetzt“, Gelb „schau mal“, ohne Farbe ist es ein Hinweis, Grau heißt pausiert oder absichtlich aus. Wo „…“ steht, setzt die Karte Name, Dauer oder Wert ein.

**Wo die Meldungen erscheinen:** die wichtigste kurz in der Hinweiszeile unter den Werten; im Detailfenster oben als Banner und vollständig im Reiter **Meldungen**; Geräte-Meldungen auf der **Rückseite** (Tipp auf ⇄) und als kleines Abzeichen am Kreis. Was im ganzen Haus gelb oder rot ist, sammelt die [Incident Card](incident-card.md).

## Was tun?

| Bereich | Was meist hilft |
|---|---|
| Sicherheit | Sofort nachsehen. Der Raum bleibt rot, bis der Melder wieder „frei“ meldet. |
| Heizung | Fenster zu? Bei „steigt nicht“: Vorlauftemperatur, Ventil, Pumpe. Fußbodenheizung ist träge – die Karte wartet länger. |
| Raumklima | Dem Lüft-Hinweis folgen – er rechnet mit der Wassermenge, nicht mit der relativen Feuchte. Bei Schimmelrisiko: Feuchte senken, gleichmäßig heizen. |
| Kühlschrank | Tür prüfen, Temperatur einstellen; kurze Spitzen nach dem Öffnen sind normal. |
| Außenbereich | Amtliche Warnungen (DWD, Meteoalarm) gelten vor den eigenen Grenzen der Karte. |
| Geräte | *getrennt*: Router/WLAN; *nicht erreichbar*: Strom oder Integration; *instabil*: Funk/WLAN-Empfang; Batterie tauschen; Update einspielen. Ist ein Gerät absichtlich aus: auf der Rückseite **Pause**. |
| Farben aus deinen Regeln | Kommen aus deiner Konfiguration (`color`, `states`) – der Text nennt Kreis und Zustand. |

## Alle Meldungen

<!-- GENERATED:messages -->

### Sicherheit – der ganze Raum wird rot

| Text | Schlüssel |
|---|---|
| Gas | `reason.safety.gas` |
| Gefahr | `reason.safety.safety` |
| Kohlenmonoxid | `reason.safety.carbon_monoxide` |
| Rauch | `reason.safety.smoke` |
| Wasser | `reason.safety.moisture` |

### Heizung

| Text | Schlüssel |
|---|---|
| ab … lüften | `reason.regulation.tip_air_from` |
| abends oder nachts lüften | `reason.regulation.tip_air_night` |
| Erreicht den Sollwert seit … h nicht – Heizanlage schon im Sommerbetrieb? · … Regelabweichung | `reason.regulation.stuck_transition` |
| Erreicht den Sollwert seit … h nicht – Heizkurve, Vorlauf oder Ventil prüfen · … Regelabweichung | `reason.regulation.stuck` |
| Fenster offen – die Heizung läuft! · … Regelabweichung | `reason.regulation.window_heating` |
| Fenster seit … offen – der Raum kühlt aus | `reason.regulation.window_long_plain` |
| Fenster seit … offen – der Raum kühlt aus, Stoßlüften … min reicht | `reason.regulation.window_long` |
| Fenster seit … offen – Heizung ruht | `reason.regulation.window_open` |
| Fenster seit … offen – Sollwert abgesenkt, Heizung ruht | `reason.regulation.window_setback` |
| Fenster wieder zu – der Raum wärmt sich auf · … Regelabweichung | `reason.regulation.window_closed` |
| Heizt, aber die Temperatur steigt nicht – Vorlauf, Ventil oder Pumpe prüfen · … Regelabweichung | `reason.regulation.not_reaching` |
| Heizung regelt nach · … Regelabweichung | `reason.regulation.correcting` |
| Hitze (…) | `reason.regulation.heat_crit` |
| jetzt lüften – draußen ist es kühler | `reason.regulation.tip_air_now` |
| Kühlen möglich | `reason.regulation.tip_cool` |
| Kühler als der Sollwert – außerhalb der Heizsaison · … Regelabweichung | `reason.regulation.cold_summer` |
| kühlt | `reason.regulation.tip_cooling` |
| morgen ab … lüften | `reason.regulation.tip_air_tomorrow` |
| Nur kurz daneben, sonst am Sollwert · … Regelabweichung | `reason.regulation.brief` |
| Regelung hält den Sollwert · … Regelabweichung | `reason.regulation.ok` |
| Sollwert abgesenkt – der Raum kühlt langsam ab · … Regelabweichung | `reason.regulation.setback` |
| Sollwert im Zeitraum nie erreicht | `reason.regulation.never_reached` |
| Sollwert zuletzt erreicht … | `reason.regulation.last_reached` |
| tagsüber verschatten | `reason.regulation.tip_shade` |
| Warm (…) | `reason.regulation.heat` |
| Wärmer als der Sollwert – Heizung ruht · … Regelabweichung | `reason.regulation.warm_idle` |
| Zu kalt · … Regelabweichung | `reason.regulation.cold` |
| Zu kalt, die Heizung heizt nicht – Übergangszeit · … Regelabweichung | `reason.regulation.cold_transition` |
| Zu kalt, die Heizung heizt nicht (Heizsaison) · … Regelabweichung | `reason.regulation.cold_idle` |
| Zu warm · … Regelabweichung | `reason.regulation.warm` |
| Zu warm, obwohl geheizt wird – Ventil oder Heizkurve prüfen · … Regelabweichung | `reason.regulation.warm_heating` |

### Raumklima: Feuchte, Schimmel, Luft

| Text | Schlüssel |
|---|---|
| CO₂ … ppm – Luft gut (unter 1000 ppm) | `reason.air.good` |
| CO₂ … ppm – Luft schlecht, lüften | `reason.air.bad_short` |
| CO₂ … ppm – Luft verbraucht, kurz lüften | `reason.air.stale` |
| CO₂ … ppm seit über 15 min – Luft schlecht, jetzt lüften | `reason.air.bad` |
| Fenster seit … offen – Frost draußen, Leitungen schützen | `reason.climate.window_frost` |
| Frostgefahr: … – fällt die Heizung aus? | `reason.climate.frost_heating` |
| Frostgefahr: … – Wasserleitungen können einfrieren | `reason.climate.frost_pipes` |
| Luftfeuchte … % – etwas feucht (über … %), Schimmelrisiko gering | `reason.climate.humidity_high` |
| Luftfeuchte … % – etwas trocken (unter … %) | `reason.climate.humidity_low` |
| Luftfeuchte … % – im Komfortbereich …–… % | `reason.climate.humidity_ok` |
| Luftfeuchte … % – zu feucht (über … %) | `reason.climate.humidity_humid` |
| Luftfeuchte … % – zu trocken (unter … %) | `reason.climate.humidity_dry` |
| Schimmelrisiko erhöht | `reason.climate.mould_raised` |
| Schimmelrisiko gering | `reason.climate.mould_low` |
| Schimmelrisiko hoch | `reason.climate.mould_high` |
| Zu kühl: … – Komfort ab … | `reason.climate.temp_low` |
| Zu warm: … – Komfort bis … | `reason.climate.temp_high` |

### Kühlschrank und Gefrieren

| Text | Schlüssel |
|---|---|
| …: … – hält den Sollwert … nicht (Tür offen oder Kühlung prüfen) | `reason.cold.freezer_not_holding` |
| …: … eingehalten | `reason.cold.freezer_ok` |
| …: im empfohlenen Bereich | `reason.cold.fridge_ok` |
| …: kälter als nötig – … reichen | `reason.cold.freezer_colder_than_needed` |
| …: kälter als nötig – jedes Grad weniger kostet rund … % mehr Strom | `reason.cold.fridge_colder_than_needed` |
| …: Sollwert … – empfohlen … | `reason.cold.freezer_setpoint_high` |
| …: Sollwert … – empfohlen höchstens … | `reason.cold.fridge_setpoint_high` |
| …: wärmer als … | `reason.cold.freezer_too_warm` |
| …: wärmer als empfohlen (max. …) | `reason.cold.fridge_too_warm` |

### Außenbereich

| Text | Schlüssel |
|---|---|
| …… | `reason.weather.warning` |
| Böen bis …… – lose Dinge sichern | `reason.weather.gusts` |
| Frost… bis … – Pflanzen schützen | `reason.weather.frost_tonight` |
| Glätte möglich… – Frost und Niederschlag | `reason.weather.ice` |
| Regen… – Polster rein | `reason.weather.rain_soon` |
| Starkregen bis …/h… | `reason.weather.heavy_rain` |
| Strenger Frost bis …… | `reason.weather.frost_severe` |
| UV-Index … – Sonnenschutz | `reason.weather.uv` |

### Geräte – Rückseite und Abzeichen

| Text | Schlüssel |
|---|---|
| aus – keine Werte, solange das Netz abgeschaltet ist | `reason.device.dormant` |
| Batterie … % | `reason.device.battery_percent` |
| Batterie schwach | `reason.device.battery_low` |
| Dienst nicht erreichbar | `reason.device.service_down_now` |
| Dienst nicht erreichbar seit … | `reason.device.service_down` |
| Entität fehlt | `reason.device.missing` |
| getrennt – nicht im Netzwerk | `reason.device.disconnected` |
| instabil: … kurze Ausfälle in 24 h (… min) | `reason.device.flaky` |
| instabil: 1 kurzer Ausfall in 24 h (… min) | `reason.device.flaky_one` |
| letzte Meldung … | `reason.device.stale` |
| manuell pausiert | `reason.device.paused` |
| meldet ein Problem | `reason.device.problem` |
| nicht erreichbar | `reason.device.unavailable` |
| nicht erreichbar – Gateway … offline | `reason.device.unavailable_via` |
| Update … verfügbar | `reason.device.update_version` |
| Update läuft | `reason.device.updating` |
| Update verfügbar | `reason.device.update` |

### Farben aus deinen Regeln

| Text | Schlüssel |
|---|---|
| … … – …–… … (Farbregel) | `reason.rule.color_range` |
| … … – ab … … (Farbregel) | `reason.rule.color_from` |
| … … – unter … … (Farbregel) | `reason.rule.color_below` |
| … offen | `reason.signal.open` |
| …: … | `reason.signal.on` |
| …: … (Farbregel) | `reason.rule.color_state` |
| …: … über dem Sollwert | `reason.deviation.crit` |
| Funkbudget (Duty Cycle) … % – ab 100 % sendet das Gerät vorübergehend nicht mehr | `reason.duty.warn` |
| Funkbudget (Duty Cycle) … % – aufgebraucht, das Gerät sendet vorübergehend nicht mehr | `reason.duty.crit` |
| gelb | `reason.color.warn` |
| rot | `reason.color.crit` |

### Hinweiszeile unter den Werten (Kurzform)

| Text | Schlüssel |
|---|---|
| … – … tauschen | `line.device.battery_type` |
| … – tauschen | `line.device.battery` |
| … Tagen | `line.days` |
| Böen bis …… | `line.weather.gusts` |
| Fenster offen – Heizung läuft | `line.regulation.window_heating` |
| Fenster schließen – Außenluft wäre hier … % | `line.airing_close` |
| Fenster schließen – Außenluft würde hier kondensieren | `line.airing_close_condense` |
| Fenster seit … offen – Frost draußen | `line.climate.window_frost` |
| Fenster seit … offen – kühlt aus | `line.regulation.window_long` |
| Frostgefahr – Heizung aus? | `line.climate.frost_heating` |
| Frostgefahr – Leitungen schützen | `line.climate.frost_pipes` |
| Getrennt seit … | `line.device.disconnected` |
| Glätte möglich… | `line.weather.ice` |
| Heizt, aber die Temperatur steigt nicht | `line.regulation.not_reaching` |
| Keine neuen Werte seit … – Batterie oder Funk prüfen | `line.device.stale` |
| Luft schlecht – jetzt lüften | `line.air.bad` |
| Lüften hilft – Außenluft wäre hier … % | `line.airing_helps` |
| Nicht erreichbar – Gateway … offline | `line.device.unavailable_via` |
| Nicht erreichbar seit … | `line.device.unavailable` |
| Nicht lüften – Außenluft wäre hier … % | `line.airing_worse` |
| Nicht lüften – Außenluft würde hier kondensieren | `line.airing_worse_condense` |
| Sollwert seit … h nicht erreicht | `line.regulation.stuck_transition` |
| Update … verfügbar | `line.device.update` |
| Update läuft | `line.device.updating` |
| Update läuft – … % | `line.device.updating_pct` |
| Verbindung instabil: … Ausfälle in 24 h | `line.device.flaky` |
| Zu feucht (… %) | `line.climate.humidity_humid` |
| Zu kalt – Heizung heizt nicht | `line.regulation.cold_idle` |
| Zu kalt – Übergangszeit | `line.regulation.cold_transition` |
| Zu trocken (… %) | `line.climate.humidity_dry` |
| Zu warm, obwohl geheizt wird | `line.regulation.warm_heating` |

### Im Raumklima-Fenster

| Text | Schlüssel |
|---|---|
| (… min Stoßlüften) | `air.minutes` |
| an kalten Wandstellen ~… % | `climate.at_walls` |
| Bundesinstitut für Risikobewertung: Kühlschrank max. … (besser unter …); Gefrierfach …. Verbraucherzentrale: jedes Grad kälter ≈ … % mehr Strom. Bewertet wird die Ist-Temperatur. | `cold.explain` |
| CO₂ (Luftqualität) | `air.title` |
| CO₂ und Feuchte hoch – lüften | `air.advice_humid` |
| CO₂ zeigt, wie verbraucht die Luft ist (Umweltbundesamt): unter … ppm unbedenklich, …–… ppm auffällig – lüften, über … ppm inakzeptabel – jetzt lüften. | `air.hint` |
| Draußen … und … % – bei … im Raum wären das … %, mehr als jetzt (… %). | `climate.airing_more` |
| Draußen … und … % – bei … im Raum wären das … %, weniger als jetzt (… %). | `climate.airing_less` |
| Draußen … und … % – bei … im Raum wären das über 100 %, die Feuchte würde sich niederschlagen. | `climate.airing_condense` |
| draußen nicht kälter – Bewertung nach Raumluft | `climate.walls_not_colder` |
| Empfehlung: Kühlschrank höchstens …, besser unter … · Gefrieren … | `cold.recommendation` |
| empfohlen … … … | `cold.band` |
| Entscheidend ist die Wassermenge: draußen … g/m³, drinnen … g/m³. | `climate.airing_water` |
| Fenster offen – die Feuchte sinkt, draußen ist die Luft trockener | `climate.airing_open` |
| Fenster schließen – draußen ist die Luft feuchter, sie würde sich an den kalten Wänden niederschlagen | `climate.airing_close` |
| Hilft: Luftentfeuchter · lüften nur, wenn es draußen kühler und trockener ist · zeitweise heizen, z. B. mobiler Heizlüfter (kostet Strom) | `climate.unheated_tips` |
| inakzeptabel über … ppm | `air.legend_bad` |
| Jetzt lüften | `airing.now` |
| Jetzt lüften – bis … | `airing.now_until` |
| Komfort …–… % | `climate.comfort_band` |
| kühlste Stunde draußen …, drinnen … | `airing.detail` |
| Luft schlecht – jetzt lüften | `air.advice_bad` |
| Luft verbraucht – kurz lüften | `air.advice_stale` |
| Lüften ab … | `airing.from` |
| lüften ab … ppm | `air.legend_stale` |
| Lüften morgen ab … | `airing.from_tomorrow` |
| Lüften senkt die Feuchte – draußen ist die Luft trockener | `climate.airing_helps` |
| Lüften trocknet weiter aus – kurz stoßlüften | `climate.airing_dries` |
| Nicht lüften – draußen ist die Luft feuchter, sie würde sich an den kalten Wänden niederschlagen | `climate.airing_worse` |
| Ohne Außentemperatur aus der Raumluft geschätzt: über 60 % erhöht, ab 70 % hoch. | `climate.explain_room` |
| Schätzung für die kälteste Wandstelle (Temperaturfaktor …, DIN 4108-2) bei … außen (…). Ab 80 % Oberflächenfeuchte kann Schimmel wachsen. | `climate.explain_outdoor` |
| Taupunkt … | `climate.dew_point` |
| unbeheizter Raum | `climate.unheated` |

### Incident Card

| Text | Schlüssel |
|---|---|
| … Dinge brauchen dich | `incident.need` |
| … Entitäten ohne Verlauf | `incident.unrecorded` |
| … Geräte gleichzeitig nicht erreichbar | `incident.together` |
| … Geräte instabil | `incident.unstable` |
| … instabil · … kurze Ausfälle in 24 h | `incident.device.flaky` |
| … nicht erreichbar | `incident.device.unavailable` |
| … nicht im Netzwerk | `incident.device.disconnected` |
| … offline | `incident.gateway` |
| …: keine neuen Werte | `incident.device.stale` |
| 1 Ding braucht dich | `incident.need_one` |
| 1 Entität ohne Verlauf | `incident.unrecorded_one` |
| Alles ruhig | `incident.quiet` |
| Auf dem Dashboard ist keine „Not Another Room Card“ und keine „Not Another Device Card“. Ein anderes Dashboard nennt „dashboard:“. | `incident.no_cards` |
| Dashboard „…“ gibt es nicht oder es ist für dich nicht freigegeben. | `incident.dashboard_missing` |
| Daten gibt es ab … – Home Assistant bewahrt den Verlauf nur so lange auf. | `incident.known_from` |
| Dauerhaft | `incident.lasting` |
| Der Verlauf ließ sich nicht laden – die Karte versucht es gleich noch einmal. | `incident.failed` |
| Die Karte „…“ hat einen Fehler in ihrer Konfiguration und zählt nicht mit. | `incident.broken` |
| Die Karte „…“ ließ sich nicht auswerten, es können Meldungen fehlen. Bitte als Fehler melden. | `incident.failing` |
| Dieses Dashboard erzeugt seine Karten automatisch, sie lassen sich nicht auslesen. Ein anderes Dashboard nennt „dashboard:“. | `incident.generated` |
| Einen Moment … | `incident.wait` |
| Fenster offen – Frost draußen | `incident.climate.window_frost` |
| Fenster zu lange offen – kühlt aus | `incident.regulation.window_long` |
| Keine Daten | `incident.no_data` |
| Keine Karte heißt „…“. Es gibt: …. | `incident.unknown_card` |
| Keine Karten gefunden | `incident.nothing_to_ask` |
| Nichts Neues | `incident.no_news` |


<!-- /GENERATED -->
