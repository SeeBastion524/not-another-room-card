# Header values

The values on top of the card (`header`). The first one is the largest, the others a little smaller next to it.

## Short form and object

```yaml
header:
  - sensor.temperature                # short form
  - entity: climate.living_room       # object
    attribute: current_humidity
    name: Humidity
    icon: mdi:water-percent
```

As an object:

- `entity`, optionally `attribute` (e.g. `current_humidity` of a thermostat)
- `name`, `icon` (`false` hides the icon)
- `target` (setpoint entity, shown small as “Target …” next to it) · `show_target: false`
- `color` – colour rule for the icon (see below)
- `absolute_humidity` – `true` (computed from temperature and humidity) or a sensor; shown as a second line in g/m³ in the detail window
- for the detail window: `lanes` + `lanes_title` (parts as bands), `details` (more history; inner lists share one chart), `tiles` (tiles with value and increase in the range; as an object `{ entity, name, icon, value: range }` the amount in the range is the big number (at most 2 decimals) – e.g. kWh imported today or in the last 24 h; the meter reading below only with `total: true`; `value: energy` computes the kWh in the range from a power sensor (W/kW), e.g. per solar input without its own meter), `controls` (controls, optionally with `when`), `chart: false` (no chart of its own)
- `tap_action`, `hold_action` – see [editor & actions](../editor.md#actions)

## Outdoor values (`outdoor`)

For terraces, balconies or gardens – rooms without their own sensors:

```yaml
header:
  - outdoor: temperature
  - outdoor: humidity
```

The card uses the same outdoor source as for mould risk and airing: the card option `outdoor:` (weather entity or outdoor sensor; with a sensor the humidity is taken from the same device), otherwise the weather entity it finds. If there is none, the value visibly shows as “missing”. Outdoor values are **never** rated against the indoor comfort range: no amber humidity at 95 % in fog, no comfort band in the detail window, and they never count as the room's humidity for dew point or mould. The temperature reads short like the rooms (“6.3°”). Optional: `name`, `icon`, `color`, `tap_action`, `hold_action`.

## Climate channel

`climate: climate.x` (reads current value, setpoint and humidity from one entity) **or** `current` + optional `target`; optional `actuators` (e.g. valves): entity, list or `{ group: [...], display: segments }`; members with a short name `{ entity, name: L }`.

```yaml
header:
  - channels:
      - climate: climate.bathroom
        actuators: sensor.bathroom_valve
  - entity: climate.bathroom
    attribute: current_humidity
    absolute_humidity: true
```

## Colour

A `color` rule colours the **icon** of the header value, the number stays calm – e.g. grid import green as soon as power flows. Same structure as for the [circles](circles.md#colour-rules).

```yaml
- entity: sensor.grid_import
  icon: mdi:transmission-tower-export
  color:
    steps:
      - { from: 0, color: neutral }
      - { from: 1, color: ok }
```

## One detail window for all header values

A tap on a header value opens one shared detail window for the whole header: all values on one time axis with a reading line. If the card has only one header value, the window is named after its device.
