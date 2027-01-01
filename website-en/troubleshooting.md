---
description: "The card stays empty, shows an old version or reports a device wrongly? Common questions and fixes, also for wall tablets with Fully Kiosk."
translation: "fehlerbehebung/"
---

# Troubleshooting

## Common questions

**The card is empty or shows a red exclamation mark – on the PC it works.**
The device still uses the old file from its cache. Reload the browser; in **Fully Kiosk** run *Clear Cache* (and maybe *Clear Webstorage*) – also via Remote Admin. With a manual installation, raise the `?v=` number of the resource after every update. In the browser console (F12), `NOT ANOTHER ROOM CARD vX.Y.Z` shows which version is loaded.

**I copied a test file into the Marketplace folder, but nothing changes.**
Next to `not-another-room-card.js` there is a packed copy `not-another-room-card.js.gz`, and Home Assistant serves that one first. Delete the `.gz` file and reload. The next update via the Marketplace replaces both again.

**“Check configuration” at the bottom of the card or on top of the editor.**
The card found something in the configuration – the text names the place (e.g. `elements[2].link`). The valid part is shown anyway.

**“Option … no longer exists”.**
The option was removed, see the [reference](reference.md#removed-options). Delete the line from the YAML.

**A colour rule does not apply.**
Rules compare the entity's **raw value** (*Developer tools → States*), not the translated text – so `on` instead of “Connected”, `open` instead of “Open”.

**A device is red “disconnected” although it runs.**
“Disconnected” comes from the device's router entry (`device_tracker`, e.g. UniFi): it reports the device as away. Check that the `link` points to the right entry (compare the IP on the back side with the device's app) and that the router sees it right now. Some devices switch off their Wi-Fi to save power – then “unstable” or a pause is the more honest answer.

**The IP of a device is missing on the back side.**
The IP comes from a router entry. Cloud devices (Miele, Tuya, Anker …) have none of their own – `link: device_tracker.…` on the circle (or on the device card) joins it. If the device is not in the UniFi integration, enable tracking for it there.

**A device appears twice on the back side.**
The router entry is a device of its own in HA. With `link` on the circle it belongs to the right device and disappears as a separate entry.

**A device is off on purpose – the card still reports it.**
Tap **Pause** on the back side: quiet grey instead of an error. The pause holds across restarts until the device is really reachable again – then the card lifts it by itself.

**A circle is grey and shows no text.**
Home Assistant does not know the state right now (`unknown`), e.g. a curtain after a stop. The device is reachable – not an error.

**The Incident Card says “No cards found”.**
There is no room or device card on the dashboard, or it generates its cards by itself. Name another one with `dashboard`, see [Incident Card](incident-card.md#options).

**Something that was yellow on a card is missing in the Incident Card.**
*Day* and *Week* leave out yellow incidents and outages shorter than five minutes, as well as hints and updates. What has been going on since the day before is listed under “Lasting”.

**Temperatures in °F.**
The card calculates in Home Assistant's unit. `comfort_temp` and `heating_limit` are given in the same unit.

**Times in 12 or 24 hours.**
The cards follow the time format in your Home Assistant profile.

## Reporting a bug

On the back of the card tap **Copy for bug report** and paste the text into an [issue](https://github.com/SeeBastion524/not-another-room-card/issues). It contains the configuration, states and the card's reasons – **anonymised**: no names, IP or MAC addresses; only names you wrote into the configuration yourself stay. Check it briefly before pasting. For the Incident Card the button is at the bottom of the editor.

<figure markdown="span">
  ![Flip the card and tap “Copy for bug report”](assets/film-export-en.webp){ width="340" }
  <figcaption>Flip, tap, paste.</figcaption>
</figure>
