# Architecture

Current state of Pak Mud. Keep this file matching the code. Decisions live in [decisions/](decisions/README.md).

## Stack
- Next.js 16 (App Router), React 19, TypeScript (strict)
- Tailwind CSS 4, theme E3 · Slate-led ([0005](decisions/0005-visual-theme-e3.md)): tokens only in `src/app/globals.css`
- Vitest + Testing Library (unit and component), Playwright (e2e)
- Storage: browser localStorage ([0002](decisions/0002-browser-storage-for-mvp.md))
- Maps: OpenStreetMap ([0003](decisions/0003-openstreetmap-for-maps.md))

## Layers (clean architecture, inside to outside)
| Layer | Folder | May import |
|---|---|---|
| Domain (entities, rules) | `src/features/<feature>/domain/` | other domain code only |
| Application (use cases, ports) | `src/features/<feature>/application/` | domain |
| Adapters (localStorage, OSM, routing) | `src/features/<feature>/adapters/` | application, domain |
| UI + framework | `src/features/<feature>/ui/`, `src/app/`, `src/components/` (shared app chrome such as `AppHeader`) | everything above |

Dependencies point inward only. ESLint enforces the domain rule: files under `domain/` cannot
import React, Next.js or outer layers, or use browser globals (`eslint.config.mjs`).

## Features
Slice plan: [roadmap.md](roadmap.md). Product brief: [product/mvp-brief.md](product/mvp-brief.md).

| Feature | Status | Notes |
|---|---|---|
| `trip` | create, list and edit, with several destinations (Slices 1, 2.5) | `createTrip`, `reviseTrip`, `tripDateRange`, `tripCities`, `sortTripsByStartDate`, `countTripDays`, `isIsoDate`. A trip holds 1–10 destinations with their own dates, no overlaps ([0008](decisions/0008-trips-with-several-destinations.md), [0010](decisions/0010-trip-storage-v2-multi-city.md)). Use cases `addTrip`, `updateTrip`, `listTrips`. Adapters: localStorage `pak-mud:trips` v2, reads v1 ([0010](decisions/0010-trip-storage-v2-multi-city.md)), and in-memory (tests) |
| `pin` | search and pin (Slice 2) | `createPin`, categories. Use cases `addPin`, `listPins`, `searchPlaces`. Adapters: localStorage `pak-mud:pins` ([0006](decisions/0006-pin-storage.md)), Nominatim ([0007](decisions/0007-nominatim-place-search.md)), in-memory (tests) |
| `itinerary` | planned (Slices 3–4) | Day plan, visited ticks, map and route |
| `budget` | planned (Slice 5) | |
| `expense` | planned (Slices 6–7) | Spending log, then who paid and settle up ([0009](decisions/0009-track-real-spending-in-mvp.md)) |

## Ports
- `TripRepository` (built, `src/features/trip/application/tripRepository.ts`): `list()` and `save()` (save replaces a trip with the same id). Failures are a `TripStorageError` with the problem `unavailable` or `corrupt`
- `PinRepository` (built, `src/features/pin/application/pinRepository.ts`): `listByTrip()` and `save()`, failures are a `PinStorageError`
- `PlaceSearch` (built, `src/features/pin/application/placeSearch.ts`): `search(query)`, failures are a `PlaceSearchError` (`too-short`, `unavailable`, `bad-response`)
- `RoutingService`: travel time between stops (provider to be decided in Slice 4)

## Routes
| Route | Page | Feature UI |
|---|---|---|
| `/` | `src/app/page.tsx` | link to `/trips` |
| `/trips` | `src/app/trips/page.tsx` | `TripList` (client) |
| `/trips/[id]` | `src/app/trips/[id]/page.tsx` (runtime `params` inside `<Suspense>`, needed with Cache Components) | `TripPinsScreen` -> `PlaceSearchPanel` -> `PinForm`, plus `PinList` (client) |
| `/trips/[id]/edit` | `src/app/trips/[id]/edit/page.tsx` (same Suspense pattern) | `EditTripScreen` -> `TripForm` (client) |
| `/trips/new` | `src/app/trips/new/page.tsx` | `NewTripForm` -> `TripForm` (destination rows) -> `DateField` (client; dd/mm/yyyy text plus the browser calendar) |

Every page starts with `AppHeader` (the slate band). Pages are server components that only lay out the page. Client components load data in the browser,
because localStorage only exists there. `adapters/browserTrips.ts` wires the real repository, plus a clock
that supplies UUID ids (`generateId` in `src/shared/adapters/`: `randomUUID`, or random bytes on plain-HTTP pages) and the current time.

## Hidden pages
`cacheComponents: true` (`next.config.ts`) makes Next keep visited pages mounted inside React `<Activity>`,
hidden with `display: none`, so a page's state, DOM and ids survive navigation. Effects clean up when hidden and run again when shown.
Consequences: DOM ids come from `useId` (ESLint blocks fixed ids), forms reset after save, and e2e locators
skip the hidden copy. Rules: [CODING_STANDARDS.md](../CODING_STANDARDS.md#hidden-pages-next-keeps-visited-pages-mounted).
Next's guide: `node_modules/next/dist/docs/01-app/02-guides/preserving-ui-state.md`.

## Shared code
- `src/shared/adapters/versionedLocalStorage.ts`: one list under one key as `{ schemaVersion, <list> }`, with corrupt/unavailable errors mapped to each feature's error. Optional `upgrades` read older versions in memory; the next write stores the current version. Used by trips (v2, upgrades v1) and pins (v1).
- `src/shared/adapters/generateId.ts`: UUIDs for trips, destinations and pins.

## Data flow
`src/app` page -> feature `ui` component -> application use case -> port -> adapter.
Domain objects cross boundaries as plain data.
