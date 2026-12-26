# Rules given to implementers in series 2

- Work only in the assigned worktree, on its branch. `node_modules` is a link to the main directory: install nothing without the coordinator's consent.
- Read CLAUDE.md and keep to its firm rules. Match the compact style of the surrounding code.
- **The example desk is untouchable.** Do not change `src/data/sample.ts`, `tests/fixtures/example-desk.json` or the templates in `presets.ts` in a way that changes the example data. `tests/example-data.test.ts` must pass.
- Fix the cause, not the symptom. Describe a larger rework outside your files in the report instead of doing it. Others work in other files in parallel.
- Add tests to fixes where it makes sense. Do not change tests just to make them pass.
- The computer has 4 cores shared by several agents: always run vitest with `--maxWorkers=1` and only for the files affected. Skip the random, mixed, strict and tied suites unless the task says otherwise.
- Check the interface in action: `npm run build`, serve it with `serve.mjs` and drive it as described in the [README](README.md). Look at the screenshots (1440 × 900 and a 390 × 844 phone). Close your own browser and server, and only those.
- Do not use `git stash`, push or create subagents. Finish with `npm run typecheck` and the tests. Do not commit: the coordinator does it after verification.
- Report concisely: the cause and change for each finding, test results, screenshot paths, and what was not checked or done.
