import type { Metadata } from "next";
import { Suspense } from "react";
import { AppHeader } from "@/components/AppHeader";
import { EditTripScreen } from "@/features/trip/ui/EditTripScreen";

export const metadata: Metadata = { title: "Edit trip · Pak Mud" };

/** The trip id is runtime data (Cache Components), so it is read inside Suspense behind a static loading shell. */
export default function EditTripPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<EditTripLoadingShell />}>
      {params.then(({ id }) => (
        <EditTripScreen tripId={id} />
      ))}
    </Suspense>
  );
}

function EditTripLoadingShell() {
  return (
    <>
      <AppHeader back={{ href: "/trips", label: "Back to trips" }} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-8">
        <p className="text-muted">Loading trip…</p>
      </main>
    </>
  );
}
