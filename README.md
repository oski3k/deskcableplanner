# GridRoute

English | [Polski](README.pl.md)

An under-desk cable planner for the MultiBuild (Multiboard) system. You enter your desk, devices, cables and
3D printer. GridRoute routes the cables on a 25 mm grid and gives you a list of parts to print, print beds and
step-by-step assembly instructions.

![Best layout found for the example desk, seen from below](docs/img/layout-en.jpg)

> **Early version.** Nothing has been printed yet, and no dimension has been checked on a real part.
> Print the [test set](zestaw-probny/CZYTAJ.md) (in Polish) before you print a whole desk.

GridRoute is **unofficial**. It is not made or endorsed by MultiBuild or the Underware authors, and it contains none of their files.

## What it does

- Adds a device together with its typical cables, which you can then change.
- Works out how long each cable has to be. If you enter the length you have, it tells you when the cable is too short.
- Finds places for the power strip, power bricks and USB hub under the desk, and routes cables through shared channels. Devices without a fixed place are moved together with their cables until the whole layout improves.
- Winds spare cable onto spools and leads cables down to the floor together.
- Splits parts to fit your printer.
- Shows the result from above, from below and in 3D, and prints it or saves it as a PDF.
- Runs in the browser, with no account or server. Interface in English and Polish, in millimetres or inches.

The result is the best layout found in many attempts, not proof that no better one exists.

| Cables | Parts | Assembly |
|---|---|---|
| ![Choosing where each cable goes](docs/img/cables-en.jpg) | ![List of parts to print](docs/img/parts-en.jpg) | ![One step of the assembly instructions](docs/img/assembly-en.jpg) |

## Running it

You need Node.js 22.12 or newer.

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
| `npm test` | runs all tests, including hundreds of random desks (takes a few minutes) |
| `npm run typecheck` | checks types |

## Limits

- It plans for Original Octagon plates and Underware 2.0 channels. The newer MultiBuild plates have no thread and are not supported.
- Nobody publishes how much weight these parts hold when hung upside down, so GridRoute gives no figure. Give the power strip and heavier devices a second fixing.
- Many device sizes, cable diameters and bend radii are typical values. Replace the device sizes with your own.
- So far it has only been checked in Chromium, not in Safari, in Firefox or on a real phone.

## Documentation

The documents and code comments are in Polish.

- [What works, what is assumed, what is left](docs/03-stan.md)
- [Part catalogue with sources and confidence of each dimension](docs/katalog-czesci.md)
- [Findings, licences, questions for the authors](docs/01-ustalenia.md)
- [Plan, decisions and risks](docs/02-plan-i-ryzyka.md)
- [Libraries and tools](docs/04-narzedzia.md)

## Licence

The GridRoute code is under the [MIT licence](LICENSE).

It does not cover the parts GridRoute plans for. You get those from their authors, under their own terms: Underware 2.0
(Hands on Katie and BlackjackDuck) is CC BY-NC-SA 4.0, and the plates are under the MultiBuild licence. The app shows the
author and licence of each part. Product names belong to their owners.
