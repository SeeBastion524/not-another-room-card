---
description: "Does the heating reach its target? Temperature rating, mould risk, dew point and airing tips in the room climate window of the Room Card."
translation: "karten/raumklima/"
---

# Room climate

As soon as a card knows a room temperature with a setpoint (a climate channel in the header), it rates whether the heating reaches its target and opens the **room-climate window** on a tap.

## Temperature traffic light

Icon and number of the room temperature show a traffic light (reason in the tooltip and in the room-climate window): green up to 0.5 K deviation, amber up to 1 K, red beyond – rated over the recent period (`heating_system`): short outliers (door, sun, shower) stay green; if the heating is correcting and the temperature rises, amber; if it does not rise despite heating, red (“check flow temperature, valve or pump”). A **heating-only** system is only rated where it can do something: warmer than the setpoint with closed valves is no fault, but worth an amber hint from 0.5 K (never red); warmer although it is heating is (valve/heating curve). Too cold without heating is a fault in the heating season, at most amber in the transition period, calm in summer (`season`, `heating_limit`). Systems that can also cool (mode `cool`) are rated in both directions. Heating off (`off`): no traffic light. From 26 °C room temperature amber with tips (shade the room if a curtain/blind is on the card; air now or in the evening/at night; cool if possible).

In addition:

- **Does not reach the setpoint** (`stuck_after`): if, while correcting, the room never holds the setpoint valid at the time (night setback included) for one hour in a row within this period, the traffic light turns red (heating season, cooling) or amber (transition period). Default `24` (hours), `"36h"`, `false` = off. From the HA history, only for rooms that are currently correcting, at most once an hour
- **Window open** (`windows`): if the system heats against an open window, the traffic light shows “window open – heating running!” (amber) instead of “too cold”. If the heating rests while a window is open (often with a lowered setpoint), the deviation is intended: the traffic light stays calm and the room-climate window shows “window open for 4 min – setpoint lowered, heating idle”. After closing, the room has 30 minutes to warm up again without turning amber. Window contacts (device class `window`) on the card count automatically · In the room-climate history every window contact shows as a timeline (open/closed); door contacts (`door`, `garage_door`) do not

## Room-climate window

<figure markdown="span">
  ![Room climate: controls](../assets/raumklima-steuerung-en.webp){ width="330" } ![Room climate: history](../assets/raumklima-verlauf-en.webp){ width="330" }
  <figcaption>Controls: setpoint ±, comfort range, mode, rating of the control and humidity. History: heating phases in the background, valves as bands, relative and absolute humidity, curtain and window as timelines.</figcaption>
</figure>

Elements with `room_climate: true` (e.g. a curtain or window) also appear as a timeline in the room-climate history – so you see how they affect temperature and humidity. You control them in their own window, opened by a tap on the circle; messages about their device are there, too. If the card has several header values, each of them opens **one shared window “room climate”**: temperature (current/setpoint), humidity (optionally with absolute humidity as a dashed line, right axis in g/m³) and valves on a shared time axis with one reading line.

```yaml
header:
  - channels:
      - climate: climate.bathroom
        actuators: sensor.bathroom_valve
  - entity: climate.bathroom
    attribute: current_humidity
    absolute_humidity: true
```

**Setpoint:** plus/minus change it by one step of the thermostat (usually 0.5 K); it is sent 1 s after the last tap – three times plus is one command. In between a bar for display only (it does not react to swiping, scrolling changes nothing): green the comfort range (`comfort_temp`), fading softly into amber, a line for the setpoint, a dot for the current temperature; scale 15–28 °C, wider if needed.

**Window open – setpoint locked:** while a window of the room is open (window contact on the card or under `windows`), plus and minus are locked, all year round. Some systems then only show a temporary low setpoint (Homematic IP: 12 °C); an accidental tap would make it the permanent one. A tap on the **lock** beside the note unlocks the buttons until you close the window or the detail window – the change is then permanent. Fridges and freezers are not affected, and a contact that cannot be reached does not lock. The card does not stop changes made in Home Assistant itself, by voice or by automations.

## Humidity, dew point, mould

Humidity against the recommended range of 40–60 % (German Environment Agency), dew point and mould risk. On the card only “Mould risk low/raised/high” shows below the values; the dew point is in the hint box of the room-climate window. With an outdoor temperature the card estimates the humidity at the coldest spot of the wall (temperature factor by `building`, DIN 4108-2; from 80 % surface humidity mould can grow) and says whether airing helps – counted with the amount of water: the outdoor air, warmed to room temperature, would have a certain relative humidity in the room. If that is at least 5 percentage points below the current one, it says “Airing helps – outside air would be 48 % in here”; if it is at least 3 above, “Do not air – outside air would be 84 % in here”; in between the card stays quiet. With the window open it says “the humidity is falling” or “close the window” accordingly. The room-climate window shows the sum (amount of water outside and inside in g/m³). Without an outdoor value: above 60 % raised, from 70 % high.

**Summer – airing advice.** In summer (`season: summer` or automatically) the line under the header values shows when airing is worth it instead of the mould risk: “Air now – until 7 AM”, “Air from 10 PM”, “Air tomorrow from 5 AM”. It is based on the hourly forecast of the weather entity (`outdoor` or found automatically) for the next 24 hours: an hour is worth it when it is at least 5 K cooler outside than in the room – only the temperature counts. Without such a window the line stays empty. The room-climate window adds the coolest hour outside and the room temperature. Needs a weather entity with an hourly forecast; with a plain outdoor sensor there is no advice. Open windows raise no warning in summer.

**Summer – pollen.** With `pollen` the kinds with the highest level appear on the right of the same line – only from “medium” on (amber), red at “high”, with icon and short name. Below that the card stays quiet. Pollen are facts, not advice: everyone judges them for their own allergies.

**Rooms without heating** (cellar, garage – temperature and humidity as plain header values, no climate channel): icon and values stay calm; the hint line names the mould risk and whether airing helps (at most yellow). The room-climate window shows the estimate marked “unheated room”, and from “raised” with tips: a dehumidifier, air only when the outdoor air is cooler and drier, heat now and then (e.g. a portable heater).

<figure markdown="span">
  ![Messages: window open – the humidity is falling, with the calculation](../assets/fenster-meldungen-en.webp){ width="380" }
  <figcaption>The “Messages” tab does the maths: why airing helps right now.</figcaption>
</figure>

## Air quality (CO₂)

A CO₂ sensor in the header (device class `carbon_dioxide` or a ppm sensor with “co2” in its name), rated by the German Environment Agency: below 1000 ppm green; 1000–2000 ppm advice “air stale – air briefly” (the icon stays calm); above 2000 ppm for more than 15 min amber “air poor – air now” – never red. Airing time by outdoor temperature (below 5 °C 3–5 min, up to 15 °C 10–15 min, otherwise 20–30 min). If the humidity is high at the same time, the advice says so (“CO₂ and humidity high – air the room”). Detail window: axis 0–2000 ppm, amber area from 1000, red line at 2000, explanation line.

## Settings

| Option | Meaning |
|---|---|
| `outdoor` | Weather entity (or outdoor sensor) for outdoor values (mould risk, airing hint, `outdoor:` header values). Without it the card searches by itself (`weather.forecast_home`, otherwise the first weather entity with temperature and humidity); `false` turns it off |
| `building` | Wall quality for the mould estimate at the coldest wall spot: `old` (not refurbished, DIN minimum, temperature factor 0.7) · `standard` (default, walls from about 1995, 0.8) · `insulated` (external insulation from about 10 cm, EnEV/GEG, 0.87). Or directly `surface_factor: 0.85` (0.5–0.95) |
| `season` | Heating season for the temperature traffic light: `auto` (default) · `heating` · `summer`. With `auto` from the running mean of the outdoor temperature over the last 7 days (weight 0.8 per day, EN 16798-1) against the heating limit: below it − 1 K heating season, above it + 1 K summer, in between the transition period |
| `hints` | What the line under the header values may show, as a list: `mould` (mould risk) · `airing` (airing advice in summer) · `pollen` (pollen in summer) · `air` (air quality: CO₂/humidity – air the room). Default: all; `hints: []` = no line. A hint only appears when there is data for it |
| `pollen` | pollen sensors, one per kind (e.g. DWD Pollenflug) – as entity id or `{ entity, name, icon }`. In summer the hint line shows the kinds with the highest level of the next 24 h (the higher of today = state and tomorrow = attribute `state_tomorrow`), only from “medium” on: amber from 2, red at 3. Short name from the display names (words shared at the start and end are dropped), icon from HA, else `mdi:flower-pollen`. Never affects the room status |
| `pollen_levels` | levels for amber and red, default `[2, 3]` (DWD scale 0–3) |
| `heating_limit` | Heating limit (daily mean outdoors, °C). Default by `building`: `old` 16 · `standard` 15 (VDI 3807/2067) · `insulated` 12 |
| `heating_system` | `radiator` (default) · `floor` (underfloor heating). The traffic light rates the control over a period: radiators 1 h (must rise by at least 0.2 K/h while correcting), underfloor heating 3 h (0.1 K/h) |
| `regulation_window` | Override the period for testing, e.g. `90min` or `2h` |
| `stuck_after` | “Does not reach the setpoint”: if, while correcting, the room never holds the setpoint valid at the time (night setback included) for one hour in a row within this period, the traffic light turns red (heating season, cooling) or amber (transition period). Default `24` (hours), `"36h"`, `false` = off. From the HA history, only for rooms that are currently correcting, at most once an hour |
| `windows` | Window/door contacts of the room; if one is open while the heating runs against it, the traffic light shows “window open – heating running!” (amber) instead of “too cold”. Window contacts (device class `window`) on the card count automatically · In the room-climate history every window contact shows as a timeline (open/closed); door contacts (`door`, `garage_door`) do not |
| `comfort_temp` | Comfort range of the room temperature for the setpoint bar in the room-climate window, default `[20, 24]` (EN 16798-1, living rooms in the heating period); e.g. `[17, 20]` for the bedroom |
