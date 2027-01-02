# Project status

As of 2026-12-30. What works, what is assumed and what is left.

## Name and addresses

- The app is called Desk Cable Planner (formerly GridRoute). Its name, title, description and address live in `src/config/brand.ts`, and `vite.config.ts` inserts them into `index.html`.
- App: https://www.deskcableplanner.com/ (Vercel). Repository: https://github.com/oski3k/deskcableplanner
- The browser storage key stays `gridroute`; changing it would make saved desks disappear.

## Test results

After improvement series 2 (2025-12-25) all tests pass, including the random, mixed, strict and tied suites. On a busy computer `mixed-0` and `mixed-2` exceed their 240 s limit.
The run and the deferred items are in the [improvement log](improvement-log/series-2.md).

## Languages

- The app is in English and Polish. The switch is in the top right corner: two codes, PL and EN, with a line that slides under the chosen one. On a phone the working header has no room for it, so the choice is in the Project menu.
- A Polish browser starts in Polish, any other in English. The choice is remembered on the device.
- Names are stored in English, so a project or link opens in the language of whoever reads it. Names the user typed stay as typed.
- The print and the CSV file are in the language on the screen. Exact part names and generator settings stay English, as on the pages they come from.
- `index.html` and the metadata for search engines are in English only; there is no separate Polish address.

## Feedback

- “Share an idea” is in the Project menu and the footer; “Report this problem” is on the “No layout found” and crash screens. Messages go through Web3Forms (public access key in `src/state/feedback.ts`) to the author's inbox. There is no captcha, so spam relies on the filter of Web3Forms.

## Step-by-step guidance

- The header has three phases (a bottom bar on phones): Your desk (Devices, Cables, Underside), Layout, and Print and build (Parts, Assembly). The steps of the current phase form a bar above the content, and returning to a phase opens the step viewed last. Layout and Print and build stay disabled until there is a cable. The panel ends with “Back” and a single “Next” button, with a reason next to it when it is disabled.
- A first visit starts with a welcome screen (`Intro` in `App.tsx`): the three phases in three sentences, and a choice between planning your own desk and seeing the example. Nobody who has devices of their own or opens a link sees it. Then comes an empty desk with a power strip and a wall outlet (`freshProject` in `src/data/guide.ts`). The example is also in the Project menu. The app remembers the step.
- The desktop size is asked for once, in the Devices step. Next to it, collapsed, are the shape and thickness of the desktop and the power source with the strip and outlets.
- The example (`sampleProject`) reproduces the author's desk: 1770 × 750 mm, 17 cables, no USB hub, mouse or keyboard. Devices stand where the author arranged them in the app: the computer at the front edge, the strip at the back right with its sockets facing down.
  - The author also provided two DisplayPort cables (3 m and 2 m), the speaker power cable (1 m) and the speaker arrangement: the right one is the main one (power and the jack from the computer), and a single wire runs from it to the left one under the desktop. The app chooses the place of both power bricks together with the cables.
  - The monitor light is powered from the USB of the computer since there is no hub: an assumption. About 100 mm is left beside the computer, where the microphone cable passes.
  - Manufacturers do not give the other lengths, so they are unknown and the app computes the ones needed. The desktop thickness (50 mm), heights, legs, beam and some USB connections are estimated by eye.
  - Tests and `scripts/quality.ts` use a separate, fixed desk from `tests/helpers/bench-desk.ts`.
- Devices: one click adds a device with its typical cables (`addWired`). The order of clicks does not matter. The app reports any power brick, charger or extra socket the user did not choose. A second strip and an outlet are under “Something else”.
- Cables (`src/ui/Cables.tsx`): a list of devices, each with its cables, one per row with its target and length (“auto” is the length the app will compute). A clicked cable shows three fields: what kind, where to and how long. The rest is under “Details”.
  - A selected device leaves only its own cables in the drawing and in 3D, and a selected cable only itself. With nothing selected all are visible.
  - In 3D this step looks from above through a transparent desktop. Before a layout is computed cables run indicatively (`draftShapes`) and devices under the desktop stand in a preliminary place; afterwards the real routes are shown without plates and channels.
  - Changing only the target keeps the dimensions entered by the user. Switching between power and signal asks for a new target.
- Less common settings are collapsed under one “More settings” per step: shared channels, bundles, layout rules and areas to avoid in Cables; the grid and printer dimensions in Underside. The printer choice itself is at the top of Underside, and Layout says which printer the parts are for. In inches, fields and dimensions show fractions to 1/16 (“47 1/4”) and accept them; printer dimensions and part lengths stay in mm. Ports, weight and power are under “More” at each device.
- Layout shows the result, a comparison of variants (parts, mass, problems and warnings, visible cable; always for the grid shown), errors and warnings. Advice is expanded for errors and the first two warnings (on phones for errors and the first warning). The list of cables with lengths, layout changes (place of the strip and power bricks, channels, bundles) and notes are collapsed, and picking something in the drawing opens the right list.
- The length of an owned cable can be corrected in its row in Layout; a button recomputes the layout. When swapping two owned cables is enough, the advice in Layout, Parts, the print and the CSV file say to swap rather than buy (`cableSwaps` in `src/engine/swap.ts`), and there is a button for it. The app never swaps the strip lead or power brick outputs. It does not know whether other cords can be detached from their devices.
- “Print these first” opens Parts, the print and the CSV file (`trial` in `shopping.ts`): one piece each from the person's own list, with settings and what to check. These are the same pieces, so totals do not change. The app does not offer our own STL gauges from `test-set/`.
- Every printed part links to its author's page (`partLink` in `src/ui/GetLink.tsx`, `get` in `PartInfo`): in the card of a part picked in Layout (2D and 3D, plates included), in “Print these first”, at each group and in the details in Parts, in the print with a “Where to get the files” list, and in the last CSV column. The link opens the page, not a file. Generators also get “Copy settings”. Parts to buy have no link. The layout uses four pages at most.
- Everything works on phones, including editing and Undo.

## Working and covered by tests

### Grid and plates

- A grid with the remainder at the edges, an L shape, grommets, obstacles with a margin, cells removed by hand.
- “Simplify the grid” in Layout keeps plates only under channels, holders and spools without recomputing routes: `solve()` gives every layout both grids (`twin`), and `rules.minimalGrid` selects the visible one. Plates that are too small grow (`firmCells`) until they have two screw holes, and the instructions give the position of plates standing apart.
- The parts list matches the 3D model piece by piece. A smaller printer changes the split.
- The engine also works on an artificial 28 mm grid, so openGrid needs a new data pack, not changes to the algorithm.

### Placement and routing

- Placing the strip, power bricks and hub and routing cables on 320 random desks. A separate validator looks for collisions, gaps, overfilling, bends that are too tight and parts too large for the printer.
- “Connected network” (the default goal in new projects): a shared channel with L and C bends, T tees and X crosses instead of separate pieces. Cables are on average a dozen or so per cent longer than with “Shortest cables”. Older projects keep their saved goal.
- The layout is compact for every goal: every millimetre of channel costs, as do detours, channel at the front of the desktop and every new place where cables leave a channel. A cable with a detour above 400 mm is laid again before the others. In the example “Connected network” therefore has about 5600 mm of channel, with only short stretches on top at the devices. Spare cable outside a spool costs the same for every goal. A cable without a given length is exactly as long as the layout needs: it runs under the desktop, nothing is coiled, and the app says how long a cable to buy.
- A cable crosses the desktop edge right at its device (`TOPSIDE` in `ends.ts`): going sideways outside a channel costs more than a new channel, and a variant with a much longer run of this kind is not shown. When there is no way through under the desktop, the cable runs sideways behind the edge, below the top surface, and the layout lists it in the notes (`behind-edge`). Over the desktop itself it may only go to a grommet (`on-desk`).
- A cable that only just reaches stays under the desktop. Only one that does not reach there at all runs without a channel: first along the back edge at half its thickness (`rim` in `freePath`), and over the top only when even that is too far or there is no room for the plug behind the desk. Cables that the user placed outside a channel also stay, such as the short USB-C from the dock to the laptop in the example.
- In the Cables step in 3D, stretches under the desktop show through the wood, and only those outside it have full colour.
- A device at the front near a side (up to 400 mm from the side and closer to it than to the back) gets its cable over the side edge (`SIDE` in `ends.ts`). The same happens at the back when the strip or another device under the desktop blocks the back edge (`SHUT`). The layout and instructions say so (`side-exit`), because there may be a wall at the side. A channel behind a leg, towards the side, does not count as knee room.
- Cables that came out onto the desktop or take a detour are laid again before the others, up to five times (`UNTANGLE` in `solve.ts`). A variant with a cable on the desktop or a channel near the knees is dropped when a layout without them is known, so sometimes only one variant remains.
- A cable that only just reaches does not hang in a long stretch under the desktop merely to gain some slack: a piece above 300 mm (`HANG_SAY` in `solve.ts`) counts as missing slack when its path is chosen. If one remains, the notes list it (`hanging`). A further variant that hides clearly less spare length than the best layout is not shown.
- `scripts/cable-visibility.ts` measures how much of each cable is visible on the desktop and loose under it, and whether anything sticks out past the desk.
- Devices with an automatic place are moved together with the cables (`settle` in `solve.ts`): the app tries different places and bundle crossings, lays only the affected cables again and keeps a change when the whole layout is better. It never moves a device further from the area the user chose.
- Every mouth gets a real arc to the plug (`src/engine/bend.ts`): how much the cable turns and whether it stays within the allowed bend. A turn above 90° and an arc too tight for a thick cable cost the most. The drawing shows the same arc.
- A cable enters a channel facing its plug when there is room: the sharper the turn at the mouth, the more it costs, and finished routes are polished further by shifting mouths and shared stretches. Polishing must not bring more cable onto the desktop than the choice of variants allows. `scripts/cable-entries.ts` measures this: on 40 random desks, before the latest fixes, entries off by more than 45° fell from 63 to 17, and by more than 75° from five to one.
- For every goal a cable enters a channel through an open end, a T or an X. A side cut-out remains only for a cable with no other way, and the notes say so. A loose stretch over someone else's channel costs, so it is rare but not forbidden.
- Neighbouring devices are also connected by a channel, and directly only when one does not fit. Cables are covered from plug to plug: a visible stretch costs many times more than the same stretch in a channel. This makes cables longer (by about 15% on random desks) and adds bends.
- Power is kept away from data; cables can be paired.
- Locked stretches stay in place after recomputing.
- The same rules are checked on 80 random desks with given lengths, areas and no strip, and on another 80 that add angles, risers and arms.

### Layout modes

- Smart layout (`rules.mode: 'smart'`, the default in new projects; saved projects keep their choice): `src/engine/groups.ts` assigns each cable to the left, centre or right side of the desk by the device it serves. Cables of one side share channels, while sharing with another side is much more expensive but not forbidden, because in a narrow passage it may be the only way. On 40 random desks cables from different sides share 18 channel cells instead of 96, with the same number of cables routed. In the example the computer and strip leave little room, so some stretches stay shared.
- The choice before laying out: smart, several cables in one channel, or each in its own. It is in Cables under “More settings” and in Layout, and a single cable may have an exception (`Cable.solo`). Separate channels may only cross through an X.
- The place of the strip, power brick and hub: anywhere under the desktop, in one of 9 areas, or fixed. The area is respected in every variant; when a device does not fit, it goes nearby with a warning. In Layout it can also be dragged.
- Devices under the desktop have the option of an automatic place, ticked by default. Unticking keeps the device where it stands and reveals its position and rotation. A power brick and charger show the lengths of both cables right below.

### Cable lengths, spools and coils

- The length of a cable you own: the app computes the real path from port to port and arranges devices under the desktop so that the cable reaches. When it does not reach through a channel, a shorter path outside is tried. When that is not enough, the layout has an error with the missing length and advice on what to buy or swap. Excess from 300 mm goes onto spools or, failing that, into a loose coil under the desktop. If there is no room for a coil either, the app says so.
- A loose coil lies right at a channel or holder (`tie` in `Coil`), and the instructions give its number: the strap goes through the gap behind that part. A plate lies flat on the desktop and cannot hold a coil. `tie` is empty only when no side of the coil touches a channel or holder (guarded by `validate.ts`); the notes (`coil-loose`) and instructions then suggest an adhesive clip.
- Spools: Underware Cable Spool 3×3 and 3×6 (JoshPrints, MakerWorld). A spool stands on the route: the cable enters along the straight side, winds and goes on in the channel. Each spool winds one cable. Other cables that may run together can at most pass straight through, so two spools side by side serve two cables. A large excess is split over 2–4 spools. Only when there is no room on the route does a spool stand beside it, at a channel mouth. A loose coil remains for cables that are too stiff, heat up too much or have more excess than four spools hold. The notes give the reason.
- Power cords go onto spools too, but a heat estimate limits the length on a spool: device power (for a strip, its limit), conductor resistance per IEC 60228 and at most 15°C of wall heating. The app warns about it and advises a shorter cord. Low voltage keeps the 200 W threshold.
- Hiding spare cable (spools, channels between neighbours and drops) is a switch in the under-desk settings, on by default. Switched off, strapped coils return.

### Drops and bundles

- Drops to the floor and wall (`src/engine/drops.ts`): cables that may run together go down together. They go in a hook-and-loop sleeve; the printed chain is not used, because the user rejected it. A cable too short for the shared drop stays out of it and is listed in the notes. A cable that would be over 1.5 times longer through the shared drop than its own (`FAR`, with at least 30 cm of detour) gets its own sleeve nearby, such as a network jack right behind the router.
- Bundles (`src/engine/bundles.ts`): at least two cables from one device can be tied into a sleeve. They then run together and cross the desktop in one place: through a grommet, over the back edge or straight up from the floor. They spread out only at the channels. The app offers this in Cables for every device with at least two cables and ties nothing by itself. A single cable can be taken out. The same is in Layout. The sleeve appears in the parts list, the 3D model, the drawing, the instructions and the print.
- A cable that is too short or does not fit the grommet stays out of the bundle, and the layout says so. One that only just reaches stays tied.
- The example has three bundles: left monitor, centre monitor and dock. The USB-C from the dock to the laptop lies on the desktop, so it is not part of one.

### Screws and variants

- Screw length depends on the desktop thickness (`src/engine/screws.ts`): the usual 15 mm, or 12 mm for a thin desktop, the same in the list, instructions and model. When even that is too long, all of them plainly say not to drive screws and suggest gluing, without a load rating. Such screws appear in Parts, the print and the CSV file under “Do not use”, without a quantity, and glued mounting replaces them in the shopping list. The shorter lengths and the 3 mm margin under the tip are our assumptions (`dims.ts`).
- `firstOf` in `solve.ts` sets the final order of variants from finished layouts with both grids: the best one for the person's goal stays first unless a similar one has clearly fewer warnings, fewer parts or less filament, and no more of anything. `nameThem` gives names that say what a variant is best at and never repeat. The numbers for comparison are in `Solution`: `metrics`, `warnings`, `exposed`.
- The validator also runs in the app: a layout with an error is never shown as finished.

### Connections

- Power from a strip or straight from an outlet. The change moves cables both ways and says how many sockets are needed.
- Adding a cable: from what, to what, which one and how long. The app suggests the template and ports, and adds a missing port and says so.
- Typical cables (`src/data/autowire.ts`), added with a device or with a button in the Cables step: power, monitors, a dock with a laptop, audio, USB devices, network and a tablet on a charger. Keyboards and mice are skipped because they are often wireless. Cables of a dock without a laptop move to the computer.
- A monitor can take two video cables (`feeds`, `setFeeds` in `guide.ts`) when it shows two pictures side by side. It gets the second one only after every monitor has its first. The 49-inch preset starts with one and says where to choose two.

### Arranging devices

- A device on the desktop or with a mount of its own rotates by any angle about its centre. Ports, plugs and collisions use its real outline. Collisions take height into account: a keyboard under a screen is fine.
- A new device finds a free place by itself, and a second monitor stands beside the first, facing the person at the desk.
- When two monitors do not fit, the app moves the first one, unless the user has already moved it.
- A laptop can stand closed in a vertical stand (`upright`, `stood` in `guide.ts`). Its ports lie one above another on the edge that faces the back, and cable length includes their height.
- Every device offers only the places where it can reasonably be (`PLACES` in `presets.ts`): a laptop or a keyboard only on the desktop, a monitor on the desktop or the wall, a computer anywhere. With one place the question is not shown. A device saved somewhere else stays there, with a hint. One preset serves all places: the separate “Desktop PC on the desk” is read from old saves but no longer offered, and a dock starts under the desktop.
- `moveTo` in `guide.ts` moves a device to another place. On the wall it hangs above the desk in a free spot (`hang` in `arrange.ts`), a monitor takes its camera along, and under the desktop a device of 3 kg or more gets its own mounting instead of a printed holder.
- Devices on the wall (`heights.ts`): outlets sit in the wall (`flush`), everything else hangs in front of it. A monitor gets a wall arm by itself, other devices a shelf on brackets (`wallMount` in `gear.ts`), a strip and a lamp are screwed to the wall. Cables go down behind the rear edge, or through a grommet when the desk touches the wall. On a standing desk they have slack for the lowest position, and a device in the way of the moving desktop gives a warning.
- A monitor arm clamp also takes up space under the desktop, and channels avoid it.
- Cable length includes the height of the monitor above the desktop and the path behind the screen to the arm clamp.
- Wall outlets and wall devices follow the wall when the desktop depth or gap changes, also in older saves (`onWall` in `connect.ts`).
- Changing the desk size removes waypoints and locks outside the grid and says so (`fitDesk` in `connect.ts`). If such a point comes from a file, the layout reports an error with the name of the cable.

### Saving and sharing

- Saving, loading and links restore a project unchanged. Undoing to the previous project also returns its ticked steps, and deleting a cable or device removes the locks, pairs and bundles that referred to it.
- A project remembers the chosen variant and the layout for which something was ticked (`chosen`, `built`: fingerprints from `src/engine/imprint.ts`, in storage, files and links; links omit `built`). A ticked step and a mounted part count only for the same content and place, while print counters stay with the kind of part.
- The eight most recent layouts are kept in IndexedDB (`src/state/cache.ts`), so a refresh does not recompute them. The key contains a hash of the engine code from build time. A project file does not carry the layout: another engine version may produce a different one, and the app then says so.
- After a change of step the keyboard focus goes to the title of the new screen, Esc closes menus, and Undo works in number fields too.
- The repository, its history and the built app contain no third-party models.
- Sides have the same names in the list and instructions, seen from above or below.

## Checked by hand on screenshots

Desktop, a 1024 px tablet, a 390 px phone, printing to PDF, millimetres and inches. Chromium only.

## Appearance and motion

- The only theme is light, whatever the system setting. Prints and PDFs are white.
- The drawings from above and below and the 3D view are the same model: a wooden desktop, prints with visible layers, threads, channel profiles, devices. Dimensions, a ruler and labels lie on top.
- On phones the three phases are in the bottom bar and the steps of the phase below the header. In steps with a form the drawing is at the top, and in Layout and Assembly the desktop stands vertically.
- The picture first appears in a quick version and smooths its edges after a moment of stillness. There are no shadows, because they flickered and slowed the view down.
- Animations are off when the system asks for reduced motion.
- Without WebGL a flat drawing remains, and parts get plain drawings (`PartDraw.tsx`). The same drawings replace part pictures and print pictures when the browser scrambles what a page reads from a canvas (Firefox with `privacy.resistFingerprinting`; `scrambled.ts`).
- The picture never exceeds the largest size the card reports. With that Firefox setting it is 2048 px, so on a wide window the desk is slightly less sharp.
- The print of the example desk has 44 steps on 38 A4 pages: ordinary steps go two to a page, and a step with many numbers gets a full-width drawing. Without a graphics card preparing the pictures takes about 2 minutes; it has not been measured on an ordinary card since this change.

## Performance

- The renderer (`src/three/stage.ts`) measures how long the card takes per frame and picks one of five quality levels in motion. After stopping, the picture always reaches full resolution. On a capable card the level does not change and the still picture is practically the same as before.
- When the browser draws without a graphics card (“Microsoft Basic Render Driver”, SwiftShader), the renderer recognises it by name: it starts at a lower level, shifts a finished picture instead of computing a new one, takes the desktop grain from an image and computes the exact picture in bands, from 24 samples instead of 96. In motion the picture is then clearly softer, and the model refreshes about 10–30 times a second.
- Part geometry, shaders and cable outlines are cached, and collapsed cards are not built. A project is saved 250 ms after the last change and at once when the tab is closed or hidden.
- The clock of the card itself measures frame time (`EXT_disjoint_timer_query_webgl2`), with the page as a fallback. The page clock overestimated on fast monitors, so frames were skipped and a capable card sometimes ended up in the mode for weak ones.
- The mouse wheel changes only the target, and the frame reaches it frame by frame (`chase` in `motion.tsx`), in 2D and 3D.
- A grabbed 2D drawing moves as a finished layer. It gets its new `viewBox` after release, and `Drawing` and its scale-independent parts are memoised.
- A dragged device is visible at once, and the project and side panel get the change every 120 ms and on release (`stir` and `settle` in `Plan.tsx`).
- Occasional longer frames remain (about 50–210 ms) on a change of step and with lids on a slow computer.

## Assumptions

- Parts: Original Octagon plates and Underware 2.0 channels. The new MultiBuild plates have no thread and are not supported.
- A device in a printed holder rotates only by 90°, because the holder has to fit the grid. Outlets are on the wall behind the desk.
- The monitor arm clamp (60 × 90 mm) and the new device templates have typical, not measured, dimensions. So do the vertical laptop stand (110 mm wide) and the 49-inch monitor (1200 × 350 × 525 mm, 1800 mm curve). Some such monitors have a 1000 mm curve and a deeper foot.
- Heights on the wall are typical values for the user to correct: a monitor 120 mm and other devices 300 mm above the desktop, a strip 450 mm and an outlet 300 mm above the floor, with 90 mm behind a device for plugs. The wall arm and shelf are drawings, not parts to print, and the app gives no load rating for them. The 3 kg threshold for your own mounting is our caution, not a measurement.
- By default the person sits in the middle, 250 mm in front of the desktop. The marker can be moved.
- At most 3 cells between snaps. This is our caution, because the authors do not give a spacing.
- The largest plate is 12 cells. The generator limit has not been checked.
- Filament mass is an estimate from dimensions, without supports and waste.
- Device dimensions, cable diameters and bend radii in the templates are typical values. Replace the device dimensions with your own. Cable diameter, radius and plugs are not entered in the app: they follow from the chosen kind, and values from old projects stay.
- A cable that “only just reaches” is as long as its path but lacks the full slack at both plugs (100 mm each by default).
- Port heights above the desktop and floor follow from the height and place of the device, not from a measurement. Cables to the floor and wall are computed for the highest position of the desk, so they have slack when it is lower.
- Spool: the author gives neither height nor capacity. The 27 mm height, wall and core are estimated from the preview on the page, and the cable fill (70%), 200 W threshold, 15°C of heating and heat transfer (10 W/m²K) are our caution, not a measurement. We also assume that the spool base joins a channel of any height, and that the lids may form a step. Measure a print and correct `spool…` in `dims.ts`.
- Bundle sleeve: an ordinary split sleeve, bought. The diameters and spare room (cables take at most half of the section) are assumptions, not manufacturer data. Cables gather into a bunch 45 mm behind the device.
- In a bundle power may lie next to data, because it is a conscious choice of the user. The layout warns about it. Pairs set to be apart stay apart.
- Short hops (`hop` in `router.ts`, `isHop` in `lengths.ts`): a cable with up to 225 mm under the desk (350 mm when it would get a lone one-cell channel) runs directly, without a channel. Loose cables pass over the lids of other channels (`duck` in `loose.ts`), and the instructions say which lid to fit first (`crossed` in `mouths.ts`).
- Known regression after merging the new layout generator: on the test desk one cable has 231 mm in view (the limit is 150), and on mixed desk 401 one cable hangs for about 800 mm with only 50 mm of channel. Both layouts pass the check. A cable leaving a spool beside the route may turn by up to about 46° at one point (the limit is 40°). The three tests are marked `it.fails` in `hidden-cables.test.ts`, `hanging-cables.test.ts` and `short-hops.test.ts`; remove the mark once the generator is fixed.
- A cable on a spool may bend to 4 diameters, and a power cord to 3 diameters on the inside (HD 516, fixed installation). Manufacturers' recommendations vary widely, so the app says so.
- A loose coil is drawn as a circle with a radius no smaller than the allowed bend of the cable. Its strap is indicative and not on the list of prints.
- “Best layout found” is the best of many attempts, not proof that no better one exists.

## First visit

- The welcome screen shows `src/assets/example.webp`, a picture of the example, and links show `public/preview.jpg` (1200 × 630). Both are screenshots of the app's own 3D view of the example. After a visible change of the example or of the models make new ones: open the example, choose 3D, and capture the drawing at double density on the page background.
- The layout of the example is computed during the build (`scripts/ready-example.ts`, the plugin in `vite.config.ts`) and loaded as its own file, so it opens at once. It adds about 7 s to the build. In dev mode the example is computed as usual.
- The guided tour (`src/ui/Tour.tsx`, `src/state/tour.ts`, geometry in `src/ui/tourPlace.ts`) starts once, over the first finished layout, unless parts are already ticked. “Show the tour” in the Project menu repeats it. It lights up real controls, which work during the tour.

## Analytics

- `src/state/tracking.ts` sends to Google Analytics: `reached_intro`, `reached_devices` … `reached_assembly` (once per visit, the funnel), `step_view`, `ui_click` (`label`, `area`, `step_name`, `link`), `device_added`, `cable_added`, `drawing_used`, `layout_computed`, `layout_failed`, `left_page` (`step_name`, `furthest`), `app_error`, `app_crash` and named actions such as `share_link_copied`, `csv_downloaded`, `print_clicked` and `assembly_finished`.
- The tour adds `tour_started` (`asked`: yes or no), `tour_finished` and `tour_skipped` (`tour_step`: the stop it ended on).
- `device_added` is sent once per click; `came_with` counts the devices added along with it, such as a laptop's charger. Before 2 January 2027 such clicks were not counted at all.
- To see the parameters in reports, register them as event-scoped custom dimensions in GA (Admin, Custom definitions).
- Names typed by the user are masked and field values are never read. There is no cookie consent banner.

## Not checked physically

- Nothing has been printed. No dimension has been measured on a real part.
- Whether the Underware snap fits today's plate from the Original generator.
- Downward load capacity. Nobody publishes it, so the strip and heavier devices get a warning about a second fixing.
- Field names in the plate generator may have changed. They come from public pages, without logging in.
- Safari, Firefox and a real phone.

## Known limitations

- In the example the wire between the speakers takes a detour of about 700 mm, because it avoids the strip and the arm clamp, and it shares a channel with the video cable of the left monitor. The search is not exact: different seeds give layouts whose scores differ by a few per cent.
- A very large desktop takes long: 4000 × 3000 mm with 8 cables is about 50 seconds. It can be stopped.
- The app does not hide a cable on the desktop between the edge and a monitor. Turning ports towards the edge or a grommet helps.
- A few centimetres of cable remain between a plug and the channel mouth: the connector itself and the arc. Sockets on a strip are closer together than tees, so two cables share one mouth.
- Laying out the example takes about half a minute, up to a minute on a busy computer, because the app moves power bricks together with cables and the route search also looks for spool places and channel entries deeper than the first row.
- A cable over the desktop and to an outlet takes the shortest path at the edge, without avoiding things on the desktop. Its length has slack.
- Port height above the desktop is an assumption: 44% of the height for a monitor, at most 60 mm for other devices.
- Crossings of two separate channels are avoided, not built as a bridge.
- S, Y, diagonal and Branch Split shapes are in the catalog, but the planner does not use them: their outlines are not confirmed.
- The 3D models are our own, made from dimensions. Small details (latches, thread chamfers, device shapes) are indicative.
- Projects saved as version 1 (with Polish names) get English names once, on first opening. Names outside the table in `src/data/names.ts` stay.
