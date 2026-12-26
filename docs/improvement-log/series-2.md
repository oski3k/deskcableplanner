# Improvement series 2

Branch `auto/ulepszenia`, from `38cc6d2`. Exactly one series. **Finished.** Previous: [series 1](series-1.md).

## The example desk: do not change

- Data: `src/data/sample.ts` (`sampleProject`, `SAMPLE`, `isOldSample`). It uses the templates in `src/data/presets.ts` (`DEVICES`, `CABLES`, `ARM`, `printer`) and `emptyProject`, so changing a template can change the example too.
- `openSample` in `src/state/store.ts` opens it.
- Frozen copy: `tests/fixtures/example-desk.json`, guarded by `tests/example-data.test.ts`. SHA-256 of the copy: `ab264137a9cf20f60a1e209dc3b5ed41675564deda395bdc8966e31a48775b3d`.
- Starting screenshot: [example-before.png](screenshots/example-before.png).

## Baseline and result

- Build with `tsc`: passes. The project has no linter. `npm audit`: 0 vulnerabilities.
- Before: 357 tests, 353 pass, 4 exceeded the time limit on a busy machine (`mixed-0`, `-2`, `-3` and `example`: cables come out onto the desktop only at the device). None returned a wrong result. 50 minutes on two processes.
- After: 423 tests with the last fix. In the full run (418), 416 passed, and `mixed-0` and `mixed-2` exceeded 240 s. Run separately they pass in 185 and 209 s, so the load was the cause. Build, types and a walk through the app on a computer, phone and tablet: no regressions. The example has identical data and a result of 87 parts, 2.40 kg and 17/17 cables ([example-after.png](screenshots/example-after.png)).

## Decisions

1. The subagent roles from the previous series are in `.claude/agents/` and stay.
2. The critic gets a built copy of the app outside the repository, without access to the notes.
3. The tools in [`tools/`](tools/README.md) now also work on Linux.
4. K1, K2, K8 and T2 have a common cause: the app does not know which layout the user is building. The project remembers the chosen layout, the finished result stays in the browser, and a tick depends on the content of the step.
5. Order: A, B and D in parallel in separate worktrees, then C, because it uses the changes from A and B in the same files.
6. A project file does not carry the finished layout, only a fingerprint of the chosen one. The engine is deterministic, so the same version of the app reproduces the same layout; in another version the app says that the layout has changed.
7. A clearly better layout comes first: fewer warnings, or at least 10% fewer parts or less filament, with no loss elsewhere. Between similar layouts the user's goal still decides.
8. The trial (“Print these first”) consists of pieces from the user's own list, not a separate set: nothing is printed twice and no third-party files are distributed.
9. The screw lengths of 12 and 16 mm and the 3 mm margin under the tip are assumptions (`assumed` in `dims.ts`).
10. Small findings from the final check that were not caused by the series went to “Deferred”.

## Findings

All were fixed, verified and merged unless stated otherwise.

| No. | Finding | Severity | Status |
|---|---|---|---|
| K1 | The chosen variant is lost on refresh and in a file, and ticked steps move to another layout | blocking | fixed |
| K2, T2 | Ticked steps stay after a layout change although they cover other parts | major | fixed |
| K3 | The default layout is sometimes worse than a hidden variant; the comparison is tucked away | major | fixed |
| K4 | The test set appears too late and without details | major | fixed |
| K5 | With a thin desktop the list says to buy screws that will go through it | major | fixed |
| K6 | Layout advises swapping cables while the list says to buy a new one | major | fixed |
| K7 | “New desk” from a later phase computes routes for an empty desk | major | fixed |
| K8 | The result is computed from scratch on every opening | major | fixed |
| K9 | A coil of spare cable where there is nothing to tie it to | major | fixed (after one rejection) |
| K10 | The drawing for laying a cable does not show channel numbers | major | fixed |
| K11 | The network cable from a jack behind the router is almost 3 m long | major | fixed |
| K12 | Two variants with the same name | minor | fixed |
| K13 | The length cannot be corrected in Layout | minor | fixed |
| K14 | The words “check” and “buy” are not explained | minor | fixed |
| K15 | Warnings without advice | minor | fixed |
| K16 | The selection frame of a rotated device is too large | minor | fixed |
| K17 | Inches: no fractions when typing, inconsistent reading | minor | fixed |
| K18 | On a phone the desk drawing is small | minor | fixed |
| K19 | The printer is preselected and easy to overlook | minor | fixed |
| K20 | The PDF has many half-empty pages | minor | rejected: large step drawings are a deliberate fix from series 1 (1.2) |
| T1 | After the desk is made smaller, waypoints and locks land in other cells and the layout is rejected | major | fixed |
| T3 | A cable with the id `constructor` gets a function instead of a port | minor | fixed |
| T4 | “Share link” can silently do nothing | minor | fixed |

## Deferred

- Undo does not undo the choice of variant, only the last edit. Right after loading a file it therefore returns to the previous desk; Redo is available.
- The 10% threshold for choosing the first layout: on one random desk (goal “filament”) the second variant was slightly better.
- An unnecessary loop in the wire between the speakers remains in the layout that dropped to second place on the critic's desk.
- The app does not know whether a cord is fixed to its device, so it may suggest a swap that cannot be made.
- Computer: two dimensions of a selected keyboard may overlap. Phone: the rotation handle at the back edge sticks out of view by a few pixels.
- `test-set/README.md` gives 4 × 15 mm screws without a note about thin desktops.
- PDF: the cable table sometimes ends with an almost empty page.

## Notes for the user

- The example starts with a warning that “Center video” barely reaches (you have 2000 mm, with slack it needs 2111 mm). The critic considers this a weak first impression. The data has not been changed.
- Merged with `main` on 2026-12-26 at the user's request, together with the changes from `3afeab9` (copy and paste, outlets and strips). Full tests: 430, all pass (`mixed-2` run separately).
- Real parts still need measuring: screws for a thin desktop, like all other dimensions, are computed, not measured.
- According to the critic the example is large for a demonstration (17 cables, 87 parts, 2.40 kg), so a new person waits long for the result.
