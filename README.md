# Not Another Room Card

**English** · [Deutsch](README.de.md)

![Not Another Room Card: three cards for house, room and device – see less, know more](website/assets/banner-en.webp)

[![Release](https://img.shields.io/github/v/release/SeeBastion524/not-another-room-card)](https://github.com/SeeBastion524/not-another-room-card/releases)
[![Home Assistant](https://img.shields.io/badge/Home%20Assistant-Dashboard-41BDF5?logo=homeassistant&logoColor=white)](https://www.home-assistant.io/)
[![Docs](https://img.shields.io/badge/Docs-english-blue?logo=materialformkdocs&logoColor=white)](https://seebastion524.github.io/not-another-room-card/en/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-Buy%20me%20a%20coffee-FF5E5B?logo=ko-fi&logoColor=white)](https://ko-fi.com/seebastion524)

**See less. Know more.** Three cards for Home Assistant: one for the house, one for the room, one for the device. They stay calm while all is well – and say in one sentence what is going on.

## Sound familiar?

- Is your heating doing its job – or fighting an open window?
- Is mould growing behind the wardrobe while your hygrometer shows a well-behaved 55 %?
- Should you air the room now – or would you only let damp air in?
- Which device dropped off the Wi-Fi three times yesterday?
- And what else happened last night?

**Not Another Room Card answers that – and stays quiet while there is nothing to say.**

## Three cards that work together

**Every card has its own view.** When your NAS goes down, the Incident Card tells you that something is up. The Room Card shows where. And the Device Card knows since when, and what else the device has to report. You go from the big picture to the detail, only ever as deep as you want to.

<p align="center">
  <img src="website/assets/karten-en.webp" alt="A NAS that went down, on three cards: Incident Card (house), Room Card (office), Device Card (NAS)" width="90%">
</p>

All three come in one file: install once, have them all. Start with one room, the rest grows with you.

### House: the Incident Card

It reads what your other cards are saying and puts it in order: the most severe first, lasting conditions in one line at the end. *Day* and *Week* also show what has long been sorted out. As a badge in the header it takes up almost no space: a green house means “all quiet”, a number means “have a look”, and one tap opens the whole card.

<p align="center">
  <img src="website/assets/incident-en.webp" alt="Incident Card: as a badge in the header, with what needs you now and with everything that happened today" width="90%">
</p>

You do not need a separate list for it. The Incident Card asks the cards that are already on your dashboard.

### Room: the Room Card

Header values like temperature and humidity, around them circles for lights, windows and devices. In mini mode only what stands out remains.

<p align="center">
  <img src="website/assets/room-en.webp" alt="Room Card: quiet day to day, with a hint about the open window, and with all circles" width="90%">
</p>

### Device: the Device Card

A single device in the same look: router, access point, Wi-Fi, NAS, smart meter, PV, battery storage.

<p align="center">
  <img src="website/assets/device-en.webp" alt="Device Card: quiet day to day, with a hint about the unstable connection, and flipped over with the device details" width="90%">
</p>

## What your card tells you

<p align="center">
  <img src="website/assets/meldungen-en.webp" alt="Bathroom: airing helps. Cellar: do not air. Kitchen with a smoke alarm: the whole room red" width="90%">
</p>

Not a wall of numbers but sentences – real examples from the card:

- “Window open for 20 min – the room is cooling down, 3–5 min of shock ventilation is enough”
- “Do not air – outside air would be 84 % in here”
- “Window open – the humidity is falling, the outside air is drier”
- “Heating, but the temperature does not rise – check supply temperature, valve or pump”
- “Fridge: disconnected – not on the network”
- “Update 1.6.2 available”

And when it really counts – smoke, water, gas – the whole room turns red.

## Three promises

### Calm while all is well

Colour carries information: **no colour** means all is well, **yellow** means “have a look”, **red** means “now”. In **mini mode** the card shows only values and what stands out; one tap on the room icon switches every card on the page to full mode and back – remembered per device, so the wall panel stays calm and the phone shows everything.

### Smart when it counts

- **Heating:** Does the room reach its setpoint? Short blips stay green, “not rising despite heating” turns red – with a hint where to look. Valves, heating phases and windows on one timeline.
- **Mould at the cold wall:** The card estimates the humidity at the coldest spot, not just in the room air.
- **Airing with the maths shown:** Whether outside air helps depends on the amount of water, not on relative humidity. The card does the sum for you.
- **Fridge, outdoors, pollen:** Cooling zones with limits, official severe-weather warnings, pollen in summer.

### Honest about your devices

One tap on ⇄ flips the card: on the back are all devices of the room, problems first – disconnected, unstable, low battery, update available, with model, firmware and IP. The card finds this by itself; cloud devices (Miele, Tuya, Anker) are joined to their router entry with one line of `link`. If a device is off on purpose, tap **Pause**: quiet grey instead of an error, until it is really back.

## What you do not need

| | a typical room card | Not Another Room Card |
|---|---|---|
| Changing the look | card-mod and your own CSS | colours from your theme, shape and size as options |
| Logic | templates and Jinja | built in: heating, mould, airing, devices |
| Batteries, outages, updates | add every entity by hand | the card finds them |
| Values | shows them | says what they mean |
| Wall panel | many cards, many dependencies | one file under 150 kB, redraws only on changes |

No card-mod, no templates, no companion integration, no JavaScript of your own. Tested against about 21,000 room states; a broken configuration is pointed out by the card itself.

## Start in 60 seconds

1. **Install** via the Marketplace (Home Assistant 2026.11 or later): *Settings → Marketplace → Add via link* → `https://github.com/SeeBastion524/not-another-room-card` → on the *Browse* tab open “Not Another Room Card” → *Install* → reload the browser.
   *Or by hand:* copy `not-another-room-card.js` from the latest [release](https://github.com/SeeBastion524/not-another-room-card/releases) to `/config/www/` and add `/local/not-another-room-card.js?v=1` as a *JavaScript module* under *Settings → Dashboards → ⋮ → Resources*.
2. **Add a card** – in the visual editor (pick the area, add the thermostat and humidity as header values, window and light as circles) or in YAML:

```yaml
type: custom:not-another-room-card
area: living_room
header:
  - channels:
      - climate: climate.living_room
  - entity: sensor.living_room_humidity
    absolute_humidity: true
elements:
  - binary_sensor.living_room_window
  - light.living_room_ceiling
```

3. **What comes by itself:** the outdoor temperature from your weather entity, mould risk and airing hints, batteries, outages and updates of the devices in the room.
4. **The whole house at a glance:** once you have a few cards, one line is enough – as a card or as a badge in the header.

```yaml
type: custom:not-another-incident-card
# as a badge:
# type: custom:not-another-incident-badge
```

**Looks:** The pictures show the real cards with an invented house in dark colours. In your home they take the colours of your theme, light or dark. `shape: halo` lets room and device cards fade into the background without a tile.

Rather build it with AI? The page [Build with AI](https://seebastion524.github.io/not-another-room-card/en/with-ai/) has a compact reference to copy – and the card tells you right away when an option does not fit.

## Documentation

**[seebastion524.github.io/not-another-room-card/en](https://seebastion524.github.io/not-another-room-card/en/)** – installation, first card, recipes by task (heating, mould & airing, fridge, network, energy), every message from A to Z and the options reference. Also in [German](https://seebastion524.github.io/not-another-room-card/).

## Status

In daily use on two wall panels. Version 0.x means: options can still change, and not every integration is tested – feedback is very welcome.

## Contributing

Bugs and wishes are welcome as an [issue](https://github.com/SeeBastion524/not-another-room-card/issues). On the back of the room and device cards (in the editor for the Incident Card), **“Copy for bug report”** copies everything needed – anonymised. If you want to build it yourself: [CONTRIBUTING.md](CONTRIBUTING.md).

## ☕ Support

The card is free and stays free. If it makes your day easier, I am happy about a coffee.

[![Support me on Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/seebastion524)

## License

MIT
