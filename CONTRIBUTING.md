# Contributing

## Setup

You need Node.js 22.12 or newer.

```bash
npm install
```

```bash
npm run dev
```

## Before you commit

```bash
npm run typecheck
```

```bash
npm test
```

The random suites are slow. While working, run only what your change affects, for example `npx vitest run tests/grid.test.ts`, and the full set before merging.

| Change | Also do |
|---|---|
| Interface | look at it on a desktop, a tablet, a phone and in the PDF |
| Algorithm | compare `npx vite-node scripts/quality.ts 0 8` before and after, then run `npx vite-node scripts/random-desks.ts 0 40`, and again with the word `mixed` and with `tied` at the end |
| Dimensions | run `npm run catalog` and `npm run test-set` |

## Rules

- **No third-party models.** Never add MultiBuild or Underware files, in any form. A test checks the repository and its history.
- **No silent guesses.** Every dimension in `dims.ts` has a source and a certainty: `measured`, `documented` or `assumed`.
- **No invented load ratings.** Without a reliable source, the app says that there is none.
- **A pure engine.** `src/engine` has no DOM, gives the same result for the same input, and knows neither the 25 mm pitch nor any part name. Those belong to `src/systems`.
- **An independent validator.** `validate.ts` checks finished layouts from scratch. Do not reuse routing code there.
- **Saved desks keep working.** Do not change `storageKey` in `src/config/brand.ts`, and migrate old projects in `src/state/io.ts`.

## Conventions

- Everything in the repository is in English: names, comments, documentation and commit messages. The exceptions are the Polish texts of the app, which stand next to the English ones (`tr` and `both`, see `src/i18n/`), and `src/data/names.ts`, which translates the Polish names in projects saved as version 1. A new text needs both languages.
- Files are named in `kebab-case` in `docs`, `scripts` and `tests`, `camelCase` in `src`, and `PascalCase` for React components.
- Comments explain why, not what.
- Commits are small and described in one sentence.
