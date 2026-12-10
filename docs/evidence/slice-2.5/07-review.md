# Slice 2.5 review and handoff

Branch `slice-2.5-multi-city`. Contract, decisions D1–D4 and the build plan were approved by the owner on 2026-12-09.

## Acceptance criteria
| AC | Evidence | Result |
|---|---|---|
| 1. Create a trip with one or more destinations, sorted by start date | `trip.test.ts` (creates, sorts), `TripForm.test.tsx` (one city, second destination), e2e "plans a trip with several cities", `03-real-app.txt` | PASS |
| 2. Overlaps rejected on the right destination; gaps allowed | `trip.test.ts` (same-day overlap, any entry order, next day, gap), `TripForm.test.tsx` (overlap next to the row), e2e "overlapping destinations", `03-real-app.txt` | PASS |
| 3. Add, edit and remove destinations, also on a saved trip | `TripForm.test.tsx` (add, remove, max 10, edit mode), `tripUseCases.test.ts` (updateTrip), `EditTripScreen.test.tsx`, e2e "edits a saved trip's destinations", `03-real-app.txt` | PASS |
| 4. List shows "Bangkok → Chiang Mai → Krabi" and the whole range; the trip page header shows the range | `TripList.test.tsx`, `TripPinsScreen.test.tsx`, `trip.test.ts` (tripDateRange, tripCities), `03-real-app.txt` | PASS |
| 5. B8: v1 trips still load as one destination; migration test | `localStorageTripRepository.test.ts` (v1 read, same ids each read, no write on read, v2 on next save), e2e "a one-city trip saved before Slice 2.5…", old e2e tests unedited, `03-real-app.txt` | PASS |

## Change review
- **B1 Simplify.** One `TextField` for name and city; `formatTripRange` shared by the list and the trip page; the domain holds every rule (overlap, count, trim) so the form only reads fields. Left alone: `EditTripScreen` repeats the trip page's loading and not-found states (2 uses, below the rule of three).
- **B2 Security.** Text is rendered by React (escaped). Trip ids in links go through `encodeURIComponent`. No new inputs reach storage without domain validation. No secrets. `npm audit --omit=dev`: Next 16.4.4 has 7 moderate advisories, present before this slice (see `00-baseline.txt`).
- **B3 Requirements and architecture.** Table above. Decision 0010 records D1–D4 with the owner's approval; `architecture.md`, glossary, roadmap and CLAUDE.md are current. Domain imports nothing outside the domain (ESLint passes).
- **B4 Testing.** 223 unit and component tests, 16 e2e tests. Red runs in `01-red.txt`. Mutation: 22 run, 22 killed, 0 survived (`04-mutation.txt`). Idempotency: unit suite twice plus shuffled, e2e twice, all identical (`05-idempotency.txt`); `updateTrip` twice and reading v1 twice are tested.
- **B5 Performance.** About +1 kB gzip per route; every route is under 200 kB (`06-final.txt`). No new loops over unbounded data (10 destinations at most).
- **B6 Concurrency.** Shared state: `pak-mud:trips`. A save reads and writes in one synchronous step. `updateTrip` reads the trip, then saves the whole list again, so edits of one trip in two tabs: last save wins. Same as before this slice. No parallel test: localStorage is synchronous in a single tab.
- **B7 Resilience.** Storage blocked or full: the form shows the storage message (tested). Corrupt data: notice, nothing overwritten (tested, including v2 with no destinations). Trip removed while editing: "This trip isn't saved in this browser any more." (tested). Rollback: an older build shows the corrupt notice for v2 and saves nothing (decision 0010).
- **B8 Backward compatibility.** Surfaces: `pak-mud:trips` (v1 -> v2, approved in 0010, read path keeps v1), routes (additive: `/trips/[id]/edit`), `pak-mud:pins` (unchanged). Old-consumer tests: `pins.spec.ts`, `home.spec.ts` and the 7 earlier tests in `trips.spec.ts` have 0 changed lines and pass. Unit tests built on the old `Trip` shape were rewritten, because the domain shape changed (D1); the stored-shape B8 checks moved into the migration tests.

## Found and fixed during verification
1. **Duplicate field ids.** Next keeps the previous page mounted but hidden (Cache Components), so the new-trip form and the edit form were both in the document with the same ids (`name`, `city-<id>`). Labels pointed at the other form's fields. Fixed with `useId`; regression test "keeps each label on its own field…".
2. **Hydration mismatch on /trips/new.** The first row's destination id was made with `randomUUID` while rendering, so server and browser named the fields differently. Rows now have stable keys and ids are made when saving. Regression tests "renders the same markup on the server every time" and "creates destination ids only when saving".

## Code review (PR #2), fixed
Reviewed by a separate reviewer agent against the plan; verdict "with fixes".
- **Important: the form got stuck when reached again by link.** Next keeps a page mounted but hidden after leaving it,
  so after a save the edit form came back with "Save changes" disabled and old values, and "New trip" came back with the
  last trip's values and "Create trip" disabled. (The new-trip case was already there before this slice.) Reproduced in
  real Chrome (`03-real-app.txt`). Fix: after a save, `TripForm` rebuilds itself when its page is hidden
  (`useLayoutEffect` cleanup, as in Next's "Preserving UI state" guide); `EditTripScreen` keeps the saved trip.
  A draft that was never saved is kept. Tests: Activity-based unit tests, e2e "creates two trips one after the other
  through the New trip link" and "edits the same trip twice through the Edit trip link" (both red on the old code).
- Minor, fixed: an overlap is now checked against the destination that ends latest so far (all overlaps in one pass);
  "the previous destination" when it has no city; removing a row clears destination errors and moves focus to
  "Add destination"; at 10 destinations the button says "Up to 10 destinations".
- Minor, not changed: the domain does not check that destination ids are unique; the form always makes unique ids.
- After the fixes: 230 unit tests and 18 e2e pass (twice each, unit also shuffled), 8/8 new mutants killed,
  first-load JS unchanged within 0.2 kB.

## Plan deviations
- `src/features/trip/ui/formatTripDates.ts` (added `formatTripRange`) and `src/features/pin/ui/TripPinsScreen.test.tsx` (new fixture, cities and Edit trip link test) changed but were not listed in the build plan.
- The two fixes above added tests that were not in the plan.
- `.claude/launch.json` was added for the dev-server preview and is not committed.

## Unverified
- E2E ran on the installed Google Chrome (`channel: "chrome"`), not on the Playwright-pinned Chromium, which needs `npx playwright install chromium` (a download).
- Not checked on a real phone; the 375 px checks are viewport emulation.
