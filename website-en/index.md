# Not Another Room Card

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

<figure markdown="span">
  ![Room cards of one floor with all circles](assets/uebersicht-details.webp)
  <figcaption>One floor in detail: temperature with setpoint, humidity and dew point – around it circles for valves, windows, lights and devices. Amber means “take a look”. The screenshots show the German UI; the card follows your Home Assistant language (English and German).</figcaption>
</figure>

!!! warning "Still in development"
    The cards run every day on my own wall panels – but not every option has been tested with every integration and device. Version 0.x means: there may be bugs, and options may still change. Feedback and bug reports are very welcome.

## What you haven't seen before

- 🔴 **Alerts exactly where they belong:** smoke, water, gas, low battery, offline, flaky connection, firmware update. The card finds the matching sensors of your devices by itself and shows the event as a small badge on the affected circle. A safety alarm turns the whole room red and shows a banner on top.
- ⇄ **Flip the card:** a tap on the flip symbol ⇄ (or the dog-ear) turns the card around. The back lists every device of the room, problems first, with model, firmware, entity IDs and a pause button for devices that are off on purpose.
- ⏸ **Pause instead of a permanent error:** the garden pump is stored away for the winter and its smart plug is unplugged? Pause the device on the back: it shows a calm grey “pause” instead of an error. Once the plug is back online, the card resumes monitoring by itself. [More](cards/health.md#pause-expected-offline)
- ◯ **Halo instead of a box:** with `shape: halo` the card frame disappears. A round glow fades softly into the dashboard, circles and values float on top. Your dashboard looks like a floor plan, not a wall of tiles.
- ◐ **Calm or detailed, with one tap:** a tap on the room icon switches all cards of the page. The overview shows only values, circles only when something is wrong; the detail view shows everything. Remembered per device: the wall panel stays calm, the phone shows it all.
- ⤢ **Fits the space:** `size: auto` picks s, m, l or xl from the card width – from a small tile with the main value to the full ring with all circles. `scale` enlarges everything together, e.g. for a wall panel you read from three metres away.

<figure markdown="span">
  ![Overview, details and back of a room card](assets/umdrehen.webp){ width="430" }
  <figcaption>Calm → details → flipped: a tap on the room icon shows all circles, a tap on ⇄ the devices behind them. The red ⇄ already tells you on the front that the fridge keeps dropping offline.</figcaption>
</figure>

## Clean at first glance. Deep at second.

<figure markdown="span">
  ![Living room: calm overview and details](assets/wohnzimmer.webp){ width="520" }
  <figcaption>Left the overview: values only, “+6” hidden circles. Right after a tap on the room icon: all circles with their state.</figcaption>
</figure>

- ⚪🟡🔴 **One glance:** no colour means all is well. Amber means “take a look”, red means “now”.
- 👆 **One tap:** switch a light, move a curtain, change the setpoint.
- ✋ **Press and hold:** the detail window with all history on one time axis, valves as bands, uptime like a status page – and the controls.

## Under the hood

- 🔥 **Heating check:** does the room reach its setpoint? Short outliers stay green. “Not rising despite heating” turns red, with a hint where to look. If the heating runs against an open window, the card tells you.
- 💧 **Mould and dew point:** the card estimates the humidity at the coldest spot of the wall, not just in the room air. Unheated rooms like the cellar stay calm and get practical tips in the detail window.
- 🌬️ **Airing with a plan:** CO₂ rated by the German Environment Agency (UBA) guidelines, with an airing time that matches the outdoor temperature.
- 🩺 **Device health without a single line of configuration:** devices offline, weak batteries, flaky connections, firmware updates, smoke and water detectors.
- ⚡ **Understand your energy:** solar inputs, battery and house demand as a balance on one time axis. So you see why the battery is empty.
- 📶 **Network at a glance:** router, access points, the guest Wi-Fi with a QR code to scan right at the panel.
- 🪶 **Light on the wall panel:** one file, about 73 kB, that only redraws when something changes. Colours come from your theme.

<figure markdown="span">
  ![Room climate: controls](assets/raumklima-steuerung.webp){ width="300" } ![Room climate: history](assets/raumklima-verlauf.webp){ width="300" }
  <figcaption>Room-climate window: setpoint with comfort range, control deviation and mould risk – next to it temperature, humidity and valves on one time axis.</figcaption>
</figure>

<figure markdown="span">
  ![Kitchen: front with red flip symbol](assets/kueche.webp){ width="300" } ![Back: devices with problems first](assets/rueckseite.webp){ width="330" }
  <figcaption>Flip: the ⇄ symbol glows red because the fridge keeps dropping offline. The back names the device, the reason, the entity IDs to copy and a pause button.</figcaption>
</figure>

## Two cards

- 🏠 **Room Card** (`custom:not-another-room-card`) – one room: header values such as temperature and humidity, around them circles for lights, windows, devices.
- 🔌 **Device Card** (`custom:not-another-device-card`) – one device in the same look: router, access point, Wi-Fi, smart meter, solar, home battery.

<figure markdown="span">
  ![Device cards for smart meter, home battery and solar](assets/balkonkraftwerk.webp){ width="360" } ![Home battery: balance and operating mode](assets/solarbank-verlauf.webp){ width="320" }
  <figcaption>Device cards for smart meter, home battery and solar – calm and with all circles. Next to it the battery: tiles, balance in bands, operating mode as a timeline.</figcaption>
</figure>

## Get started

1. [Installation](installation.md)
2. [First card](first-card.md)
3. [Examples](examples.md) to copy

## ☕ Support

The card is free and will stay free. If it makes your everyday life a little easier, I'd be happy about a [coffee on Ko-fi](https://ko-fi.com/seebastion524) – entirely voluntary, and it goes straight into the next version.

[![Support me on Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/seebastion524)
