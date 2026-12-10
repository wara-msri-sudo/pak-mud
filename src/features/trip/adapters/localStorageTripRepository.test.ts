import { beforeEach, describe, expect, it } from "vitest";
import { TripStorageError } from "../application/tripRepository";
import type { Trip } from "../domain/trip";
import {
  LocalStorageTripRepository,
  TRIPS_SCHEMA_VERSION,
  TRIPS_STORAGE_KEY,
} from "./localStorageTripRepository";

const trip: Trip = {
  id: "trip-1",
  name: "Northern loop",
  destinations: [{ id: "d-cnx", city: "Chiang Mai", startDate: "2026-12-01", endDate: "2026-12-05" }],
  createdAt: "2026-11-03T08:00:00.000Z",
};

/** A trip as Slices 1–2 stored it (trips v1, decision 0004). */
const v1Trip = {
  id: "old-1",
  name: "Old trip",
  destination: "Ayutthaya",
  startDate: "2026-12-01",
  endDate: "2026-12-02",
  createdAt: "2026-11-01T00:00:00.000Z",
};

function storeV1(...trips: unknown[]) {
  window.localStorage.setItem(TRIPS_STORAGE_KEY, JSON.stringify({ schemaVersion: 1, trips }));
}

function storedValue(): unknown {
  return JSON.parse(window.localStorage.getItem(TRIPS_STORAGE_KEY) ?? "null");
}

function repositoryOnJsdomStorage() {
  return new LocalStorageTripRepository(() => window.localStorage);
}

async function expectStorageError(promise: Promise<unknown>, problem: string) {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(TripStorageError);
  expect((error as TripStorageError).problem).toBe(problem);
}

beforeEach(() => {
  window.localStorage.clear();
});

describe("LocalStorageTripRepository", () => {
  it("lists no trips when nothing is stored", async () => {
    expect(await repositoryOnJsdomStorage().list()).toEqual([]);
  });

  it("stores trips under one key as schema version 2", async () => {
    await repositoryOnJsdomStorage().save(trip);

    expect(TRIPS_SCHEMA_VERSION).toBe(2);
    expect(storedValue()).toEqual({ schemaVersion: 2, trips: [trip] });
  });

  it("reads saved trips back in a new repository instance", async () => {
    await repositoryOnJsdomStorage().save(trip);
    await repositoryOnJsdomStorage().save({ ...trip, id: "trip-2" });

    const trips = await repositoryOnJsdomStorage().list();

    expect(trips.map((saved) => saved.id)).toEqual(["trip-1", "trip-2"]);
  });

  it("replaces a trip saved again with the same id", async () => {
    const repository = repositoryOnJsdomStorage();
    await repository.save(trip);

    await repository.save({ ...trip, name: "Renamed" });

    expect(await repository.list()).toEqual([{ ...trip, name: "Renamed" }]);
  });

  it.each([
    ["text that is not JSON", "{not json"],
    ["an unknown schema version", JSON.stringify({ schemaVersion: 99, trips: [] })],
    ["trips that are not a list", JSON.stringify({ schemaVersion: 2, trips: {} })],
    ["a trip with a missing field", JSON.stringify({ schemaVersion: 2, trips: [{ ...trip, name: undefined }] })],
    ["a trip with no destinations", JSON.stringify({ schemaVersion: 2, trips: [{ ...trip, destinations: [] }] })],
    [
      "a destination with a missing city",
      JSON.stringify({ schemaVersion: 2, trips: [{ ...trip, destinations: [{ ...trip.destinations[0], city: 1 }] }] }),
    ],
    ["a version 1 trip with a missing field", JSON.stringify({ schemaVersion: 1, trips: [{ ...v1Trip, destination: undefined }] })],
    ["a version 2 trip stored as version 1", JSON.stringify({ schemaVersion: 1, trips: [trip] })],
  ])("reports corrupt data when storage holds %s", async (_label, raw) => {
    window.localStorage.setItem(TRIPS_STORAGE_KEY, raw);

    await expectStorageError(repositoryOnJsdomStorage().list(), "corrupt");
  });

  it("reads a version 1 trip as a trip with one destination", async () => {
    storeV1(v1Trip);

    expect(await repositoryOnJsdomStorage().list()).toEqual([
      {
        id: "old-1",
        name: "Old trip",
        destinations: [{ id: "old-1:1", city: "Ayutthaya", startDate: "2026-12-01", endDate: "2026-12-02" }],
        createdAt: "2026-11-01T00:00:00.000Z",
      },
    ]);
  });

  it("gives the same ids each time version 1 is read, and never writes while reading", async () => {
    storeV1(v1Trip);
    const before = window.localStorage.getItem(TRIPS_STORAGE_KEY);

    const first = await repositoryOnJsdomStorage().list();
    const second = await repositoryOnJsdomStorage().list();

    expect(second).toEqual(first);
    expect(window.localStorage.getItem(TRIPS_STORAGE_KEY)).toBe(before);
  });

  it("stores every trip as version 2 on the first save after reading version 1", async () => {
    storeV1(v1Trip, { ...v1Trip, id: "old-2" });

    await repositoryOnJsdomStorage().save(trip);

    const stored = storedValue() as { schemaVersion: number; trips: Trip[] };
    expect(stored.schemaVersion).toBe(2);
    expect(stored.trips.map((saved) => saved.destinations[0].id)).toEqual(["old-1:1", "old-2:1", "d-cnx"]);
  });

  it("refuses to overwrite corrupt data when saving", async () => {
    window.localStorage.setItem(TRIPS_STORAGE_KEY, "{not json");

    await expectStorageError(repositoryOnJsdomStorage().save(trip), "corrupt");
    expect(window.localStorage.getItem(TRIPS_STORAGE_KEY)).toBe("{not json");
  });

  it("reports unavailable storage when the browser blocks access", async () => {
    const blocked = new LocalStorageTripRepository(() => {
      throw new DOMException("Access denied", "SecurityError");
    });

    await expectStorageError(blocked.list(), "unavailable");
    await expectStorageError(blocked.save(trip), "unavailable");
  });

  it("reports unavailable storage when a write fails", async () => {
    const full = new LocalStorageTripRepository(() => ({
      ...window.localStorage,
      getItem: () => null,
      setItem: () => {
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      },
    }) as Storage);

    await expectStorageError(full.save(trip), "unavailable");
  });
});
