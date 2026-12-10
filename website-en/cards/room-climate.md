# Room climate

As soon as a card knows a room temperature with a setpoint (a climate channel in the header), it rates whether the heating reaches its target and opens the **room-climate window** on a tap.

## Temperature traffic light

Icon and number of the room temperature show a traffic light (reason in the tooltip and in the room-climate window): green up to 0.5 K deviation, amber up to 1 K, red beyond – rated over the recent period (`heating_system`): short outliers (door, sun, shower) stay green; if the heating is correcting and the temperature rises, amber; if it does not rise despite heating, red (“check flow temperature, valve or pump”). A **heating-only** system is only rated where it can do something: warmer than the setpoint with closed valves is no fault, but worth an amber hint from 0.5 K (never red); warmer although it is heating is (valve/heating curve). Too cold without heating is a fault in the heating season, at most amber in the transition period, calm in summer (`season`, `heating_limit`). Systems that can also cool (mode `cool`) are rated in both directions. Heating off (`off`): no traffic light. From 26 °C room temperature amber with tips (shade the room if a curtain/blind is on the card; air now or in the evening/at night; cool if possible).

In addition:

- **Does not reach the setpoint** (`stuck_after`): if, while correcting, the room never holds the setpoint valid at the time (night setback included) for one hour in a row within this period, the traffic light turns red (heating season, cooling) or amber (transition period). Default `24` (hours), `"36h"`, `false` = off. From the HA history, only for rooms that are currently correcting, at most once an hour
- **Window open** (`windows`): if the system heats against an open window, the traffic light shows “window open – heating running!” (amber) instead of “too cold”. If the heating rests while a window is open (often with a lowered setpoint), the deviation is intended: the traffic light stays calm and the room-climate window shows “window open for 4 min – setpoint lowered, heating idle”. After closing, the room has 30 minutes to warm up again without turning amber. Window contacts (device class `window`) on the card count automatically

## Room-climate window

<figure markdown="span">
  ![Room climate: controls](../assets/raumklima-steuerung.webp){ width="320" } ![Room climate: history](../assets/raumklima-verlauf.webp){ width="300" }
  <figcaption>Controls: setpoint ±, comfort range, mode, rating of the control and humidity – below it the curtain as a room-climate element. History: heating phases in the background, valves as bands, relative and absolute humidity.</figcaption>
</figure>

Elements with `room_climate: true` (e.g. a curtain or window) belong to it: controls, history as a timeline and devices; pressing and holding such an element also opens the room climate. If the card has several header values, each of them opens **one shared window “room climate”**: temperature (current/setpoint), humidity (optionally with absolute humidity as a dashed line, right axis in g/m³) and valves on a shared time axis with one reading line.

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

## Humidity, dew point, mould

Humidity against the recommended range of 40–60 % (German Environment Agency), dew point and mould risk. With an outdoor temperature the card estimates the humidity at the coldest spot of the wall (temperature factor by `building`, DIN 4108-2; from 80 % surface humidity mould can grow) and gives an airing hint when the outdoor air is clearly drier. Without an outdoor value: above 60 % raised, from 70 % high.

**Rooms without heating** (cellar, garage – temperature and humidity as plain header values, no climate channel): the card stays calm, because a permanent warning helps nobody there. The room-climate window still shows the estimate, marked “unheated room”, at most amber, and from “raised” with tips: a dehumidifier, air only when the outdoor air is cooler and drier, heat now and then (e.g. a portable heater).

## Air quality (CO₂)

A CO₂ sensor in the header (device class `carbon_dioxide` or a ppm sensor with “co2” in its name), rated by the German Environment Agency: below 1000 ppm green; 1000–2000 ppm advice “air stale – air briefly” (the icon stays calm); above 2000 ppm for more than 15 min amber “air poor – air now” – never red. Airing time by outdoor temperature (below 5 °C 3–5 min, up to 15 °C 10–15 min, otherwise 20–30 min). If the humidity is high at the same time, the advice says so (“CO₂ and humidity high – air the room”). Detail window: axis 0–2000 ppm, amber area from 1000, red line at 2000, explanation line.

## Settings

| Option | Meaning |
|---|---|
| `outdoor` | Weather entity (or outdoor sensor) for outdoor values (mould risk, airing hint, `outdoor:` header values). Without it the card searches by itself (`weather.forecast_home`, otherwise the first weather entity with temperature and humidity); `false` turns it off |
| `building` | Wall quality for the mould estimate at the coldest wall spot: `old` (not refurbished, DIN minimum, temperature factor 0.7) · `standard` (default, walls from about 1995, 0.8) · `insulated` (external insulation from about 10 cm, EnEV/GEG, 0.87). Or directly `surface_factor: 0.85` (0.5–0.95) |
| `season` | Heating season for the temperature traffic light: `auto` (default) · `heating` · `summer`. With `auto` from the running mean of the outdoor temperature over the last 7 days (weight 0.8 per day, EN 16798-1) against the heating limit: below it − 1 K heating season, above it + 1 K summer, in between the transition period |
| `heating_limit` | Heating limit (daily mean outdoors, °C). Default by `building`: `old` 16 · `standard` 15 (VDI 3807/2067) · `insulated` 12 |
| `heating_system` | `radiator` (default) · `floor` (underfloor heating). The traffic light rates the control over a period: radiators 1 h (must rise by at least 0.2 K/h while correcting), underfloor heating 3 h (0.1 K/h) |
| `regulation_window` | Override the period for testing, e.g. `90min` or `2h` |
| `stuck_after` | “Does not reach the setpoint”: if, while correcting, the room never holds the setpoint valid at the time (night setback included) for one hour in a row within this period, the traffic light turns red (heating season, cooling) or amber (transition period). Default `24` (hours), `"36h"`, `false` = off. From the HA history, only for rooms that are currently correcting, at most once an hour |
| `windows` | Window/door contacts of the room; if one is open while the heating runs against it, the traffic light shows “window open – heating running!” (amber) instead of “too cold”. Window contacts (device class `window`) on the card count automatically |
| `comfort_temp` | Comfort range of the room temperature for the setpoint bar in the room-climate window, default `[20, 24]` (EN 16798-1, living rooms in the heating period); e.g. `[17, 20]` for the bedroom |
