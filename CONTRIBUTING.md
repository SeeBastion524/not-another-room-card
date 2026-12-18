# Contributing

Thanks for helping! The short version:

- **Bugs and wishes:** open an [issue](https://github.com/SeeBastion524/not-another-room-card/issues). On the back of the card, **Copy for bug report** copies the configuration, states and the card's reasons – anonymised (no names, IP or MAC addresses). Paste it into the issue.
- **Code:** `npm ci`, then `npm test`, `npm run test:ui` and `npm run build`. The build fails above 100 kB gzip and is already close to it – `npm run build` prints the current size. Keep changes lean; for a larger feature, open an issue first (it may need to load lazily). New logic gets tests (fixtures and invariants).
- **Texts:** everything a user reads exists in German and English (`src/i18n/de.ts`, `src/i18n/en.ts`).
- **Docs:** `website/` (German) and `website-en/` (English), built with Zensical. Generated parts: `node scripts/docs-pages.mjs`.

Details – structure, tests, local docs: **[How it is built](https://seebastion524.github.io/not-another-room-card/en/built/)** · [Deutsch](https://seebastion524.github.io/not-another-room-card/gebaut/)
