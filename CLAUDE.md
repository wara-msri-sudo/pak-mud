# Pak Mud

A trip planner for visitors to Thailand: pin places, then turn the pins into a day-by-day plan.

**Follow [docs/workflow.md](docs/workflow.md) for all code changes.**
Before designing anything, read [docs/architecture.md](docs/architecture.md) and [docs/decisions/README.md](docs/decisions/README.md).
Next.js agent notes: @AGENTS.md

## Rules
1. Domain code (`src/features/*/domain/`) never imports React, Next.js, outer layers or browser APIs. ESLint enforces this.
2. Group code by feature first: `src/features/<feature>/{domain,application,adapters,ui}`. Keep `src/app/` thin.
3. Persistence and external services go through ports (`TripRepository`, `PinRepository`, `PlaceSearch`, `RoutingService`).
4. Ask before adding a dependency, changing the stored data shape, or calling a new external service.
5. Never weaken tests, lint rules or TypeScript strictness to get a pass.
6. Every slice ships with tests, updated docs, and two evidence files: `docs/evidence/<slice>/plan.md` and `handoff.md` (workflow "Evidence files"). Resume a slice by reading them.
7. Colours come only from tokens in `src/app/globals.css` (decision 0005). `src/app/theme.test.ts` enforces contrast and the no-hex rule.

# Project adapter

## Stack
- Language / framework: TypeScript (strict), Next.js 16 App Router, React 19, Tailwind CSS 4
- Datastore: browser localStorage (decision 0002)
- Hosting / deploy: not decided yet

## Commands
- Scripts are in `package.json` (`dev`, `test`, `test:e2e`, `lint`, `typecheck`, `build`). CI (`.github/workflows/ci.yml`) runs them on every PR.
- All checks at once: `npm run verify` prints PASS/FAIL per check with test counts, ready to paste into `handoff.md`. The full log goes to a temp file.
- E2E without Playwright's Chromium downloaded: `PW_CHANNEL=chrome npm run test:e2e` (uses installed Google Chrome).
- Mutation testing: no tool installed yet. Do it by hand (workflow B4) until a tool such as Stryker is approved (new dependency, ask first).
- Performance: `npm run build` route sizes. Lighthouse when UI slices land.
- Contract / schema diff: compare stored JSON shape (decision 0004) and routes before and after. No public API, library exports or CLI yet.
- Old-consumer / contract tests: `localStorageTripRepository.test.ts`, `localStoragePinRepository.test.ts` (stored shapes) and the e2e tests "a trip saved before dd/mm/yyyy still shows" and "a one-city trip saved before Slice 2.5 opens…" (old data, new UI).
- Migration test and rollback: trips v1 -> v2 in `localStorageTripRepository.test.ts` (decision 0010, rollback notes there). A schema change bumps `schemaVersion` and must add a migration test.

## Verification surface
- UI in the browser, driven with Playwright (Chromium). Write what you saw as text in `handoff.md`; no screenshots or images (keeps the repo small; `.gitignore` blocks them).
- Required access: none (no secrets, no backend). Real search needs `nominatim.openstreetmap.org` allowed in the environment's network settings. E2E tests intercept it.

## Conventions
- Files: components `PascalCase.tsx`, everything else `camelCase.ts`. Tests sit next to the code as `*.test.ts(x)`. E2E tests go in `e2e/*.spec.ts`.
- Dates: ISO `YYYY-MM-DD` strings in the domain and storage. The UI shows and accepts dd/mm/yyyy (`ui/dayMonthYear.ts`, `DateField`). Never use the browser's native date format. Money: integer THB.
- Commits: small and imperative ("Add trip list page"). One slice per branch and PR.

## Extra Definition of Done items
- The page works at phone width (375px) with no horizontal scroll.
- Map pages show OpenStreetMap attribution.
- Pages start with `AppHeader`, use one filled primary per area, and look right in light and dark mode.

## Compatibility surfaces (what must not break)
- Public API / consumers: none (no backend).
- Library exports: none.
- CLI: none.
- Data formats and schema: localStorage `pak-mud:trips` = `{ schemaVersion: 2, trips: Trip[] }`, each trip with `destinations` and ISO dates (decision 0010; v1 from decision 0004 is upgraded on read). Trips saved by older versions must still load.
- Data formats and schema: localStorage `pak-mud:pins` = `{ schemaVersion: 1, pins: Pin[] }` (decision 0006). Pins saved by older versions must still load.
- External API: Nominatim search request and usage policy (decision 0007).
- Config and env vars: none.
- Routes and links people may bookmark: `/`, `/trips`, `/trips/new`, `/trips/[id]`, `/trips/[id]/edit`.
- Versioning scheme and deprecation policy: not set yet (no releases).

## Performance budgets
- First-load JS per route: at most 200 kB (checked from Slice 1 on).

## Risky areas (always ask first)
- Stored data shape (localStorage schema), new dependencies, external APIs (Nominatim usage policy), deploys.

## Docs locations
- Architecture: docs/architecture.md
- Decisions: docs/decisions/
- Glossary: docs/glossary.md
- Product (brief, research plan): docs/product/
