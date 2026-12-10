# Not Another Room Card

**English** · [Deutsch](README.de.md)

[![Home Assistant](https://img.shields.io/badge/Home%20Assistant-Dashboard-41BDF5?logo=homeassistant&logoColor=white)](https://www.home-assistant.io/)
[![Lovelace](https://img.shields.io/badge/Lovelace-Room%20%26%20Device%20Card-03a9f4)](https://www.home-assistant.io/dashboards/)
[![Bundle](https://img.shields.io/badge/Bundle-~73%20kB%20gzip-brightgreen)](#)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Docs](https://img.shields.io/badge/Docs-English%20%C2%B7%20Deutsch-blue?logo=materialformkdocs&logoColor=white)](https://seebastion524.github.io/not-another-room-card/en/)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-Buy%20me%20a%20coffee-FF5E5B?logo=ko-fi&logoColor=white)](https://ko-fi.com/seebastion524)
[![Release](https://img.shields.io/github/v/release/SeeBastion524/not-another-room-card)](https://github.com/SeeBastion524/not-another-room-card/releases)
[![Stars](https://img.shields.io/github/stars/SeeBastion524/not-another-room-card?style=flat)](https://github.com/SeeBastion524/not-another-room-card/stargazers)

**See less. Know more.**

**Sound familiar?**

- Is your heating actually doing its job – or is it fighting an open window, a stuck valve, a flow temperature that is too low?
- Is the bedroom air already stale – and how long should you air the room at 3 °C outside without chilling it?
- Is mould growing behind the wardrobe while your hygrometer shows a harmless 55 %?
- Is the fridge really cold enough – or has the door been open for ten minutes?
- Which device dropped off the Wi-Fi three times yesterday?
- Which solar panel delivers less than the others – and why is the battery empty again?
- And why does a room card that knows all this have to look like a cockpit?

**Not Another Room Card answers these questions – and stays quiet as long as there is nothing to say.**

![Room cards of one floor with all circles](website/assets/uebersicht-details.webp)
<p align="center"><sub>One floor in detail: temperature with setpoint, humidity and dew point – around it circles for valves, windows, lights and devices. Amber means “take a look”. (Screenshots show the German UI; the card follows your Home Assistant language – English and German.)</sub></p>

> [!WARNING]
> **Still in development.** The cards run every day on my own wall panels – but not every option has been tested with every integration and device. Version 0.x means: there may be bugs, and options may still change. Feedback and bug reports are very welcome.

## What you haven't seen before

- 🔴 **Alerts exactly where they belong:** smoke, water, gas, low battery, offline, flaky connection, firmware update. The card finds the matching sensors of your devices by itself and shows the event as a small badge on the affected circle. A safety alarm turns the whole room red and shows a banner on top.
- ⇄ **Flip the card:** a tap on the flip symbol ⇄ (or the dog-ear) turns the card around. The back lists every device of the room, problems first, with model, firmware, entity IDs – and a pause button for devices that are off on purpose.
- ⏸ **Pause instead of a permanent error:** the garden pump is stored away for the winter, so its smart plug is unplugged? Pause the device on the back of the card: it shows a calm grey “pause” instead of an error. Once the plug is back online, the card resumes monitoring by itself.
- ◯ **Halo instead of a box:** with `shape: halo` the card frame disappears. A round glow fades softly into the dashboard, circles and values float on top. Your dashboard looks like a floor plan, not a wall of tiles.
- ◐ **Calm or detailed, with one tap:** a tap on the room icon switches all cards of the page. The overview shows only values, circles only when something is wrong; the detail view shows everything. Remembered per device: the wall panel stays calm, the phone shows it all.
- ⤢ **Fits the space:** `size: auto` picks s, m, l or xl from the card width – from a small tile with the main value to the full ring with all circles. `scale` enlarges everything together, e.g. for a wall panel you read from three metres away.

<p align="center">
  <img src="website/assets/umdrehen.webp" alt="Overview, details and back of a room card" width="45%">
  <br><sub>Calm → details → flipped: a tap on the room icon shows all circles, a tap on ⇄ the devices behind them. The red ⇄ already tells you on the front that the fridge keeps dropping offline.</sub>
</p>

## Clean at first glance. Deep at second.

- ⚪🟡🔴 **One glance:** no colour means all is well. Amber means “take a look”, red means “now”.
- 👆 **One tap:** switch a light, move a curtain, change the setpoint.
- ✋ **Press and hold:** the detail window with all history on one time axis, valves as bands, uptime like a status page – and the controls.

<p align="center">
  <img src="website/assets/wohnzimmer.webp" alt="Living room: calm overview and details" width="60%">
  <br><sub>Left the overview: values only, “+6” hidden circles. Right after a tap on the room icon: all circles with their state.</sub>
</p>
<p align="center">
  <img src="website/assets/raumklima-steuerung.webp" alt="Room climate: controls" width="45%">
  <img src="website/assets/raumklima-verlauf.webp" alt="Room climate: history" width="28%">
  <br><sub>Room-climate window: setpoint with comfort range, control deviation and mould risk – next to it temperature, humidity and valves on one time axis.</sub>
</p>
<p align="center">
  <img src="website/assets/kueche.webp" alt="Kitchen: front with red flip symbol" width="38%">
  <img src="website/assets/rueckseite.webp" alt="Back: devices with problems first" width="43%">
  <br><sub>Flip: the ⇄ symbol glows red because the fridge keeps dropping offline. The back names the device, the reason, the entity IDs to copy and a pause button.</sub>
</p>

## Under the hood

- 🔥 **Heating check:** does the room reach its setpoint? Short outliers stay green. “Not rising despite heating” turns red, with a hint where to look. If the heating runs against an open window, the card tells you.
- 💧 **Mould and dew point:** the card estimates the humidity at the coldest spot of the wall, not just in the room air. Unheated rooms like the cellar stay calm and get practical tips in the detail window.
- 🌬️ **Airing with a plan:** CO₂ rated by the German Environment Agency (UBA) guidelines, with an airing time that matches the outdoor temperature.
- 🩺 **Device health without a single line of configuration:** devices offline, weak batteries, flaky connections, firmware updates, smoke and water detectors.
- ⚡ **Understand your energy:** solar inputs, battery and house demand as a balance on one time axis. So you see why the battery is empty.
- 📶 **Network at a glance:** router, access points, the guest Wi-Fi with a QR code to scan right at the panel.
- 🪶 **Light on the wall panel:** one file, about 73 kB, that only redraws when something changes. Colours come from your theme.

## Two cards

- 🏠 **Room Card** (`custom:not-another-room-card`) – one room: header values such as temperature and humidity, around them circles for lights, windows, devices.
- 🔌 **Device Card** (`custom:not-another-device-card`) – one device in the same look: router, access point, Wi-Fi, smart meter, solar, home battery.

<p align="center">
  <img src="website/assets/balkonkraftwerk.webp" alt="Device cards: smart meter, home battery, solar" width="40%">
  <img src="website/assets/solarbank-verlauf.webp" alt="Home battery: balance and operating mode" width="38%">
  <br><sub>Device cards for smart meter, home battery and solar – calm and with all circles. Next to it the battery: tiles, balance in bands, operating mode as a timeline.</sub>
</p>

## Requirements

- **Home Assistant** – developed and tested with a current Home Assistant (December 2026). Installing via the Marketplace needs 2026.11 or later.
- **No other dependencies:** no card-mod, no companion integration, no templates, no custom JavaScript. One single file.
- **History** comes from Home Assistant's built-in recorder – whatever is stored there, the detail window shows.
- **Optional:** a weather entity. The card finds it by itself and uses the outdoor temperature for mould risk and airing hints.
- **Themes:** all colours come from your theme; light and dark default themes work. The card was developed on **Frosted Glass (dark)** – with that theme and `shape: halo` it looks its best, as in the pictures.

## Quick start

1. **Install** – via the Marketplace (Home Assistant 2026.11 or later):
   1. *Settings → Marketplace → Add from link*, enter `https://github.com/SeeBastion524/not-another-room-card`. This registers the repository, it does not install it yet.
   2. Tab *Browse* → search for “Not Another Room Card” → open → *Install*, choose a version.
   3. Reload the browser. The Marketplace adds the resource by itself.

   *Or manually:* copy `not-another-room-card.js` from the latest [release](https://github.com/SeeBastion524/not-another-room-card/releases) to `/config/www/` and add `/local/not-another-room-card.js?v=1` as a *JavaScript module* under *Settings → Dashboards → ⋮ → Resources*.
2. Add a card:

```yaml
type: custom:not-another-room-card
area: living_room
header:
  - channels:
      - climate: climate.living_room
  - entity: climate.living_room
    attribute: current_humidity
elements:
  - light.living_room_ceiling
  - cover.living_room_curtain
```

## Documentation

Detailed, with examples to copy: **[seebastion524.github.io/not-another-room-card/en](https://seebastion524.github.io/not-another-room-card/en/)** – e.g. [installation](https://seebastion524.github.io/not-another-room-card/en/installation/), [examples](https://seebastion524.github.io/not-another-room-card/en/examples/) and the [option reference](https://seebastion524.github.io/not-another-room-card/en/reference/). Also available in [German](https://seebastion524.github.io/not-another-room-card/). Sources in [`website-en/`](website-en/) (English) and [`website/`](website/) (German).

## Development

- `npm ci` · `npm test` (core logic) · `npm run test:ui` (detail-window requests of the card) · `npm run build` → `dist/not-another-room-card.js`
- Docs locally: `uvx zensical@0.1.6 serve` or `pip install zensical==0.1.6 && zensical serve` (German: `website/`, `zensical.toml`; English: `cp -r website/assets website-en/` once, then `zensical serve -f zensical.en.toml` with `website-en/`).
- Bugs and ideas are welcome as an [issue](https://github.com/SeeBastion524/not-another-room-card/issues) – in English or German.

## ☕ Support

The card is free and will stay free. If it makes your everyday life a little easier, I'd be happy about a coffee – entirely voluntary, and it helps build the next version.

[![Support me on Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/seebastion524)

## License

MIT
