# Troubleshooting

- **Red exclamation mark / empty card on the wall panel, but fine on the PC:** the panel still uses the old file from its cache. In **Fully Kiosk** run *Clear Cache* (and if needed *Clear Webstorage*) and reload – also via Remote Admin (`http://<panel-ip>:2323`). Installed manually: increase the `?v=` number of the resource after every update.
- **Copied a test file into the Marketplace folder and nothing changes:** next to `not-another-room-card.js` the Marketplace keeps a compressed copy `not-another-room-card.js.gz`, and Home Assistant prefers that one. Delete the `.gz` file and reload. The next update via the Marketplace replaces both cleanly.
- The browser console (F12) shows `NOT ANOTHER ROOM CARD vX.Y.Z` – the version that is actually loaded.


- **Note at the bottom of the card (“check configuration”):** the card lists configuration errors at the bottom under “check configuration” – the valid part is still shown.
- **“Option … no longer exists”:** the option was removed, see [reference](reference.md#removed-options). Delete the line from the YAML.
- **Colour rule does not apply:** rules compare the **raw value** of the entity (Developer tools → States), not the translated text – e.g. `on` instead of “Connected”.
