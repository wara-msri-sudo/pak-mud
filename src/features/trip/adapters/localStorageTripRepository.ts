import { hasStringFields, VersionedLocalStorageList } from "@/shared/adapters/versionedLocalStorage";
import { TripStorageError, type TripRepository } from "../application/tripRepository";
import type { Destination, Trip } from "../domain/trip";

/**
 * Stored shape, decision 0010: { schemaVersion: 2, trips: Trip[] } under one key, where each trip holds its
 * destinations. Version 1 (decision 0004) is read and upgraded in memory; the next save stores version 2.
 */
export const TRIPS_STORAGE_KEY = "pak-mud:trips";
export const TRIPS_SCHEMA_VERSION = 2;

const TRIP_STRING_FIELDS = ["id", "name", "createdAt"] as const;
const DESTINATION_STRING_FIELDS = ["id", "city", "startDate", "endDate"] as const;
const V1_TRIP_STRING_FIELDS = ["id", "name", "destination", "startDate", "endDate", "createdAt"] as const;

function isDestination(value: unknown): value is Destination {
  return hasStringFields(value, DESTINATION_STRING_FIELDS);
}

function isTrip(value: unknown): value is Trip {
  if (!hasStringFields(value, TRIP_STRING_FIELDS)) return false;
  const destinations: unknown = (value as Record<string, unknown>).destinations;
  return Array.isArray(destinations) && destinations.length > 0 && destinations.every(isDestination);
}

/**
 * A version 1 trip becomes a trip with one destination. The destination id comes from the trip id,
 * so every read gives the same id until the trip is saved as version 2.
 */
function upgradeV1Trip(value: unknown): Trip | null {
  if (!hasStringFields(value, V1_TRIP_STRING_FIELDS)) return null;
  return {
    id: value.id,
    name: value.name,
    destinations: [
      { id: `${value.id}:1`, city: value.destination, startDate: value.startDate, endDate: value.endDate },
    ],
    createdAt: value.createdAt,
  };
}

/** Keeps trips in the browser's localStorage. */
export class LocalStorageTripRepository implements TripRepository {
  private readonly store: VersionedLocalStorageList<Trip>;

  constructor(getStorage: () => Storage) {
    this.store = new VersionedLocalStorageList({
      getStorage,
      key: TRIPS_STORAGE_KEY,
      schemaVersion: TRIPS_SCHEMA_VERSION,
      listField: "trips",
      isItem: isTrip,
      upgrades: { 1: upgradeV1Trip },
      toError: (problem, cause) => new TripStorageError(problem, { cause }),
    });
  }

  async list(): Promise<Trip[]> {
    return this.store.read();
  }

  async save(trip: Trip): Promise<void> {
    const others = this.store.read().filter((existing) => existing.id !== trip.id);
    this.store.write([...others, trip]);
  }
}
