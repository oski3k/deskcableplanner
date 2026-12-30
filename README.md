# Desk Cable Planner

**Open the app: [www.deskcableplanner.com](https://www.deskcableplanner.com/)**

An under-desk cable planner for the MultiBuild (Multiboard) system. You enter your desk, devices, cables and
3D printer. Desk Cable Planner routes the cables on a 25 mm grid and gives you a list of parts to print and step-by-step assembly instructions.

![Best layout found for the example desk, seen from below](docs/img/layout.jpg)

> **Early version.** Nothing has been printed yet, and no dimension has been checked on a real part.
> Print the [test set](test-set/README.md) before you print a whole desk.

Desk Cable Planner is **unofficial**. It is not made or endorsed by MultiBuild or the Underware authors, and it contains none of their files.

## What it does

- Adds a device together with its typical cables, which you can then change.
- Works out how long each cable has to be. If you enter the length you have, it tells you when the cable is too short.
- Finds places for the power strip, power bricks and USB hub under the desk, and routes cables through shared channels. Devices without a fixed place are moved together with their cables until the whole layout improves.
- Winds spare cable onto spools and leads cables down to the floor together.
- Splits parts to fit your printer.
- Shows the result from above, from below and in 3D, and prints it or saves it as a PDF.
- Runs in the browser, with no account or server of its own. “Share an idea” in the Project menu sends a message to the author by email through Web3Forms. Interface in English and Polish, in millimetres or inches.

The result is the best layout found in many attempts, not proof that no better one exists.

| Cables | Parts | Assembly |
|---|---|---|
| ![Choosing where each cable goes](docs/img/cables.jpg) | ![List of parts to print](docs/img/parts.jpg) | ![One step of the assembly instructions](docs/img/assembly.jpg) |

## Running it

To use the app, open [www.deskcableplanner.com](https://www.deskcableplanner.com/). To run it on your own computer, you need the code and Node.js 22.12 or newer.

```bash
git clone https://github.com/oski3k/deskcableplanner.git
```

```bash
cd deskcableplanner
```

```bash
npm install
```

```bash
npm run dev
```

Open the address shown in the terminal. The start screen lets you plan your own desk or see a finished example.

| Command | What it does |
|---|---|
| `npm run build` | builds the static version into `dist/` |
| `npm run preview` | serves the built version |
| `npm test` | runs all tests, including hundreds of random desks (slow: from several minutes to half an hour, depending on the computer) |
| `npm run typecheck` | checks types |
| `npm run my-desk` | lays out a desk described in [`my-desk/desk.json`](my-desk/README.md) |
| `npm run catalog` | regenerates the [part catalog](docs/part-catalog.md) |
| `npm run test-set` | regenerates the [test set](test-set/README.md) |

## Project structure

| Path | Contents |
|---|---|
| [`src/engine`](src/engine) | the layout engine: pure, deterministic, with no DOM |
| [`src/systems`](src/systems) | system packs: pitch, part catalog, dimensions with their sources |
| [`src/data`](src/data) | device and cable templates, the example desk, guidance |
| [`src/ui`](src/ui), [`src/three`](src/three), [`src/state`](src/state) | interface, 3D view, project state and saving |
| [`tests`](tests) | tests, with shared helpers, fixtures and random desks |
| [`scripts`](scripts) | generators and tools for measuring layout quality |
| [`docs`](docs) | documentation |
| [`test-set`](test-set) | gauges and parts to print before a whole desk |

## Limits

- It plans for Original Octagon plates and Underware 2.0 channels. The newer MultiBuild plates have no thread and are not supported.
- Nobody publishes how much weight these parts hold when hung upside down, so Desk Cable Planner gives no figure. Give the power strip and heavier devices a second fixing.
- Many device sizes, cable diameters and bend radii are typical values. Replace the device sizes with your own.
- So far it has only been checked in Chromium, not in Safari, in Firefox or on a real phone.

## Documentation

- [Architecture](docs/architecture.md): modules, algorithm, design decisions and risks
- [Project status](docs/status.md): what works, what is assumed, what is left
- [Part catalog](docs/part-catalog.md): every dimension with its source and certainty
- [Research](docs/research.md): findings, licences and open questions for the authors
- [Dependencies](docs/dependencies.md): libraries and tools with their licences
- [Improvement log](docs/improvement-log/series-2.md): reviews of the app and what came of them

To work on the code, read [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

The Desk Cable Planner code is under the [MIT licence](LICENSE).

It does not cover the parts Desk Cable Planner plans for. You get those from their authors, under their own terms: Underware 2.0
(Hands on Katie and BlackjackDuck) is CC BY-NC-SA 4.0, and the plates are under the MultiBuild licence. The app shows the
author and licence of each part. Product names belong to their owners.
