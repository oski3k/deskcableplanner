# Improvement series 1

Branch `auto/ulepszenia`. One round (the user shortened the plan from 6 to 3 and then to 1). **Finished.**

## Outcome

Finished after one round and merged into `main`. Tasks A, B (without arranging devices), C, D1, D2 and E went in. A separate verifier checked the interface; D2 was checked by tests and the preview only. Deferred: a ready-made example result on the welcome screen (1.22), the monitor at a large angle (1.8, withdrawn) and the full random tests on the merged code.

## Baseline

- Base: `a961622` (`main` after merging the English version). Tests were measured on `a845865`; `a961622` fixes three text tests and does not change the app.
- `npm run build` with `tsc`: passes, about 8 s. The project has no linter. `npm audit`: 0 vulnerabilities.

## Decisions

1. The base is `main` after the merge rather than the earlier `de20233`. Its interface is English only and has no print beds, as requested earlier. Working on the old `main` would conflict in almost every file.
2. The critic gets a built copy of the app outside the repository, so editing the code does not change the screen mid-review.
3. The browser driver and Playwright live outside the repository, in a temporary directory.
4. Implementers work in their own worktrees, and accepted changes are moved to `auto/ulepszenia`. Tasks do not share files.
5. The simplified grid becomes the default in new projects: the app should give a low-cost plan. Saved projects keep their choice.
6. Arranging devices on the desktop (monitors in a row, symmetrical speakers, tidying after a resize) was withdrawn at the user's request. `arrange.ts` is identical to `a961622`, and positions were compared on 24 sets and in the example. The rest of task B stays.
7. At the user's request fewer tests are run: only those affected by a change.

## Findings

| No. | Finding | Severity | Status |
|---|---|---|---|
| 1.1 | The cable shopping list lacks the cable type; cables are missing from the Parts screen and the CSV file | major | accepted, task A |
| 1.2 | Step drawings in the PDF are too small, labels cover parts | major | accepted, A |
| 1.3 | “Remove edge diamonds marked on the plan” refers to a mark that does not exist | major | accepted, A |
| 1.4 | The second monitor has no video, yet the layout reads like a success | major | accepted, B (data) and A (Layout) |
| 1.5 | A router without network and speakers without audio, with no message | major | accepted, B |
| 1.6 | The default full grid uses twice as much filament | major | accepted, C |
| 1.7 | On a phone, directions in the instructions do not match the rotated drawing | major | accepted, A |
| 1.8 | The second monitor stands at 46° and sticks out past the desktop | major | withdrawn at the user's request: arranging devices on the desktop works as at the start |
| 1.9 | The lamp cable goes around the strip although another socket would do | minor | accepted, D2 |
| 1.10 | The fifth device silently goes to the wall instead of enlarging the strip | minor | accepted, B |
| 1.11 | “Buy” for cables that devices usually have fixed | minor | accepted, A |
| 1.12–1.14 | Part tiles without numbers or signs of being clickable, thumbnails without numbers, inconsistent letters | minor | accepted, A |
| 1.15 | Lids cover the routes right after laying out | minor | accepted, C |
| 1.16 | Bad field values are corrected without a word | minor | accepted, C |
| 1.17 | The “Where to” list allows a network cable between a router and a lamp | minor | accepted, B |
| 1.18 | The simplified grid leaves plates that cannot be screwed down properly | minor | accepted, D2 |
| 1.19–1.21 | Polish text in About, a message covers the view switch, no device labels | minor | accepted, C |
| 1.22 | The welcome screen shows an empty desktop instead of a finished plan | minor | accepted, for round 2 together with a ready-made example result |
| A.1 | Audit: opening a link, a new desk and loading a file permanently delete the previous project | major | accepted, E (after C) |
| A.2 | Audit: a cable to a missing device leaves a permanently white page | major | accepted, E |
| A.3 | Audit: a second tab silently overwrites a newer save | major | accepted, E |
| A.4 | Audit: a failed save goes unmentioned, a damaged save is overwritten | major | accepted, E |
| A.5 | Audit: an interrupted print hangs and comes back by itself after the next layout | major | accepted, E |
| A.6 | Audit: a link pasted in an open tab does nothing | major | accepted, E |
| A.7–A.10 | Audit: no limit on waypoints and link size, print pictures kept in memory, an empty thumbnail | minor | accepted, E |
| T.1 | 7 engine tests fail, laying out takes too long | major | accepted, D2 |
| T.2 | Laying out takes about 30 s: split it over several workers, with lazy distances | major | accepted, D1 |

## Tests

**Baseline (`a845865`): 285 tests, 270 pass, 15 fail.** Two groups at once, 11 min 45 s on a computer that the critic was using at the same time.

- 7 exceeded time limits: `strict-2`, `strict-3`, `mixed-1`, `mixed-2`, `mixed-3`, `example` (cables come out onto the desktop only at the device) and `engine` (connected network).
- 2 tests with Polish expectations after the language change: `locks` (a cut grid) and `cables` (a full strip refuses).
- 6 behaviour mismatches: `bundles` (six cables as one bunch), `under-desk` (the speaker cable), `hidden-cables` (spare length on spools), `simplify-grid` (separate plates without a given place), `plugs-other` and `plugs` (a cable does not start in its port).
- After `a961622`, 7 real engine errors remained; the other time limits came from the load. They were fixed later in the series.

## Notes for the user

- While testing in the browser pane of the Claude app, the auditor overwrote the save at `localhost:5199` with a test project. If you had your own desk there, that copy is gone. Data in Chrome is not affected. Later agents were told not to use that pane.
