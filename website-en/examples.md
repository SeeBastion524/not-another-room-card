# Examples

Every example is a complete card: copy it into a manual card, replace the entity IDs with your own, done. The IDs are made up (`sensor.living_room_…`), the structure comes from real cards.

Principle: **the card only shows what is configured** – everything else (device health, uptime, room-climate rating, fault hints) follows from that without extra options.

The same for all cards and therefore left out of the examples: `shape: halo` (round background without a frame) – a matter of taste.

---

## 1. Room with radiators

Temperature with setpoint and valves, humidity, window, light and curtain. A tap on the temperature opens the room-climate window (setpoint ±, comfort range, dew point, mould risk, airing hint).

```yaml
type: custom:not-another-room-card
area: living_room                # name and icon from the area
outdoor: sensor.outdoor_temperature
building: standard               # old | standard | insulated – for mould risk and heating limit
header:
  - channels:
      - climate: climate.living_room
        actuators:               # valves: traffic light "heating / not rising" and bands in the history
          group:
            - entity: sensor.living_room_valve_left
              name: L
            - entity: sensor.living_room_valve_right
              name: R
  - entity: climate.living_room
    attribute: current_humidity
    absolute_humidity: true      # also g/m³ in the history
elements:
  - entity: light.living_room_ceiling
    icon_off: mdi:ceiling-light-outline
  - entity: cover.living_room_curtain
    room_climate: true           # also appears in the room-climate window
  - entity: binary_sensor.living_room_window
    show: active                 # only visible while open
```

If the window is open while the heating is correcting, the card says “window open – heating running!” instead of “too cold”. Window contacts on the card count automatically; others via `windows: [...]`.

## 2. Room with underfloor heating

Underfloor heating reacts slowly – the card waits longer before it reports. A cooler bedroom: its own comfort range.

<figure markdown="span">
  ![Room climate with three heating circuits as bands](assets/raumklima-verlauf.webp){ width="320" }
  <figcaption>Three heating circuits as bands, heating phases in the background.</figcaption>
</figure>

```yaml
type: custom:not-another-room-card
area: bedroom
heating_system: floor            # longer time window for "not rising"
comfort_temp: [17, 20]           # green range on the setpoint bar
header:
  - channels:
      - climate: climate.bedroom
        actuators: sensor.ufh_circuit_bedroom
  - entity: sensor.bedroom_humidity
elements:
  - binary_sensor.bedroom_window
  - entity: sensor.bedroom_co2   # hint above 1000 ppm, amber above 2000 ppm for more than 15 min
```

The underfloor-heating controller itself (all circuits at a glance) fits well as an element on a utility card:

```yaml
  - entity: binary_sensor.ufh_controller_connection
    name: UFH
    actuators:
      - sensor.ufh_circuit_living_room
      - sensor.ufh_circuit_kitchen
      - sensor.ufh_circuit_bedroom
```

## 3. Room without heating (cellar, garage)

Measurements and safety only. Smoke, water and gas detectors need no option: if one triggers, the card turns red and shows a banner on top. The mould risk only shows in the room-climate window (tap on the temperature), with tips for unheated rooms – the card itself stays calm.

```yaml
type: custom:not-another-room-card
name: Cellar
icon: mdi:stairs-down
header:
  - sensor.cellar_temperature
  - sensor.cellar_humidity
elements:
  - binary_sensor.cellar_smoke_detector
  - binary_sensor.cellar_water_leak
  - entity: binary_sensor.cellar_door
    show: active
```

## 4. Kitchen with fridge and appliances

<figure markdown="span">
  ![Kitchen with a fridge circle](assets/kueche.webp){ width="260" } ![Fridge: history](assets/kuehlschrank-verlauf.webp){ width="340" }
  <figcaption>Fridge and freezer as one circle; in the history with the recommended range.</figcaption>
</figure>

Fridge and freezer as one circle with two channels; `limit` means: above the setpoint is bad, below does not matter.

```yaml
type: custom:not-another-room-card
area: kitchen
header:
  - sensor.kitchen_temperature
  - sensor.kitchen_humidity
elements:
  - name: Fridge
    channels:
      - climate: climate.fridge
      - climate: climate.freezer
    deviation_semantics: limit
    tolerance: 1
    signals: [binary_sensor.fridge_door]        # open door = problem
  - entity: sensor.dishwasher_status
    show: active
  - entity: media_player.kitchen                # title and cover during playback
```

## 5. Network: gateway

Device Card: one device, name, model and firmware from HA. `uptime` adds an “Internet” history – no latency values means no internet.

<figure markdown="span">
  ![Gateway, switch and access points](assets/netzwerk-details.webp)
  <figcaption>Gateway with latencies, switch and access points with clients.</figcaption>
</figure>

```yaml
type: custom:not-another-device-card
entity: sensor.gateway_cpu_utilization
image: /local/images/gateway.png
info: [model, firmware]
uptime:
  - entity: sensor.gateway_wan_latency
    name: Internet
header:
  - entity: sensor.gateway_rx
    name: Download
  - entity: sensor.gateway_tx
    name: Upload
elements:
  - entity: sensor.gateway_clients
    name: Clients
  - entity: sensor.gateway_cpu_utilization
    name: CPU
    color:
      steps:
        - { from: 0, color: neutral }
        - { from: 80, color: warn }
  - entity: update.gateway_firmware
    show: problem                 # only when an update is pending
```

## 6. Network: access point / switch

The list of connected devices shows in the detail window of the client counter. For an access point the card finds the clients via the device's MAC.

```yaml
type: custom:not-another-device-card
entity: sensor.ap_hallway_clients
image: /local/images/access-point.png
clients:
  entity: sensor.ap_hallway_clients
  attribute: ap_mac               # switch: sw_mac – HA does not always provide it
elements:
  - entity: sensor.ap_hallway_clients
    name: Clients
  - entity: sensor.ap_hallway_channel_5ghz
    name: 5 GHz
```

## 7. Wi-Fi with guest access (QR code, password)

A Wi-Fi network as a “device”: `link` is the “enabled” switch – while it is off, the clients count as “off”, not offline. QR code large for scanning, a new password only after a second tap.

```yaml
type: custom:not-another-device-card
entity: switch.guest_wifi_enabled
name: Guest Wi-Fi
icon: mdi:wifi-star
link: switch.guest_wifi_enabled
info:
  - { text: 2.4 + 5 GHz, icon: mdi:wifi }
clients:
  entity: sensor.guest_wifi_clients
  attribute: essid
  value: Guest
elements:
  - entity: switch.guest_wifi_enabled
    name: Active
  - entity: sensor.guest_wifi_clients
    name: Clients
  - entity: image.guest_wifi_qr_code
    name: QR code
  - entity: button.guest_wifi_regenerate_password
    name: New password
    confirm: true                 # only a second tap within 4 s triggers
```

## 8. Energy: smart meter

Import and export in the header; the icon lights up as soon as power flows. Colour rules use the raw value (Developer tools → States), not the translated text.

```yaml
type: custom:not-another-device-card
entity: sensor.smart_meter_grid_import
name: Smart meter
image: /local/images/smartmeter.png
header:
  - entity: sensor.smart_meter_grid_import
    name: Import
    icon: mdi:transmission-tower-export
    color:
      steps:
        - { from: 0, color: neutral }
        - { from: 1, color: ok }
    tiles:                        # kWh in the chosen range (today / 6 h / 24 h / 3 days); total: true adds the meter reading below
      - { entity: sensor.grid_import_kwh, name: Import, value: range }
      - { entity: sensor.grid_export_kwh, name: Export, value: range }
  - entity: sensor.smart_meter_grid_export
    name: Export
    icon: mdi:transmission-tower-import
    color:
      steps:
        - { from: 0, color: neutral }
        - { from: 1, color: ok }
elements:
  - entity: binary_sensor.smart_meter_wifi
    name: Wi-Fi
    icon: mdi:wifi
    icon_off: mdi:wifi-off
    color:
      state: { 'on': ok, 'off': crit }
  - entity: sensor.smart_meter_cloud
    name: Cloud
    icon: mdi:cloud-outline
    color:
      state: { online: ok, offline: warn }
  - entity: sensor.smart_meter_grid_status
    name: Grid
    icon: mdi:transmission-tower
    color:
      state: { ok: ok }
```

## 9. Energy: solar panels

Total power in the header, the single inputs as circles in a fixed order – and in the detail window as bands below the total: a weak panel stands out right away.

<figure markdown="span">
  ![Solar panels: total and split](assets/pv-verlauf.webp){ width="360" }
  <figcaption>Total power on top, below it every input as a band.</figcaption>
</figure>

```yaml
type: custom:not-another-device-card
entity: sensor.battery_solar_power
name: Solar
image: /local/images/pv_panel.png
arrange: sequence                 # PV1 … PV4 left to right
header:
  - entity: sensor.battery_solar_power
    name: Total
    color:
      steps:
        - { from: 0, color: neutral }
        - { from: 1, color: sun }
    lanes:
      - { entity: sensor.battery_pv1, name: PV1 }
      - { entity: sensor.battery_pv2, name: PV2 }
      - { entity: sensor.battery_pv3, name: PV3 }
      - { entity: sensor.battery_pv4, name: PV4 }
    tiles:                        # kWh per input in the range, computed from the power
      - { entity: sensor.battery_pv1, name: PV1, value: energy }
      - { entity: sensor.battery_pv2, name: PV2, value: energy }
      - { entity: sensor.battery_pv3, name: PV3, value: energy }
      - { entity: sensor.battery_pv4, name: PV4, value: energy }
elements:
  - { entity: sensor.battery_pv1, name: PV1 }
  - { entity: sensor.battery_pv2, name: PV2 }
  - { entity: sensor.battery_pv3, name: PV3 }
  - { entity: sensor.battery_pv4, name: PV4 }
```

## 10. Energy: home battery

<figure markdown="span">
  ![Home battery: balance, operating mode, tiles](assets/solarbank-verlauf.webp){ width="380" }
  <figcaption>Tiles, balance, operating mode and Wi-Fi connection.</figcaption>
</figure>

The most detailed example: the battery level lights up while charging or discharging; the operating mode has its own icon per state; the error code only shows on real errors. In the detail window a **balance** in bands (battery, output to the house, house demand, solar), tiles with running totals and a **controls** page for mode and load target.

```yaml
type: custom:not-another-device-card
entity: sensor.battery_level
name: Home battery
image: /local/images/battery.png
header:
  - entity: sensor.battery_level
    name: Battery
    icon: mdi:battery-medium
    color:                        # green while the operating mode charges or discharges
      entity: sensor.battery_operating_mode
      state: { charge: ok, charge_ac: ok, discharge: ok, bypass_discharge: ok }
    lanes_title: Balance
    lanes:
      - { entity: sensor.battery_level, name: Battery }
      - { entity: sensor.battery_output_to_house, name: House }
      - { entity: sensor.system_house_demand, name: Demand }
      - { entity: sensor.battery_pv1, name: PV1, color: sun }
      - { entity: sensor.battery_pv2, name: PV2, color: sun }
    details:
      - sensor.battery_operating_mode         # coloured timeline per state
    tiles:
      - sensor.system_total_yield
      - sensor.system_cost_savings
    controls:
      - select.battery_user_mode
      - entity: number.battery_load_target
        name: Load target
        when: { entity: select.battery_user_mode, state: manual }
  - entity: sensor.battery_charge_power
    name: Charge
    icon: mdi:battery-arrow-up
    chart: false                  # already part of the balance
    color:
      steps: [{ from: 0, color: neutral }, { from: 1, color: ok }]
  - entity: sensor.battery_discharge_power
    name: Discharge
    icon: mdi:battery-arrow-down
    chart: false
    color:
      steps: [{ from: 0, color: neutral }, { from: 1, color: ok }]
elements:
  - entity: binary_sensor.battery_wifi
    name: Wi-Fi
    icon: mdi:wifi
    icon_off: mdi:wifi-off
    color:
      state: { 'on': ok, 'off': crit }
  - entity: sensor.battery_operating_mode
    name: Mode
    states:
      charge: { icon: mdi:battery-charging, color: ok }
      discharge: { icon: mdi:battery-arrow-down, color: ok }
      bypass: { icon: mdi:solar-power, color: sun }
      fully_charged: { icon: mdi:battery, color: ok }
      standby: { icon: mdi:sleep, name: Standby, color: neutral }
  - entity: sensor.battery_output_to_house
    name: House
    icon: mdi:home-lightning-bolt-outline
    color:
      steps: [{ from: 0, color: neutral }, { from: 1, color: ok }]
  - entity: sensor.battery_error_code
    name: Error
    icon: mdi:alert-circle-outline
    show: problem                 # only visible on a real error
    color:
      state: { '0': neutral, '40': neutral }   # 40 = sleep mode (Anker), no error
      default: crit
```

---

## 11. Terrace with garden pump (paused in winter)

No room climate, outdoor values only – and a pump whose smart plug is unplugged in winter. Paused on the back, the card stays calm until the plug is back online in spring ([pause](cards/health.md#pause-expected-offline)).

![Terrace: pump offline, pause, card calm](assets/pause.webp){ width="300" }

```yaml
type: custom:not-another-room-card
area: terrace
name: Terrace
icon: mdi:balcony
shape: halo
header:
  - outdoor: temperature
  - outdoor: humidity
elements:
  - entity: switch.garden_pump
    name: Water pump
    icon: mdi:water-pump
    details:
      - sensor.garden_pump_power
      - sensor.garden_pump_energy
      - - binary_sensor.garden_pump_overheating   # faults share one chart
        - binary_sensor.garden_pump_overload
```

---

## Building blocks at a glance

| I want to … | Option |
|---|---|
| show a circle only when something is going on | `show: active` (on/open/> 0) or `show: problem` |
| circles in a fixed order | `arrange: sequence` on the card |
| a colour by value / state | `color: { steps: [...] }` or `color: { state: {...} }` |
| a colour by another entity | `color: { entity: …, state: {...} }` |
| its own icon / text per state | `states:` on the element |
| compare parts over time | `lanes:` on the header value |
| more history in the detail window | `details:` on an element or header value |
| running totals (yield, savings) | `tiles:` on the header value |
| kWh in the chosen range (import, export) | `tiles:` with `value: range` |
| kWh from a power sensor (W) | `tiles:` with `value: energy` |
| operate a setting | `controls:` on the header value, optionally with `when` |
| switch only after a second tap | `confirm: true` |
| open another view / run a script | `tap_action` / `hold_action` (as in HA cards) |
| internet availability at the router | `uptime: [{ entity: …, name: Internet }]` |
| list connected devices | `clients:` |
