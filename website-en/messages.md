---
description: "Every sentence the cards can say, from A to Z: what a yellow or red message means, sorted by area."
translation: "meldungen/"
---

# Messages from A to Z

Every sentence the card can say – by area, in alphabetical order. This page is generated from the card's dictionaries, so it always matches the card.

**Colours:** red means “now”, yellow “have a look”, no colour is a hint, grey means paused or off on purpose. Where “…” stands, the card fills in a name, a duration or a value.

**Where messages appear:** the most important one in short in the hint line under the values; in the detail window as a banner on top and in full on the **Messages** tab; device messages on the **back side** (tap ⇄) and as a small badge on the circle. What is yellow or red in the whole house is collected by the [Incident Card](incident-card.md).

## What to do?

| Area | What usually helps |
|---|---|
| Safety | Check at once. The room stays red until the detector reports “clear” again. |
| Heating | Window closed? With “not rising”: supply temperature, valve, pump. Underfloor heating is slow – the card waits longer. |
| Room climate | Follow the airing hint – it counts the amount of water, not relative humidity. With mould risk: lower the humidity, heat evenly. |
| Fridge | Check the door, set the temperature; short peaks after opening are normal. |
| Outdoors | Official warnings (DWD, Meteoalarm) come before the card's own limits. |
| Devices | *disconnected*: router/Wi-Fi; *unavailable*: power or integration; *unstable*: radio/Wi-Fi reception; replace the battery; install the update. If a device is off on purpose: **Pause** on the back side. |
| Colours from your rules | They come from your configuration (`color`, `states`) – the text names the circle and the state. |

## All messages

<!-- GENERATED:messages -->

### Safety – the whole room turns red

| Text | Key |
|---|---|
| Carbon monoxide | `reason.safety.carbon_monoxide` |
| Danger | `reason.safety.safety` |
| Gas | `reason.safety.gas` |
| Smoke | `reason.safety.smoke` |
| Water | `reason.safety.moisture` |

### Heating

| Text | Key |
|---|---|
| air from … | `reason.regulation.tip_air_from` |
| air in the evening or at night | `reason.regulation.tip_air_night` |
| air now – it is cooler outside | `reason.regulation.tip_air_now` |
| air tomorrow from … | `reason.regulation.tip_air_tomorrow` |
| Controller holds the setpoint · … deviation | `reason.regulation.ok` |
| Cooler than the setpoint – outside the heating season · … deviation | `reason.regulation.cold_summer` |
| cooling | `reason.regulation.tip_cooling` |
| cooling available | `reason.regulation.tip_cool` |
| Heating is catching up · … deviation | `reason.regulation.correcting` |
| Heating, but the temperature does not rise – check supply temperature, valve or pump · … deviation | `reason.regulation.not_reaching` |
| Hot (…) | `reason.regulation.heat_crit` |
| Only briefly off, otherwise at the setpoint · … deviation | `reason.regulation.brief` |
| setpoint last reached … | `reason.regulation.last_reached` |
| Setpoint lowered – the room cools down slowly · … deviation | `reason.regulation.setback` |
| setpoint never reached in this period | `reason.regulation.never_reached` |
| Setpoint not reached for … h – check heating curve, supply temperature or valve · … deviation | `reason.regulation.stuck` |
| Setpoint not reached for … h – heating plant already in summer mode? · … deviation | `reason.regulation.stuck_transition` |
| shade during the day | `reason.regulation.tip_shade` |
| Too cold · … deviation | `reason.regulation.cold` |
| Too cold, the heating does not heat – transition time · … deviation | `reason.regulation.cold_transition` |
| Too cold, the heating does not heat (heating season) · … deviation | `reason.regulation.cold_idle` |
| Too warm · … deviation | `reason.regulation.warm` |
| Too warm although heating – check valve or heating curve · … deviation | `reason.regulation.warm_heating` |
| Warm (…) | `reason.regulation.heat` |
| Warmer than the setpoint – heating idle · … deviation | `reason.regulation.warm_idle` |
| Window closed again – the room is warming up · … deviation | `reason.regulation.window_closed` |
| Window open – the heating is running! · … deviation | `reason.regulation.window_heating` |
| Window open for … – heating idle | `reason.regulation.window_open` |
| Window open for … – setpoint lowered, heating idle | `reason.regulation.window_setback` |
| Window open for … – the room is cooling down | `reason.regulation.window_long_plain` |
| Window open for … – the room is cooling down, … min of shock ventilation is enough | `reason.regulation.window_long` |

### Room climate: humidity, mould, air

| Text | Key |
|---|---|
| CO₂ … ppm – air good (below 1000 ppm) | `reason.air.good` |
| CO₂ … ppm – bad air, air the room | `reason.air.bad_short` |
| CO₂ … ppm – stale air, air the room briefly | `reason.air.stale` |
| CO₂ … ppm for over 15 min – bad air, air the room now | `reason.air.bad` |
| Frost risk: … – has the heating failed? | `reason.climate.frost_heating` |
| Frost risk: … – water pipes can freeze | `reason.climate.frost_pipes` |
| Humidity … % – a little dry (below … %) | `reason.climate.humidity_low` |
| Humidity … % – a little humid (above … %), low mould risk | `reason.climate.humidity_high` |
| Humidity … % – too dry (below … %) | `reason.climate.humidity_dry` |
| Humidity … % – too humid (above … %) | `reason.climate.humidity_humid` |
| Humidity … % – within the comfort range …–… % | `reason.climate.humidity_ok` |
| mould risk high | `reason.climate.mould_high` |
| mould risk low | `reason.climate.mould_low` |
| mould risk raised | `reason.climate.mould_raised` |
| Too cool: … – comfort from … | `reason.climate.temp_low` |
| Too warm: … – comfort up to … | `reason.climate.temp_high` |
| Window open for … – frost outside, protect the pipes | `reason.climate.window_frost` |

### Fridge and freezer

| Text | Key |
|---|---|
| …: … – not holding its setpoint … (door open or check the cooling) | `reason.cold.freezer_not_holding` |
| …: … kept | `reason.cold.freezer_ok` |
| …: colder than needed – … is enough | `reason.cold.freezer_colder_than_needed` |
| …: colder than needed – each degree costs about … % more power | `reason.cold.fridge_colder_than_needed` |
| …: setpoint … – … recommended | `reason.cold.freezer_setpoint_high` |
| …: setpoint … – at most … recommended | `reason.cold.fridge_setpoint_high` |
| …: warmer than … | `reason.cold.freezer_too_warm` |
| …: warmer than recommended (max. …) | `reason.cold.fridge_too_warm` |
| …: within the recommended range | `reason.cold.fridge_ok` |

### Outdoors

| Text | Key |
|---|---|
| …… | `reason.weather.warning` |
| Frost… down to … – protect plants | `reason.weather.frost_tonight` |
| Gusts up to …… – secure loose items | `reason.weather.gusts` |
| Heavy rain up to …/h… | `reason.weather.heavy_rain` |
| Ice possible… – frost and precipitation | `reason.weather.ice` |
| Rain… – bring the cushions in | `reason.weather.rain_soon` |
| Severe frost down to …… | `reason.weather.frost_severe` |
| UV index … – sun protection | `reason.weather.uv` |

### Devices – back side and badges

| Text | Key |
|---|---|
| battery … % | `reason.device.battery_percent` |
| battery low | `reason.device.battery_low` |
| disconnected – not on the network | `reason.device.disconnected` |
| entity missing | `reason.device.missing` |
| last report … | `reason.device.stale` |
| off – no values while the network is switched off | `reason.device.dormant` |
| paused manually | `reason.device.paused` |
| reports a problem | `reason.device.problem` |
| Service unreachable | `reason.device.service_down_now` |
| Service unreachable since … | `reason.device.service_down` |
| unavailable | `reason.device.unavailable` |
| unavailable – gateway … offline | `reason.device.unavailable_via` |
| unstable: … short outages in 24 h (… min) | `reason.device.flaky` |
| unstable: 1 short outage in 24 h (… min) | `reason.device.flaky_one` |
| update … available | `reason.device.update_version` |
| update available | `reason.device.update` |
| Updating | `reason.device.updating` |

### Colours from your rules

| Text | Key |
|---|---|
| … … – … at …–… (colour rule) | `reason.rule.color_range` |
| … … – … below … (colour rule) | `reason.rule.color_below` |
| … … – … from … (colour rule) | `reason.rule.color_from` |
| … open | `reason.signal.open` |
| …: … | `reason.signal.on` |
| …: … (colour rule) | `reason.rule.color_state` |
| …: … above the setpoint | `reason.deviation.crit` |
| Radio budget (duty cycle) … % – at 100 % the device stops sending for a while | `reason.duty.warn` |
| Radio budget (duty cycle) … % – used up, the device stops sending for a while | `reason.duty.crit` |
| red | `reason.color.crit` |
| yellow | `reason.color.warn` |

### Hint line under the values (short form)

| Text | Key |
|---|---|
| … – replace | `line.device.battery` |
| … – replace … | `line.device.battery_type` |
| … days | `line.days` |
| Airing helps – outside air would be … % in here | `line.airing_helps` |
| Bad air – air the room now | `line.air.bad` |
| Close the window – outside air would be … % in here | `line.airing_close` |
| Close the window – outside air would condense in here | `line.airing_close_condense` |
| Connection unstable: … outages in 24 h | `line.device.flaky` |
| Disconnected for … | `line.device.disconnected` |
| Do not air – outside air would be … % in here | `line.airing_worse` |
| Do not air – outside air would condense in here | `line.airing_worse_condense` |
| Frost risk – heating off? | `line.climate.frost_heating` |
| Frost risk – protect the pipes | `line.climate.frost_pipes` |
| Gusts up to …… | `line.weather.gusts` |
| Heating, but the temperature is not rising | `line.regulation.not_reaching` |
| Ice possible… | `line.weather.ice` |
| No new values for … – check battery or radio | `line.device.stale` |
| Setpoint not reached for … h | `line.regulation.stuck_transition` |
| Too cold – heating is off | `line.regulation.cold_idle` |
| Too cold – transition season | `line.regulation.cold_transition` |
| Too dry (… %) | `line.climate.humidity_dry` |
| Too humid (… %) | `line.climate.humidity_humid` |
| Too warm although heating | `line.regulation.warm_heating` |
| Unreachable – gateway … offline | `line.device.unavailable_via` |
| Unreachable for … | `line.device.unavailable` |
| Update … available | `line.device.update` |
| Updating | `line.device.updating` |
| Updating – … % | `line.device.updating_pct` |
| Window open – heating is on | `line.regulation.window_heating` |
| Window open for … – cooling down | `line.regulation.window_long` |
| Window open for … – frost outside | `line.climate.window_frost` |

### In the climate window

| Text | Key |
|---|---|
| (… min, windows wide open) | `air.minutes` |
| Air from … | `airing.from` |
| air from … ppm | `air.legend_stale` |
| Air now | `airing.now` |
| Air now – until … | `airing.now_until` |
| Air tomorrow from … | `airing.from_tomorrow` |
| Airing dries the air further – keep it short | `climate.airing_dries` |
| Airing lowers the humidity – the outside air is drier | `climate.airing_helps` |
| at cold wall spots ~… % | `climate.at_walls` |
| Bad air – air now | `air.advice_bad` |
| Close the window – the outside air holds more water, it would condense on the cold walls | `climate.airing_close` |
| CO₂ (air quality) | `air.title` |
| CO₂ and humidity high – air the room | `air.advice_humid` |
| CO₂ shows how stale the air is (German Environment Agency): below … ppm fine, …–… ppm conspicuous – air the room, above … ppm unacceptable – air now. | `air.hint` |
| comfort …–… % | `climate.comfort_band` |
| coolest hour outside …, inside … | `airing.detail` |
| dew point … | `climate.dew_point` |
| Do not air – the outside air holds more water, it would condense on the cold walls | `climate.airing_worse` |
| Estimate for the coldest wall spot (temperature factor …, DIN 4108-2) at … outside (…). Mould can grow from 80 % surface humidity. | `climate.explain_outdoor` |
| German Federal Institute for Risk Assessment: fridge max. … (better below …); freezer …. Consumer advice centre: each degree colder ≈ … % more power. Rated on the actual temperature. | `cold.explain` |
| Helps: a dehumidifier · air only when it is cooler and drier outside · heat now and then, e.g. a portable heater (costs power) | `climate.unheated_tips` |
| not colder outside – rated by room air | `climate.walls_not_colder` |
| Outside … and … % – at … in the room that would be … %, less than now (… %). | `climate.airing_less` |
| Outside … and … % – at … in the room that would be … %, more than now (… %). | `climate.airing_more` |
| Outside … and … % – at … in the room that would be over 100 %, the moisture would condense. | `climate.airing_condense` |
| recommended … … … | `cold.band` |
| Recommended: fridge at most …, better below … · freezer … | `cold.recommendation` |
| Stale air – air briefly | `air.advice_stale` |
| unacceptable above … ppm | `air.legend_bad` |
| unheated room | `climate.unheated` |
| What counts is the amount of water: … g/m³ outside, … g/m³ inside. | `climate.airing_water` |
| Window open – the humidity is falling, the outside air is drier | `climate.airing_open` |
| Without an outdoor temperature, estimated from the room air: above 60 % raised, from 70 % high. | `climate.explain_room` |

### Incident Card

| Text | Key |
|---|---|
| … devices unreachable at once | `incident.together` |
| … devices unstable | `incident.unstable` |
| … entities without history | `incident.unrecorded` |
| … not on the network | `incident.device.disconnected` |
| … offline | `incident.gateway` |
| … things need you | `incident.need` |
| … unreachable | `incident.device.unavailable` |
| … unstable · … short outages in 24 h | `incident.device.flaky` |
| …: no new values | `incident.device.stale` |
| 1 entity without history | `incident.unrecorded_one` |
| 1 thing needs you | `incident.need_one` |
| All quiet | `incident.quiet` |
| Lasting | `incident.lasting` |
| No card is called "…". There are: …. | `incident.unknown_card` |
| No cards found | `incident.nothing_to_ask` |
| No data | `incident.no_data` |
| Nothing new | `incident.no_news` |
| One moment … | `incident.wait` |
| The card “…” could not be evaluated, incidents may be missing. Please report this as a bug. | `incident.failing` |
| The card "…" has an error in its configuration and is left out. | `incident.broken` |
| The history could not be loaded – the card will try again shortly. | `incident.failed` |
| There is data from … on – Home Assistant keeps the history only that long. | `incident.known_from` |
| There is no dashboard "…", or you may not open it. | `incident.dashboard_missing` |
| There is no Not Another Room Card and no Not Another Device Card on this dashboard. Name another one with "dashboard:". | `incident.no_cards` |
| This dashboard creates its cards automatically, they cannot be read. Name another one with "dashboard:". | `incident.generated` |
| Window open – frost outside | `incident.climate.window_frost` |
| Window open too long – cooling down | `incident.regulation.window_long` |


<!-- /GENERATED -->
