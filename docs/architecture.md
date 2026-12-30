# Architecture

Desk Cable Planner is a static web app. Everything, including the layout engine, runs in the browser.

## Technology

| Choice | Reason |
|---|---|
| TypeScript, React, Vite | a static page with no server or account |
| three.js | the 3D model and thumbnails come from the same geometry |
| zustand | small state with undo |
| Web Workers | the interface stays responsive and a computation can be stopped |
| Vitest | the algorithm is tested without a browser |

See [dependencies](dependencies.md) for the full list and licences.

## Modules

| Directory | Role |
|---|---|
| `src/systems` | **System packs**: pitch, plates, channels, mounts and sources. The engine knows only the interface in `types.ts`. openGrid is meant to be another pack; a test on an artificial 28 mm grid guards this. |
| `src/engine` | Pure, deterministic functions with no DOM. A project becomes a list of parts, from which **both** the 3D model and the parts list are made. |
| `src/data` | Device and cable templates, the example desk, automatic wiring and guidance. |
| `src/state` | Project state, undo, saving, links and the layout cache. |
| `src/three` | The 3D model, materials, cameras and thumbnails. |
| `src/ui` | The React interface, the technical drawing, the print sheet and the shopping list. |

## Coordinates

Data is always seen from above, by the person at the desk: x to the right, y from front to back, z = 0 on the underside of the desktop, negative downwards.
The view from below mirrors only the drawing.

## Algorithm

1. Devices that are not pinned go to the place with the smallest sum of distances to whatever they connect to.
2. A cable looks for the cheapest way (A*) over states of cell, direction and distance from the last shape. Bends, tees and crosses
   therefore appear only where a real part fits. A layout goal is a set of weights (`WEIGHTS`) plus a score for the finished draft (`scoreOf`);
   every goal counts cut-outs as a flaw, and “Connected network” also counts separate networks.
3. Cables are taken out and laid again several times, with several starting orders, a fixed random seed and a fixed number of attempts.
4. The channel network is turned into parts, and dynamic programming splits straight stretches to fit the printer.
5. The validator checks the finished result, in the app too. A variant with an error is dropped; if there is no other, it is clearly marked as not to be printed.

This is a heuristic, so the app says “best layout found”.

### Design decisions

- **Our own algorithm.** Off-the-shelf routing libraries know nothing about bend radius, channel fill or real parts. The same data always gives the same result.
- **A separate validator.** It checks the finished result from scratch: cells, joints, mounts and fill. It shares only the formulas for bend, fill limit and cable compatibility with the engine, so it cannot detect a mistake in a formula itself.
- **No server.** There is no account and no cost, and a project never leaves the computer unless the user shares it. Messages from “Share an idea” (`src/state/feedback.ts`, `src/ui/Feedback.tsx`) go straight from the browser to Web3Forms, which emails them to the author; the desk is attached only when the user ticks it.

## Risks

| Risk | Response |
|---|---|
| Fits have not been checked physically | a test set to print before the whole desk |
| No downward load data | no figures given and no load promised |
| A channel is nominally 25.03 mm on a 25 mm grid | parallel channels carry a cost penalty |
| MultiBuild releases its own channels | a new data pack |
| The NC licence of Underware | questions to the authors before publication |
