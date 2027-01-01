---
description: "Smart meter, solar panels and battery storage in Home Assistant at a glance: ready-made energy cards with colour rules, to copy."
translation: "rezepte/energie/"
---

# Energy

Complete cards to copy: paste into a manual card, swap the entity ids for your own, done. The ids are made up, the structure comes from real cards. `shape: halo` is left out everywhere – a matter of taste.

## Energy: smart meter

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

<figure markdown="span">
  ![Smart meter: import and export, grid as bands, reachability](../assets/smartmeter-verlauf-en.webp){ width="340" }
  <figcaption>Tap the import: the kWh in the chosen range, demand, import and export as bands, the reachability below.</figcaption>
</figure>

## Energy: solar panels

Total power in the header, the single inputs as circles in a fixed order – and in the detail window as bands below the total: a weak panel stands out right away.

<figure markdown="span">
  ![Solar panels: total and split](../assets/pv-verlauf-en.webp){ width="340" }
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

## Energy: home battery

<figure markdown="span">
  ![Battery: balance, operating mode, tiles](../assets/speicher-verlauf-en.webp){ width="340" }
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
