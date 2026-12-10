import { describe, expect, it } from "vitest";
import { InMemoryTripRepository } from "../adapters/inMemoryTripRepository";
import type { Destination, Trip, TripDraft } from "../domain/trip";
import { addTrip, listTrips, updateTrip } from "./tripUseCases";

const krabi: Destination = { id: "d-kbv", city: "Krabi", startDate: "2027-01-10", endDate: "2027-01-14" };
const phuket: Destination = { id: "d-hkt", city: "Phuket", startDate: "2027-01-15", endDate: "2027-01-18" };

const draft: TripDraft = { name: "Islands", destinations: [krabi] };

const CREATED_AT = "2026-11-03T08:00:00.000Z";
const fixedClock = {
  generateId: () => "trip-1",
  now: () => CREATED_AT,
};

const savedTrip: Trip = { id: "trip-1", name: "Islands", destinations: [krabi], createdAt: CREATED_AT };

describe("addTrip", () => {
  it("saves a valid trip with several destinations and returns it", async () => {
    const repository = new InMemoryTripRepository();

    const result = await addTrip(repository, { ...draft, destinations: [phuket, krabi] }, fixedClock);

    expect(result).toEqual({
      ok: true,
      trip: { id: "trip-1", name: "Islands", destinations: [krabi, phuket], createdAt: CREATED_AT },
    });
    expect(await repository.list()).toHaveLength(1);
  });

  it("saves nothing when the draft is invalid", async () => {
    const repository = new InMemoryTripRepository();

    const result = await addTrip(repository, { ...draft, name: "" }, fixedClock);

    expect(result.ok).toBe(false);
    expect(await repository.list()).toEqual([]);
  });
});

describe("updateTrip", () => {
  const edited: TripDraft = { name: "Andaman islands", destinations: [krabi, phuket] };

  it("saves the changes and keeps the trip's id and created time", async () => {
    const repository = new InMemoryTripRepository([savedTrip]);

    const result = await updateTrip(repository, "trip-1", edited);

    const expected: Trip = { ...edited, id: "trip-1", createdAt: CREATED_AT };
    expect(result).toEqual({ ok: true, trip: expected });
    expect(await repository.list()).toEqual([expected]);
  });

  it("saves nothing when the change is invalid", async () => {
    const repository = new InMemoryTripRepository([savedTrip]);

    const result = await updateTrip(repository, "trip-1", { ...edited, destinations: [] });

    expect(result).toEqual({ ok: false, errors: { destinationCount: "Add a destination" } });
    expect(await repository.list()).toEqual([savedTrip]);
  });

  it("reports a trip that is not saved", async () => {
    const repository = new InMemoryTripRepository([savedTrip]);

    expect(await updateTrip(repository, "missing", edited)).toEqual({ ok: false, notFound: true });
    expect(await repository.list()).toEqual([savedTrip]);
  });

  it("gives the same saved trip when the same change is saved twice", async () => {
    const repository = new InMemoryTripRepository([savedTrip]);

    const first = await updateTrip(repository, "trip-1", edited);
    const afterFirst = await repository.list();
    const second = await updateTrip(repository, "trip-1", edited);

    expect(second).toEqual(first);
    expect(await repository.list()).toEqual(afterFirst);
  });
});

describe("listTrips", () => {
  it("returns trips soonest first, by their first destination", async () => {
    const repository = new InMemoryTripRepository();
    let nextId = 0;
    const clock = { generateId: () => `trip-${++nextId}`, now: fixedClock.now };
    await addTrip(repository, draft, clock);
    await addTrip(
      repository,
      { ...draft, destinations: [{ ...krabi, startDate: "2026-12-01", endDate: "2026-12-02" }] },
      clock,
    );

    const trips = await listTrips(repository);

    expect(trips.map((trip) => trip.id)).toEqual(["trip-2", "trip-1"]);
  });
});
