"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { browserTripClock, browserTripRepository } from "../adapters/browserTrips";
import type { TripRepository } from "../application/tripRepository";
import { listTrips, updateTrip, type TripClock } from "../application/tripUseCases";
import type { Trip } from "../domain/trip";
import { storageProblemMessage } from "./storageProblemMessage";
import { TripForm } from "./TripForm";

type EditTripScreenProps = {
  tripId: string;
  repository?: TripRepository;
  clock?: TripClock;
};

type ScreenState =
  | { status: "loading" }
  | { status: "not-found" }
  | { status: "failed"; message: string }
  | { status: "ready"; trip: Trip };

const MAIN_CLASS = "mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-6 sm:px-8";

function tripPath(tripId: string) {
  return `/trips/${encodeURIComponent(tripId)}`;
}

/** Change a saved trip's name and destinations (Slice 2.5), then go back to the trip page. */
export function EditTripScreen({
  tripId,
  repository = browserTripRepository,
  clock = browserTripClock,
}: EditTripScreenProps) {
  const router = useRouter();
  const [state, setState] = useState<ScreenState>({ status: "loading" });

  useEffect(() => {
    let isCurrent = true;
    listTrips(repository).then(
      (trips) => {
        const trip = trips.find((candidate) => candidate.id === tripId);
        if (isCurrent) setState(trip ? { status: "ready", trip } : { status: "not-found" });
      },
      (error: unknown) => isCurrent && setState({ status: "failed", message: storageProblemMessage(error) }),
    );
    return () => {
      isCurrent = false;
    };
  }, [tripId, repository]);

  const back = { href: tripPath(tripId), label: "Back to trip" };

  if (state.status === "loading") {
    return (
      <>
        <AppHeader back={back} />
        <main className={MAIN_CLASS}>
          <p className="text-muted">Loading trip…</p>
        </main>
      </>
    );
  }
  if (state.status !== "ready") {
    const message =
      state.status === "failed" ? state.message : "This trip isn't saved in this browser. It may have been made on another device.";
    return (
      <>
        <AppHeader title="Trip not found" back={{ href: "/trips", label: "Back to trips" }} />
        <main className={`${MAIN_CLASS} items-start`}>
          <p role={state.status === "failed" ? "alert" : undefined}>{message}</p>
          <Link href="/trips" className="link">
            Back to your trips
          </Link>
        </main>
      </>
    );
  }

  return (
    <>
      <AppHeader title="Edit trip" subtitle={state.trip.name} back={back} />
      <main className={MAIN_CLASS}>
        <TripForm
          initialTrip={state.trip}
          submitLabel="Save changes"
          cancelHref={tripPath(tripId)}
          newDestinationId={clock.generateId}
          onSave={(draft) => updateTrip(repository, tripId, draft)}
          onSaved={(saved) => {
            // The page stays mounted but hidden after leaving it, so the form must start from the saved trip next time.
            setState({ status: "ready", trip: saved });
            router.push(tripPath(tripId));
          }}
        />
      </main>
    </>
  );
}
