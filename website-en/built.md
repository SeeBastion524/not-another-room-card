---
description: "What is inside the single JavaScript file: structure, tests, size and how to contribute to the cards for Home Assistant."
translation: "gebaut/"
---

# How it is built

For everyone who wants to build along, find a bug themselves or just know what is inside the file.

## Structure

- **One file:** `not-another-room-card.js` holds all three cards, the badge, the visual editor and both languages. Built from TypeScript with [Lit](https://lit.dev) as the only dependency.
- **Size budget:** at most 150 kB gzip – otherwise the build fails. The card redraws only when one of its entities changes and keeps no permanent timers.
- **Theme first:** all colours and spacing come from theme variables (`--arc-*` → Home Assistant variable → default). No own `backdrop-filter` when the theme brings glass.
- **Worked out, not written down:** the Incident Card stores nothing in Home Assistant. It creates the existing cards invisibly, gives them the states and the time of back then and asks them for their reasons. So there is no second logic, and every device shows the same list.
- **Reasons as a contract:** every colour has a reason with a stable code (`regulation.not_reaching`, `device.disconnected` …) and a sentence per language – the hint line, the banner, the back side and the bug report are made from them. The list is under [Messages A–Z](messages.md).

## Build and test

Requirement: Node.js (current LTS).

```bash
npm ci            # dependencies exactly as in package-lock.json
npm test          # core logic (unit tests)
npm run test:ui   # card and detail window against fixtures and invariants
npm run build     # dist/not-another-room-card.js – with type check and size check
```

- **Fixtures:** real and constructed households (registry excerpt and states) in `test-ui/fixtures/`. Every change must confirm the recorded behaviour or rewrite it on purpose (`UPDATE_FIXTURES=1`).
- **Invariants:** a test walks through about 21,000 room states and checks rules like “every colour has a sentence”, “offline in front means unavailable on the back” or “a pause holds until the device is really back”. New logic gets new invariants.
- **Generated docs:** `node scripts/docs-pages.mjs` writes the message list and the AI reference from the dictionaries and the option types; a test reports when they are stale.

## Docs locally

```bash
uvx zensical@0.1.6 serve                       # German, content in website/
uvx zensical@0.1.6 serve -f zensical.en.toml   # English, content in website-en/
```

## Contributing

Bugs and wishes as an [issue](https://github.com/SeeBastion524/not-another-room-card/issues) – best with the text of **Copy for bug report**. Pull requests are welcome; texts for users always in German and English.
