import { isIsoDate } from "./countTripDays";

export const TRIP_TEXT_MAX_LENGTH = 80;
export const MAX_DESTINATIONS = 10;

/** A city or area of a trip with its own dates (decision 0008). Dates are ISO YYYY-MM-DD strings. */
export type Destination = {
  id: string;
  city: string;
  startDate: string;
  endDate: string;
};

/** What a visitor fills in to plan a trip. Each destination already has its id. */
export type TripDraft = {
  name: string;
  destinations: Destination[];
};

export type Trip = TripDraft & {
  id: string;
  /** ISO timestamp of when the trip was created. */
  createdAt: string;
};

export type DestinationField = "city" | "startDate" | "endDate";
export type DestinationErrors = Partial<Record<DestinationField, string>>;

export type TripValidationErrors = {
  name?: string;
  /** A problem with the number of destinations. */
  destinationCount?: string;
  /** Errors for each destination, keyed by its id. */
  destinations?: Record<string, DestinationErrors>;
};

export type CreateTripResult =
  | { ok: true; trip: Trip }
  | { ok: false; errors: TripValidationErrors };

function validateText(value: string, blankMessage: string): string | undefined {
  if (value.length === 0) return blankMessage;
  if (value.length > TRIP_TEXT_MAX_LENGTH) {
    return `Use ${TRIP_TEXT_MAX_LENGTH} characters or fewer`;
  }
  return undefined;
}

function validateDestinationCount(count: number): string | undefined {
  if (count === 0) return "Add a destination";
  if (count > MAX_DESTINATIONS) return `Use ${MAX_DESTINATIONS} destinations or fewer`;
  return undefined;
}

function validateDestination(destination: Destination): DestinationErrors {
  const errors: DestinationErrors = {};
  const cityError = validateText(destination.city, "Enter a destination");
  if (cityError) errors.city = cityError;
  if (!isIsoDate(destination.startDate)) errors.startDate = "Enter a start date";
  if (!isIsoDate(destination.endDate)) errors.endDate = "Enter an end date";
  // ISO dates of equal length sort the same way as strings and as calendar days.
  if (!errors.startDate && !errors.endDate && destination.endDate < destination.startDate) {
    errors.endDate = "End date must be on or after the start date";
  }
  return errors;
}

function byStartDate(a: Destination, b: Destination): number {
  return a.startDate.localeCompare(b.startDate);
}

function overlapMessage(earlier: Destination): string {
  return `Starts before ${earlier.city || "the previous destination"} ends`;
}

/**
 * Each destination must start after every earlier one ends; travel days in between are fine.
 * Comparing with the destination that ends latest so far finds every overlap in one pass.
 */
function findOverlaps(destinations: readonly Destination[]): Record<string, DestinationErrors> {
  const overlaps: Record<string, DestinationErrors> = {};
  const [first, ...rest] = [...destinations].sort(byStartDate);
  let endsLatest = first;
  for (const current of rest) {
    if (current.startDate <= endsLatest.endDate) {
      overlaps[current.id] = { startDate: overlapMessage(endsLatest) };
    }
    if (current.endDate > endsLatest.endDate) endsLatest = current;
  }
  return overlaps;
}

function validateDestinations(destinations: readonly Destination[]): Record<string, DestinationErrors> {
  const errors: Record<string, DestinationErrors> = {};
  const withValidDates: Destination[] = [];
  for (const destination of destinations) {
    const destinationErrors = validateDestination(destination);
    if (Object.keys(destinationErrors).length > 0) errors[destination.id] = destinationErrors;
    if (!destinationErrors.startDate && !destinationErrors.endDate) withValidDates.push(destination);
  }
  for (const [id, overlap] of Object.entries(findOverlaps(withValidDates))) {
    errors[id] = { ...errors[id], ...overlap };
  }
  return errors;
}

function trimDraft(draft: TripDraft): TripDraft {
  return {
    name: draft.name.trim(),
    destinations: draft.destinations.map((destination) => ({ ...destination, city: destination.city.trim() })),
  };
}

function validateDraft(draft: TripDraft): TripValidationErrors {
  const errors: TripValidationErrors = {};
  const nameError = validateText(draft.name, "Enter a trip name");
  if (nameError) errors.name = nameError;
  const countError = validateDestinationCount(draft.destinations.length);
  if (countError) errors.destinationCount = countError;
  const destinationErrors = validateDestinations(draft.destinations);
  if (Object.keys(destinationErrors).length > 0) errors.destinations = destinationErrors;
  return errors;
}

export function createTrip(draft: TripDraft, id: string, createdAt: string): CreateTripResult {
  const trimmed = trimDraft(draft);
  const errors = validateDraft(trimmed);
  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    trip: { id, name: trimmed.name, destinations: [...trimmed.destinations].sort(byStartDate), createdAt },
  };
}

/** Applies an edited draft to a saved trip. The trip keeps its id and created time. */
export function reviseTrip(trip: Trip, draft: TripDraft): CreateTripResult {
  return createTrip(draft, trip.id, trip.createdAt);
}

/** The whole trip: from the earliest destination start to the latest destination end. */
export function tripDateRange(trip: Trip): { startDate: string; endDate: string } {
  const starts = trip.destinations.map((destination) => destination.startDate).sort();
  const ends = trip.destinations.map((destination) => destination.endDate).sort();
  return { startDate: starts[0], endDate: ends[ends.length - 1] };
}

/** City names in date order, for example ["Bangkok", "Chiang Mai"]. */
export function tripCities(trip: Trip): string[] {
  return [...trip.destinations].sort(byStartDate).map((destination) => destination.city);
}

/** Soonest trip first. Trips starting on the same day keep the order they were created in. */
export function sortTripsByStartDate(trips: readonly Trip[]): Trip[] {
  return [...trips].sort(
    (a, b) =>
      tripDateRange(a).startDate.localeCompare(tripDateRange(b).startDate) || a.createdAt.localeCompare(b.createdAt),
  );
}
