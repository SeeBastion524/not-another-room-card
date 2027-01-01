---
title: Three calm cards for Home Assistant
description: "Three calm cards for Home Assistant: one for the house, one for the room, one for the device. They only speak up when something is going on."
translation: ""
---

# Not Another Room Card

![Not Another Room Card: three cards for house, room and device](assets/banner-en.webp)

**See less. Know more.** Three cards for Home Assistant: one for the house, one for the room, one for the device. They stay calm while all is well – and say in one sentence what is going on.

## Three cards that work together

**Every card has its own view.** When your NAS goes down, the Incident Card tells you that something is up. The Room Card shows where. And the Device Card knows since when, and what else the device has to report.

<figure markdown="span">
  ![A NAS that went down, on three cards: Incident Card, Room Card, Device Card](assets/karten-en.webp)
</figure>

- **[Incident Card](incident-card.md)** – the whole house: what is going on now, today and during the week, as a card or as a badge.
- **[Room Card](first-card.md)** – a room: temperature and humidity, around them circles for lights, windows and devices.
- **[Device Card](device-card.md)** – a device: router, NAS, smart meter, PV, battery storage.

All three come in one file. Start with one room, the rest grows with you.

## Three promises

**Calm while all is well.** No colour means all is well, yellow “have a look”, red “now”. Mini mode shows only values and what stands out. → [How the card thinks](basics.md)

**Smart when it counts.** Heating, mould at the cold wall, airing with the maths shown, fridge, outdoors – as sentences instead of a wall of numbers. → [Room climate](cards/room-climate.md) · [Messages A–Z](messages.md)

**Honest about your devices.** Flipped over, the card lists all devices of the room: disconnected, unstable, battery, update, with IP – and pause for devices that are off on purpose. → [Health & back side](cards/health.md)

<figure markdown="span">
  ![Bathroom: airing helps. Cellar: do not air. Kitchen with a smoke alarm](assets/meldungen-en.webp)
</figure>

## Where to start?

| I want to … | Page |
|---|---|
| install the card | [Installation](installation.md) |
| build my first card | [First card](first-card.md) – in the editor or in YAML |
| have an AI write the card for me | [Build with AI](with-ai.md) |
| a ready-made card for my case | [Recipes](recipes/heating.md): heating, unheated rooms, kitchen, network, energy, outdoors |
| keep an eye on the whole house | [Incident Card](incident-card.md) |
| know what a message means | [Messages A–Z](messages.md) |
| look up every option | [Option reference](reference.md) |
| find or report a bug | [Troubleshooting](troubleshooting.md) |

The cards take the colours of your theme, light or dark. The pictures show the real cards with an invented house in dark colours.

Version 0.x, in daily use on two wall panels. Feedback is very welcome – as an [issue](https://github.com/SeeBastion524/not-another-room-card/issues).

## ☕ Support

The card is free and stays free. If it makes your day easier, I am happy about a [coffee](https://ko-fi.com/seebastion524).
