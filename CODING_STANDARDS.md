# Coding standards

Read during review (workflow B1). Each rule here is a judgement call; mechanical rules live in `eslint.config.mjs` and `src/app/theme.test.ts`, so they are not repeated here. Apply every rule to every file in the diff.

## Clean code

Follow the project's existing conventions first. These fill the gaps.

- **Naming:** names reveal intent and use domain vocabulary (`docs/glossary.md`). Avoid abbreviations and generic names (`data`, `info`, `util`).
- **Functions:** do one thing at one level of abstraction. Few parameters (aim for 3 or fewer). No hidden side effects. Prefer early returns over deep nesting. Avoid boolean flag parameters.
- **Structure:** single responsibility per module. Remove duplication, but abstract only when the pattern is real (rule of three). No dead code. Named constants instead of magic values.
- **Errors:** explicit exceptions or result types. Never swallow errors. Add context. Fail fast on invalid input. Avoid passing null where an empty value or option type works.
- **Comments:** code explains what, comments explain why. Delete comments that restate the code.
- **Tests:** clean code too. Readable, one concept per test, arrange / act / assert, descriptive names.
- **Boy Scout rule:** leave code a little cleaner than found, within the task scope.

## Hidden pages (Next keeps visited pages mounted)

Background: [architecture.md, "Hidden pages"](docs/architecture.md#hidden-pages).

- **Render is pure.** Values that differ between server and browser (`generateId`, `crypto.randomUUID`, `Date.now`, `Math.random`) are made in event handlers or effects, never while rendering. Rendering them breaks hydration.
- **Forms reset after save.** A screen that saves and then navigates away comes back with its old state. It must reset (remount by key, or clear state) so the next visit starts clean and no `isSaving` flag stays stuck.
- **E2E covers the second visit.** A page reachable by a link gets a test that opens it twice by that link. Locators that could match the hidden copy use `.filter({ visible: true })`.
