# 0010. Trip storage v2 and multi-city rules

- Status: accepted (Slice 2.5 verified, docs/evidence/slice-2.5/)
- Date: 2026-12-09
- Decided by: project owner (wara-msri-sudo), at the Slice 2.5 design gate

## Context
[0008](0008-trips-with-several-destinations.md) decided that a trip holds several destinations, each with its own dates,
and left the stored shape and the detailed rules to the Slice 2.5 design gate. Trips are stored as
`pak-mud:trips` v1 ([0004](0004-trip-storage-schema.md)) with one `destination`, `startDate` and `endDate` per trip.

## Options considered
**D1. Stored shape**
- `Trip = { id, name, destinations: [{ id, city, startDate, endDate }], createdAt }`. One source of truth: the trip's dates
  are worked out from its destinations, and each destination has an id that pins and expenses can point to later.
  Every reader of `trip.destination` or `trip.startDate` has to change.
- Keep `destination`, `startDate` and `endDate` on the trip and add `destinations`. Fewer code changes, but the same
  facts are stored twice and can disagree.

**D2. Gaps and overlaps**
- No overlaps, gaps allowed: the next destination starts at least one day after the previous one ends. Travel days fit
  between destinations. Order follows the dates, so there is no manual reordering.
- Back to back only: every day has a city, but a travel day must be forced into one.
- A shared changeover day: realistic, but a day would belong to two destinations, against 0008.

**D3. Do pins belong to a destination?**
- Not yet: pins stay per trip and `pak-mud:pins` does not change.
- Add `destinationId` to pins now: search could focus on one city, but pins need a schema bump in this slice.

**D4. Editing a saved trip**
- A new route `/trips/[id]/edit` that reuses the trip form, linked from the trip page.
- Split editing into its own slice: smaller, but a wrong trip can't be fixed until then.

## Decision
The first option of each:
- **D1.** `pak-mud:trips` holds `{ schemaVersion: 2, trips: Trip[] }` with
  `Trip = { id, name, destinations: Destination[], createdAt }` and `Destination = { id, city, startDate, endDate }`.
  Dates are ISO `YYYY-MM-DD`. Destinations are stored sorted by start date. A trip has 1 to 10 destinations.
- **Migration.** Version 1 is read and upgraded in memory (`upgrades` in `VersionedLocalStorageList`): each v1 trip
  becomes one destination with id `<tripId>:1`, so every read gives the same id. A read never writes. The next save of
  any trip stores the whole list as version 2. An unknown version, or a trip that matches neither shape, is corrupt and
  is never overwritten (fail closed, as in 0004).
- **D2.** Overlaps are rejected on the later destination ("Starts before Bangkok ends"). Gaps are allowed.
- **D3.** Pins stay per trip. Search says "Find places in Bangkok, Chiang Mai".
- **D4.** `/trips/[id]/edit` edits the name and destinations. The trip keeps its id and `createdAt`.

## Consequences
- Supersedes the stored shape in [0004](0004-trip-storage-schema.md). Its reading rules still apply.
- **Rollback.** A build from before Slice 2.5 that finds version 2 shows the "couldn't read your saved trips" notice and
  saves nothing, so data is not lost. Going back means restoring a v1 value by hand. There are no releases yet.
- Slice 3 can give each day the destination whose dates include it; days in a gap belong to no destination.
- Pins, budget and spending per destination need a later decision (a `destinationId` or matching by day).
