# Research

Findings as of 2026-12-23. Dimensions and their certainty are listed in the [part catalog](part-catalog.md), which is generated from the app data.

## MultiBuild has two generations of parts

| | Original | Default (“Simplicity Update”) |
|---|---|---|
| Plate | Octagon Plate (formerly Multiboard Tile) | Medium Plate / Large Plate |
| Large holes | octagonal, threaded | squarer, **not threaded** |
| Generator | `/tools/octagon-plate-generator-pro` (the link given in the brief) | Plate Generator |
| Underware 2.0 snap | designed for this plate | compatibility not documented |

**Decision:** Desk Cable Planner plans for the Original Octagon Plate. It is the generator named in the brief and the plate Underware 2.0 was designed for.
MultiBuild states that only some of the old parts work with the new plates, without saying which.

Sources: [Simplicity Update](https://multibuild.io/knowledge-hub/simplicity-update-1010),
[Original generator](https://multibuild.io/tools/octagon-plate-generator-pro).

## Plates

- 25 mm grid (1 MU). A large hole sits in the middle of each cell, a small one where four cells meet.
- The generator offers 16 border layouts. A side without a border has teeth with small holes, on the right and at the top.
- **Real size:** 25·n with borders, 25·n + 8 mm with teeth. The generator shows 100 mm and 108 mm for 4 cells.
- Contradiction: the public project [multiboard-parametric-stacked](https://github.com/asciipip/multiboard-parametric-stacked)
  gives 7.32 mm from its geometry and 8 mm in its description. We use 8 mm, which matches the generator and is safer for the printer bed.
- The 6.4 mm thickness comes from the same project (its author reports measuring the official remixing files). A comment in Underware says “6 mm”.
- Mass: the documentation gives 80.55 g for an 8×8 plate, or about 1.26 g per cell.

## Mounting upside down

- A plate lies flat under the desktop, held by four 4.0 × 15 mm screws in the small corner holes
  ([Plate mounting](https://multibuild.io/knowledge-hub/plate-mounting-1007)).
- “Weight bearing” snaps hold in one direction and are meant for walls. They are not suited to a downward load.
- Underware channels are held by the Threaded Snap Connector, with a 3 mm gap from the plate.
- **Nobody publishes a downward load rating.** The app does not invent one, and it does not warn about hanging devices under the desktop.

## Cable routing

MultiBuild has no channels of its own yet. “Cable Management” and its generator are on the
[roadmap](https://multibuild.io/knowledge-hub/roadmap-1012), first as a beta for members.
The channels are therefore **Underware 2.0** (Hands on Katie and BlackjackDuck, CC BY-NC-SA 4.0). Dimensions were read from the
[public code](https://github.com/AndyLevesque/QuackWorks) and stored as numbers. No code was copied.

The Underware authors now recommend openGrid and call the Multiboard version “legacy”. This is why the system is a
replaceable data pack in Desk Cable Planner (`src/systems`).

## Licences

| Topic | What the source says | Effect in Desk Cable Planner |
|---|---|---|
| Original files | must not be shared or copied | no files included; a test guards the repository and the build |
| Links | no collections of more than 100 links, files **or references** to projects; single links are allowed | a few links to tools and documentation, parts described by name |
| Website | no scraping, bulk downloading or recreating the generators | pages read one at a time |
| Brand association | must not suggest an affiliation | the app states that it is unofficial |
| Selling prints | requires a commercial subscription | outside the scope of the app |
| Underware | CC BY-NC-SA 4.0: attribution, non-commercial, share alike | shown with every part |

Sources: [licence](https://multibuild.io/license) (full text of 2025-12-19), [terms](https://multibuild.io/terms-conditions) (2026-08-28).

### Open questions for the authors

Before publication:

1. **MultiBuild:** is a planner's parts list a “collection of references to projects” once it exceeds 100 items?
2. **MultiBuild:** may the names “MultiBuild” and “Multiboard” be used to describe the tool?
3. **MultiBuild:** are simplified indicative models made from dimensions acceptable?
4. **Hands on Katie and BlackjackDuck:** do they agree to the parameters of their generators being listed?

Before any revenue, including advertising:

1. **MultiBuild:** the licence covers selling prints but says nothing about apps. Its definition of personal use excludes income from advertising and paid access.
2. **Underware:** the NC licence excludes commercial use. A separate permission or different channels would be needed.

This is a description, not legal advice.

## Other planners

| | Strengths | What it does not do |
|---|---|---|
| [UnderPlan](https://github.com/francycalle/underplan) (MIT) | Multiboard and openGrid, live collisions, parts list, CSV | no automation, 3D or ports; the state is lost on refresh |
| [Underware Planner](https://github.com/mars-3dprints/underware-planner) (MIT) | A* cable routing, waypoints, cable length, saving | openGrid only, no 3D, ports or printer |
| [Underware Customizer](https://github.com/fabbarix/underware-builder) (MIT) | 3D preview and STL files in the browser | 42 mm Gridfinity grid, manual layout |

No planner named “Cable Planner” was found. No code from any of them was used. The running apps were not tested; the descriptions come from their READMEs.

## Worth measuring

The app works without this, but a measurement turns an assumption into a certain dimension. Put the files in `multibuild-files/`:

1. Octagon Plate 4×4 without borders, from the Original generator: thickness and tooth (6.4 and 8 mm).
2. Underware Snap Connector for Multiboard: does it fit into a printed plate?
