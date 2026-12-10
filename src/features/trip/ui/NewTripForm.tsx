"use client";

import { useRouter } from "next/navigation";
import { browserTripClock, browserTripRepository } from "../adapters/browserTrips";
import { addTrip } from "../application/tripUseCases";
import { TripForm } from "./TripForm";

/** Wires the trip form to browser storage and returns to the trip list after saving. */
export function NewTripForm() {
  const router = useRouter();
  return (
    <TripForm
      submitLabel="Create trip"
      cancelHref="/trips"
      newDestinationId={browserTripClock.generateId}
      onSave={(draft) => addTrip(browserTripRepository, draft, browserTripClock)}
      onSaved={() => router.push("/trips")}
    />
  );
}
