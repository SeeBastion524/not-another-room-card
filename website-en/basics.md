---
description: "How the cards think: silence means all is well, every colour explains itself in a sentence, and every device has a pulse."
translation: "grundlagen/"
---

# How the card thinks

## Four rules

1. **Silence is the signal.** When all is well, the card shows almost nothing: values, no colour. A calm card really means “all is well”.
2. **Every colour explains itself.** Every yellow or red mark has a sentence in plain language – short in the hint line, in full in the detail window. All sentences are listed under [Messages A–Z](messages.md).
3. **One timeline for everything.** Actual and target, valves, windows, outages and pauses always share the same axis in the detail window.
4. **Every device has a pulse.** Whether a device is reliable shows on the front already – as a small badge and on the flip symbol ⇄ –, not only in the detail window.

And on top: **the card shows only what you configure.** Everything else – device health, reachability, the room-climate verdict – it derives from that, without extra options.

## Colours

| Colour | means | Example |
|---|---|---|
| none | all is well | room at its setpoint, window closed |
| yellow | have a look | window open for 20 min, mould risk raised, battery low |
| red | now | smoke, water, device disconnected, heating not reaching the setpoint |
| grey | paused or off on purpose | garden pump in winter, Wi-Fi switched off |
| blue (badge and text) | a hint without urgency | update available |

The shades come from your theme (`--arc-*` → Home Assistant variables → default), see [Appearance](cards/appearance.md).

## Mini mode and full mode

One tap on the room icon switches **every card on the page**:

- **Mini mode:** values, hint line and only the circles that have something to say. “+n” at the icon shows how many circles are resting.
- **Full mode:** all circles with their state.

It is remembered per device and dashboard view – the wall panel stays in mini mode, the phone shows everything. Start state without a remembered value: `display: overview` (mini) or `details` (full, default).

<figure markdown="span">
  ![Room Card: calm in mini mode, with a hint, and in full mode](assets/room-en.webp)
</figure>

<figure markdown="span">
  ![Three device cards: one tap shows all circles, flipped over the devices](assets/film-energie-en.webp)
  <figcaption>One tap on the icon: every card on the page shows its circles – and calm again. Flipped over: the devices behind.</figcaption>
</figure>

## Using it

- **Tap** a circle: toggle where possible (light, curtain), otherwise its history. Own actions with `tap_action`.
- **Hold:** the **detail window** of the circle or header value.
- **Tap ⇄** (or the dog-ear): the **back side** with all devices.

## The detail window

Every detail window has the same structure; what has nothing to say is left out:

1. **Why** – a banner on top with the most important yellow or red reason, “+n” for more; all of them on the **Messages** tab.
2. **Now** – values and controls (**Control** tab): setpoint, mode, curtain …
3. **History** – the one timeline (**History** tab), range Today, 6 h, 24 h, 3 days.
4. **Reachability** – a bar like on a status page: available in %, outages.
5. **Devices** – the footer with the devices involved and their state.

<figure markdown="span">
  ![Room climate: controls with the banner on top](assets/fenster-steuerung-en.webp){ width="330" } ![Room climate: history with heating phases, valves and curtain](assets/raumklima-verlauf-en.webp){ width="330" }
  <figcaption>On the left the banner with the reason, the controls below it; the setpoint is locked while the window is open. On the right a history on one timeline.</figcaption>
</figure>

## Three cards, one yardstick

What is yellow on the Room Card is yellow on the Device Card and in the list of the [Incident Card](incident-card.md), too. All three ask the same logic and say the same sentences. What you pause on one card is quiet on all of them.

## The back side

All devices of the room, problems first: model, firmware, IP (with a copy button), entity ids, pause and **Copy for bug report**. More under [Health & back side](cards/health.md).

<figure markdown="span">
  ![Kitchen: fridge unreachable – flip, expand](assets/film-getrennt-en.webp){ width="340" }
  <figcaption>The fridge is gone: flip the card, expand the device.</figcaption>
</figure>
