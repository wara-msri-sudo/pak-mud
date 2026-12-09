import {
  createTrip,
  reviseTrip,
  sortTripsByStartDate,
  type CreateTripResult,
  type Trip,
  type TripDraft,
} from "../domain/trip";
import type { TripRepository } from "./tripRepository";

export type TripClock = {
  generateId: () => string;
  /** Current time as an ISO timestamp. */
  now: () => string;
};

export async function addTrip(
  repository: TripRepository,
  draft: TripDraft,
  clock: TripClock,
): Promise<CreateTripResult> {
  const result = createTrip(draft, clock.generateId(), clock.now());
  if (result.ok) {
    await repository.save(result.trip);
  }
  return result;
}

export type UpdateTripResult = CreateTripResult | { ok: false; notFound: true };

/** Saves an edited trip. The trip keeps its id and created time. */
export async function updateTrip(
  repository: TripRepository,
  tripId: string,
  draft: TripDraft,
): Promise<UpdateTripResult> {
  const saved = (await repository.list()).find((trip) => trip.id === tripId);
  if (!saved) return { ok: false, notFound: true };
  const result = reviseTrip(saved, draft);
  if (result.ok) {
    await repository.save(result.trip);
  }
  return result;
}

export async function listTrips(repository: TripRepository): Promise<Trip[]> {
  return sortTripsByStartDate(await repository.list());
}
