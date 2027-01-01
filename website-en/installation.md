---
description: "Install Not Another Room Card in Home Assistant: through the marketplace (formerly HACS) or by hand – and what to do after an update."
translation: "installation/"
---

# Installation

## Requirements

- **Home Assistant** – developed and tested with a current Home Assistant (December 2026). Installing via the Marketplace needs 2026.11 or later.
- **No other dependencies:** no card-mod, no companion integration, no templates, no custom JavaScript. One single file.
- **History** comes from Home Assistant's built-in recorder – whatever is stored there, the detail window shows.
- **Optional:** a weather entity. The card finds it by itself and uses the outdoor temperature for mould risk and airing hints.
- **Themes:** all colours come from your theme; light and dark default themes work. The card was developed on **Frosted Glass (dark)** – with that theme and `shape: halo` it looks its best.

## Via the Marketplace (recommended)

Since Home Assistant 2026.11 the Marketplace (the successor of HACS) is built in.

1. *Settings → Marketplace → Add from link*
2. Enter `https://github.com/SeeBastion524/not-another-room-card` and confirm. The Marketplace now knows the repository – **the card is not installed yet**; it only shows up under *Installed* after the next step.
3. Tab *Browse* → search for “Not Another Room Card” → open → **Install**, choose a version.
4. Reload the browser (on a wall panel clear the app cache if needed). The Marketplace adds the resource by itself (`/local/community/not-another-room-card/not-another-room-card.js?v=…`) and reports future updates.
5. Continue with your [first card](first-card.md).

!!! tip "Installed manually before?"
    Then first delete the old resource `/local/not-another-room-card.js` under *Settings → Dashboards → ⋮ → Resources*, otherwise the card loads twice. Until the installation is done the dashboards briefly show error cards – your configuration is kept.

!!! note "GitHub connection"
    For “Add from link” the Marketplace asks once for a connection to GitHub.

## Manually

1. **Get the file:** open the latest version under [*Releases*](https://github.com/SeeBastion524/not-another-room-card/releases) on GitHub and download `not-another-room-card.js`.
2. **Store it:** copy the file to `/config/www/` (e.g. with the *Studio Code Server* or *File Editor* add-on).
3. **Add the resource:** *Settings → Dashboards → ⋮ → Resources → Add resource*
   - URL: `/local/not-another-room-card.js?v=1`
   - Type: *JavaScript module*
   - Increase the number after `?v=` with every new version.
4. **Reload the browser** (on a wall panel clear the app cache if needed). The browser console shows `NOT ANOTHER ROOM CARD v…`.
5. **Add a card:** [first card](first-card.md).


## After an update

Via the Marketplace: install the update and reload the browser. Installed manually: increase the number after `?v=` in the resource with every new version, otherwise the browser keeps the old file. On wall panels also clear the cache, see [troubleshooting](troubleshooting.md).
