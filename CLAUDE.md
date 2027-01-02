# Desk Cable Planner: rules for future sessions

An under-desk cable planner for MultiBuild (Multiboard). Talk to the user in Polish; everything in the repository is in English.
App: https://www.deskcableplanner.com/, repository: https://github.com/oski3k/deskcableplanner. The former name is GridRoute; `storageKey` in `src/config/brand.ts` stays as it was, because it holds saved desks.

## Firm rules
- Do not scrape MultiBuild pages, download in bulk, get around the login or recreate their generators. This applies to subagents too.
- Original files never go into the repository, the app or a server. They are only for measuring locally in `multibuild-files/`, and the user downloads them.
- Indicative models are made from dimensions only. Do not copy Underware code.
- Describe parts by their exact name, without mass links. The app must say that it is unofficial.
- Never guess silently: a dimension in `dims.ts` has a source and a certainty (`measured`, `documented`, `assumed`).
- Give no load rating without a reliable source. Write “best layout found”.
- Publish nothing and contact nobody on the user's behalf.

## Code layout
- `src/systems/`: a replaceable system pack (pitch, catalog, dimensions). `src/engine/` must not know the number 25 or any part name.
- `src/engine/`: a pure, deterministic engine with no DOM. Entry point: `solve()`. `validate.ts` checks the finished result from scratch; it takes only formulas from the engine (bend, fill, cable compatibility). `check.ts` runs it in the app.
- `src/engine/shape.ts` holds the outlines and solids of devices at any angle, `arrange.ts` the arranging: collisions, free space, snapping, facing the person. The angle `rot` grows to the left, seen from above; 0 is facing the person. `x, y` is the corner of the outline after rotation. Compute a new place or angle with `turned`/`keepCentre`.
- Cables: `lengths.ts` (too short, only just reaching, coils), `spools.ts` (spools for spare length: choice, heat limit, winding, cable path; a spool is part of the route and `router.ts` looks for it, each winds one cable and others at most pass straight through), `drops.ts` (shared drops to the floor in a hook-and-loop sleeve, no printed chain); `stow()` in `solve.ts` decides the order, `bundles.ts` (bundles: cables of one device cross the desktop in one place), `ends.ts` (where a cable goes under the desktop), `devices.ts` (areas and places of devices), `groups.ts` (smart layout: which side of the desk a cable belongs to), `mouths.ts` (measures whether a cable leaves its channel facing the plug; `scripts/cable-entries.ts`), `bend.ts` (the arc from the channel mouth to the plug: `awkward` in `router.ts` prices it, `paths.ts` draws it). `settle()` in `solve.ts` moves devices without a fixed place together with their cables. Connecting devices and switching between strip and outlet are pure functions in `src/data/connect.ts`, with their interface in `Place.tsx`.
- Guidance: `src/data/guide.ts` (an empty desk to start with, adding a device with its typical cables, changing the target of a cable; pure functions, tested in `guide.test.ts`), the Devices and Underside (`desk`) steps in `Steps.tsx`, the Cables step in `Cables.tsx`, and in `App.tsx` the three phases with their steps (`PHASES`), the welcome screen (`Intro`) and the “Next” button. One screen is one question and at most one “More settings”: hide a new field there or under “Details” by default, and report in `notes` whatever the app added by itself.
- Guided tour: `src/ui/Tour.tsx` (the stops point at real elements by CSS selector, so after renaming a class or moving a control check them), `src/state/tour.ts` (when it starts), `src/ui/tourPlace.ts` (the place of the card and its cable). The welcome picture and the ready layout of the example: `docs/status.md`, “First visit”.
- Speed: the stages of `solve()` exist once, in `solveStages`; `stages.ts` computes them one after another (tests), `pool.ts` in several workers. The result must be identical (`tests/pool.test.ts`). `outlets.ts` picks the sockets of a strip.
- `src/data/copy.ts`: copy and paste (Ctrl+C, Ctrl+V, “Duplicate”): a place next to the original, without cables; `App.tsx` handles the shortcuts.
- `src/data/gaps.ts`: missing connections (Cables, Layout, print). `src/ui/shopping.ts`: one shopping list for Parts, PDF and CSV. `src/state/shelf.ts`: previous desks, `src/ui/Crash.tsx`: the error boundary.
- Arranging devices on the desktop (`arrange.ts`) stays as it is: the user rejected monitors in a row and automatic tidying.
- `src/ui/`, `src/three/`, `src/state/`: interface, 3D, state. The view is a single window, `Plan.tsx`: the 3D model at the bottom (`world.ts` for scenes and the camera, `stage.ts` for the renderer) and `Drawing.tsx` with dimensions and handles on top. The print (`PrintSheet.tsx`) takes pictures of the same model from `thumbs.ts` and the same `Drawing.tsx`.
- Models: `model.ts` assembles the scene, `shapes.ts` the shapes of prints, `gear.ts` devices and legs, `materials.ts` wood and print layers. `tests/model.test.ts` guards the match with the parts list.
- Appearance: light theme only, minimalist and realistic, no green; prints are white. Colours and motion times are variables in `styles.css`, the drawing and view are in `drawing.css`. One black main button per screen, touch targets of at least 44 px on a phone.
- Motion: one curve and helpers in `src/ui/motion.tsx`. A new animation must also work with reduced motion (`calm()`).
- Coordinates are always as seen from above: x to the right, y from front to back, z=0 on the underside of the desktop, negative downwards. The view from below mirrors only the drawing.
- Texts: the app is in English and Polish, and both versions stand next to each other where they are used. In the interface write `tr('English', 'Polski')` (`src/i18n/lang.ts`). Everything outside a render (engine, data, store messages, module constants) writes `both('English', 'Polski')` (`src/i18n/both.ts`), so a finished layout carries both and switching computes nothing again; the screen picks one with `inLang`, or with `msg` from `useUnits()` when there are dimensions. Names in a project are stored in English and shown with `nm`, in messages with `quo` or `nom`; a new device, cable or port needs its Polish name in `src/i18n/names.ts`. Numbers in text go through `dec`, word forms after a number through `plural`. Polish must sound natural, not word for word; exact part names and generator settings stay English. The switch is `src/ui/LangSwitch.tsx`. Tests see English only (`tests/helpers/english.ts`), and `tests/languages.test.ts` checks both. `src/data/names.ts` still translates the Polish names in projects saved as version 1.

## Work
- After a change: `npm run typecheck`, `npm test`, and for the interface look at screenshots (desktop, tablet, phone, PDF).
- After a change in the algorithm: compare `npx vite-node scripts/quality.ts 0 8` before and after and run `npx vite-node scripts/random-desks.ts 0 40`, then the same with the word `mixed` (angles, lengths and areas at once) and `tied` (bundles).
- A preview of the example layout from below, with routes and notes: `npx vite-node scripts/layout-preview.ts <file.svg>`.
- After a change in dimensions: `npm run catalog` and `npm run test-set`.
- Small, described commits. Status and gaps: `docs/status.md`. Conventions: `CONTRIBUTING.md`.

## Knowledge graph (graphify)
- `graphify-out/` is a local graph of the code and documents (outside git). When it exists, start questions about the code with `graphify query "<question>"`, `graphify explain "<symbol>"`, `graphify path "<A>" "<B>"` or `graphify affected "<symbol>"`. Ask with names from the code, and check the file before a change: the graph may be out of date.
- After a code change: `graphify update .` (local, without a language model). After a document change: `/graphify --update`, but without Gemini, because it sends the content to Google. For the same reason do not run `graphify label` or `graphify extract`.
- `.graphifyignore` sets the scope. `multibuild-files/` and `my-desk/` never go into the graph.
