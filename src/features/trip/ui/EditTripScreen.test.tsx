import { act, fireEvent, render, screen } from "@testing-library/react";
import { Activity } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InMemoryTripRepository } from "../adapters/inMemoryTripRepository";
import type { Trip } from "../domain/trip";
import { EditTripScreen } from "./EditTripScreen";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const trip: Trip = {
  id: "trip-1",
  name: "Northern loop",
  destinations: [{ id: "d-cnx", city: "Chiang Mai", startDate: "2026-12-01", endDate: "2026-12-05" }],
  createdAt: "2026-11-03T08:00:00.000Z",
};
const clock = { generateId: () => "d-new", now: () => "2026-11-04T08:00:00.000Z" };

function renderScreen(tripId: string) {
  const repository = new InMemoryTripRepository([trip]);
  render(<EditTripScreen tripId={tripId} repository={repository} clock={clock} />);
  return repository;
}

beforeEach(() => {
  push.mockReset();
});

describe("EditTripScreen", () => {
  it("loads the trip, saves the change and goes back to the trip page", async () => {
    const repository = renderScreen("trip-1");

    expect(await screen.findByRole("heading", { level: 1, name: "Edit trip" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to trip" })).toHaveAttribute("href", "/trips/trip-1");
    fireEvent.click(screen.getByRole("button", { name: "Add destination" }));
    fireEvent.change(screen.getByLabelText("Destination 2"), { target: { value: "Pai" } });
    fireEvent.change(screen.getByLabelText("Start date 2"), { target: { value: "06/12/2026" } });
    fireEvent.change(screen.getByLabelText("End date 2"), { target: { value: "08/12/2026" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/trips/trip-1"));
    const [saved] = await repository.list();
    expect(saved.destinations.map((destination) => destination.id)).toEqual(["d-cnx", "d-new"]);
  });

  it("shows the saved trip and can save again when its page is shown again", async () => {
    const repository = new InMemoryTripRepository([trip]);
    const screenIn = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <EditTripScreen tripId="trip-1" repository={repository} clock={clock} />
      </Activity>
    );
    const view = render(screenIn("visible"));
    fireEvent.change(await screen.findByLabelText("Destination"), { target: { value: "Chiang Mai city" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await vi.waitFor(() => expect(push).toHaveBeenCalledOnce());

    act(() => view.rerender(screenIn("hidden")));
    act(() => view.rerender(screenIn("visible")));

    expect(await screen.findByLabelText("Destination")).toHaveValue("Chiang Mai city");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  it("says when the trip doesn't exist", async () => {
    renderScreen("missing");

    expect(await screen.findByRole("heading", { level: 1, name: "Trip not found" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to your trips" })).toHaveAttribute("href", "/trips");
    expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument();
  });
});
