import { describe, expect, it } from "vitest";
import {
  createTrip,
  MAX_DESTINATIONS,
  reviseTrip,
  sortTripsByStartDate,
  TRIP_TEXT_MAX_LENGTH,
  tripCities,
  tripDateRange,
  type Destination,
  type Trip,
  type TripDraft,
} from "./trip";

const ID = "trip-1";
const CREATED_AT = "2026-11-03T08:00:00.000Z";

function destination(id: string, city: string, startDate: string, endDate: string): Destination {
  return { id, city, startDate, endDate };
}

const bangkok = destination("d-bkk", "Bangkok", "2027-01-08", "2027-01-11");
const chiangMai = destination("d-cnx", "Chiang Mai", "2027-01-12", "2027-01-16");
const krabi = destination("d-kbv", "Krabi", "2027-01-20", "2027-01-23");

const validDraft: TripDraft = { name: "Northern loop", destinations: [bangkok] };

function draftWith(...destinations: Destination[]): TripDraft {
  return { name: "Grand tour", destinations };
}

function tripStarting(startDate: string, id: string): Trip {
  return { id, name: "Trip", destinations: [destination(`${id}-d`, "Pai", startDate, startDate)], createdAt: CREATED_AT };
}

describe("createTrip", () => {
  it("creates a trip with one destination", () => {
    const result = createTrip(validDraft, ID, CREATED_AT);

    expect(result).toEqual({
      ok: true,
      trip: { id: ID, name: "Northern loop", destinations: [bangkok], createdAt: CREATED_AT },
    });
  });

  it("sorts destinations by start date", () => {
    const result = createTrip(draftWith(krabi, bangkok, chiangMai), ID, CREATED_AT);

    expect(result.ok && result.trip.destinations.map((each) => each.id)).toEqual(["d-bkk", "d-cnx", "d-kbv"]);
  });

  it("trims the name and each city", () => {
    const result = createTrip(
      { name: "  Northern loop ", destinations: [{ ...bangkok, city: " Bangkok  " }] },
      ID,
      CREATED_AT,
    );

    expect(result.ok && result.trip.name).toBe("Northern loop");
    expect(result.ok && result.trip.destinations[0].city).toBe("Bangkok");
  });

  it("accepts a one-day destination", () => {
    const result = createTrip(draftWith({ ...bangkok, endDate: bangkok.startDate }), ID, CREATED_AT);

    expect(result.ok).toBe(true);
  });

  it("requires a name and a city that are not blank", () => {
    const result = createTrip({ name: "   ", destinations: [{ ...bangkok, city: "" }] }, ID, CREATED_AT);

    expect(result).toEqual({
      ok: false,
      errors: { name: "Enter a trip name", destinations: { "d-bkk": { city: "Enter a destination" } } },
    });
  });

  it("limits the name and city length", () => {
    const tooLong = "a".repeat(TRIP_TEXT_MAX_LENGTH + 1);

    const result = createTrip({ name: tooLong, destinations: [{ ...bangkok, city: tooLong }] }, ID, CREATED_AT);

    expect(result).toEqual({
      ok: false,
      errors: {
        name: `Use ${TRIP_TEXT_MAX_LENGTH} characters or fewer`,
        destinations: { "d-bkk": { city: `Use ${TRIP_TEXT_MAX_LENGTH} characters or fewer` } },
      },
    });
  });

  it("requires at least one destination", () => {
    const result = createTrip(draftWith(), ID, CREATED_AT);

    expect(result).toEqual({ ok: false, errors: { destinationCount: "Add a destination" } });
  });

  it(`allows ${MAX_DESTINATIONS} destinations and no more`, () => {
    const days = Array.from({ length: MAX_DESTINATIONS + 1 }, (_, index) => {
      const day = `2027-02-${String(index + 1).padStart(2, "0")}`;
      return destination(`d-${index}`, `City ${index}`, day, day);
    });

    expect(createTrip(draftWith(...days.slice(0, MAX_DESTINATIONS)), ID, CREATED_AT).ok).toBe(true);
    expect(createTrip(draftWith(...days), ID, CREATED_AT)).toEqual({
      ok: false,
      errors: { destinationCount: `Use ${MAX_DESTINATIONS} destinations or fewer` },
    });
  });

  it("requires valid start and end dates on the destination that has them wrong", () => {
    const result = createTrip(
      draftWith(bangkok, { ...chiangMai, startDate: "", endDate: "2027-02-30" }),
      ID,
      CREATED_AT,
    );

    expect(result).toEqual({
      ok: false,
      errors: { destinations: { "d-cnx": { startDate: "Enter a start date", endDate: "Enter an end date" } } },
    });
  });

  it("rejects an end date before the start date", () => {
    const result = createTrip(draftWith({ ...bangkok, endDate: "2027-01-07" }), ID, CREATED_AT);

    expect(result).toEqual({
      ok: false,
      errors: { destinations: { "d-bkk": { endDate: "End date must be on or after the start date" } } },
    });
  });

  it("rejects a destination that starts on the day the one before it ends", () => {
    const result = createTrip(draftWith(bangkok, { ...chiangMai, startDate: bangkok.endDate }), ID, CREATED_AT);

    expect(result).toEqual({
      ok: false,
      errors: { destinations: { "d-cnx": { startDate: "Starts before Bangkok ends" } } },
    });
  });

  it("finds an overlap whatever order the destinations were entered in", () => {
    const inside = destination("d-ayu", "Ayutthaya", "2027-01-09", "2027-01-10");

    const result = createTrip(draftWith(chiangMai, inside, bangkok), ID, CREATED_AT);

    expect(result).toEqual({
      ok: false,
      errors: { destinations: { "d-ayu": { startDate: "Starts before Bangkok ends" } } },
    });
  });

  it("finds every destination that overlaps a long earlier one in one pass", () => {
    const longStay = destination("d-long", "Bangkok", "2027-01-01", "2027-01-20");
    const first = destination("d-1", "Ayutthaya", "2027-01-05", "2027-01-06");
    const second = destination("d-2", "Lopburi", "2027-01-08", "2027-01-10");

    const result = createTrip(draftWith(longStay, first, second), ID, CREATED_AT);

    expect(result).toEqual({
      ok: false,
      errors: {
        destinations: {
          "d-1": { startDate: "Starts before Bangkok ends" },
          "d-2": { startDate: "Starts before Bangkok ends" },
        },
      },
    });
  });

  it("names the previous destination in general when it has no city yet", () => {
    const result = createTrip(draftWith({ ...bangkok, city: "" }, { ...chiangMai, startDate: bangkok.endDate }), ID, CREATED_AT);

    expect(result.ok === false && result.errors.destinations?.["d-cnx"]).toEqual({
      startDate: "Starts before the previous destination ends",
    });
  });

  it("allows a destination that starts the day after the one before it ends", () => {
    expect(createTrip(draftWith(bangkok, chiangMai), ID, CREATED_AT).ok).toBe(true);
  });

  it("allows travel days between destinations", () => {
    expect(createTrip(draftWith(chiangMai, krabi), ID, CREATED_AT).ok).toBe(true);
  });

  it("does not report an overlap with a destination whose dates are invalid", () => {
    const result = createTrip(draftWith({ ...bangkok, endDate: "" }, chiangMai), ID, CREATED_AT);

    expect(result).toEqual({
      ok: false,
      errors: { destinations: { "d-bkk": { endDate: "Enter an end date" } } },
    });
  });
});

describe("reviseTrip", () => {
  const saved: Trip = { id: ID, name: "Northern loop", destinations: [bangkok], createdAt: CREATED_AT };

  it("replaces the name and destinations and keeps the id and created time", () => {
    const result = reviseTrip(saved, { name: "Grand tour", destinations: [chiangMai, bangkok] });

    expect(result).toEqual({
      ok: true,
      trip: { id: ID, name: "Grand tour", destinations: [bangkok, chiangMai], createdAt: CREATED_AT },
    });
  });

  it("returns errors for an invalid change", () => {
    const result = reviseTrip(saved, { name: "", destinations: [bangkok] });

    expect(result).toEqual({ ok: false, errors: { name: "Enter a trip name" } });
  });
});

describe("tripDateRange", () => {
  it("runs from the first destination's start to the last one's end", () => {
    const trip: Trip = { id: ID, name: "Tour", destinations: [bangkok, chiangMai, krabi], createdAt: CREATED_AT };

    expect(tripDateRange(trip)).toEqual({ startDate: "2027-01-08", endDate: "2027-01-23" });
  });

  it("does not depend on the stored order", () => {
    const trip: Trip = { id: ID, name: "Tour", destinations: [krabi, bangkok], createdAt: CREATED_AT };

    expect(tripDateRange(trip)).toEqual({ startDate: "2027-01-08", endDate: "2027-01-23" });
  });
});

describe("tripCities", () => {
  it("lists the cities in date order", () => {
    const trip: Trip = { id: ID, name: "Tour", destinations: [krabi, bangkok, chiangMai], createdAt: CREATED_AT };

    expect(tripCities(trip)).toEqual(["Bangkok", "Chiang Mai", "Krabi"]);
  });
});

describe("sortTripsByStartDate", () => {
  it("puts the soonest trip first without changing the input", () => {
    const later = tripStarting("2027-01-10", "later");
    const sooner = tripStarting("2026-12-01", "sooner");
    const trips = [later, sooner];

    const sorted = sortTripsByStartDate(trips);

    expect(sorted.map((trip) => trip.id)).toEqual(["sooner", "later"]);
    expect(trips.map((trip) => trip.id)).toEqual(["later", "sooner"]);
  });

  it("uses the first destination's start date", () => {
    const tour: Trip = { id: "tour", name: "Tour", destinations: [krabi, bangkok], createdAt: CREATED_AT };
    const weekend = tripStarting("2027-01-15", "weekend");

    expect(sortTripsByStartDate([weekend, tour]).map((trip) => trip.id)).toEqual(["tour", "weekend"]);
  });
});
