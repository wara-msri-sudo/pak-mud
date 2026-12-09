import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { Activity } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { InMemoryTripRepository } from "../adapters/inMemoryTripRepository";
import { TripStorageError, type TripRepository } from "../application/tripRepository";
import { addTrip, updateTrip } from "../application/tripUseCases";
import { MAX_DESTINATIONS, type Trip, type TripDraft } from "../domain/trip";
import { TripForm } from "./TripForm";

const CREATED_AT = "2026-11-03T08:00:00.000Z";
const clock = { generateId: () => "trip-1", now: () => CREATED_AT };

type DestinationInput = { city: string; startDate: string; endDate: string };

function destinationIds() {
  let next = 0;
  return () => `d-${++next}`;
}

/** The new-trip form, saving through addTrip as the app does. */
function renderNewTripForm(repository: TripRepository = new InMemoryTripRepository()) {
  const onSaved = vi.fn();
  render(
    <TripForm
      submitLabel="Create trip"
      cancelHref="/trips"
      newDestinationId={destinationIds()}
      onSave={(draft: TripDraft) => addTrip(repository, draft, clock)}
      onSaved={onSaved}
    />,
  );
  return { repository, onSaved };
}

/** Row 1 keeps the plain labels; later rows are numbered, for example "Destination 2". */
function suffix(row: number) {
  return row === 1 ? "" : ` ${row}`;
}

function fillDestination(row: number, values: DestinationInput) {
  fireEvent.change(screen.getByLabelText(`Destination${suffix(row)}`), { target: { value: values.city } });
  fireEvent.change(screen.getByLabelText(`Start date${suffix(row)}`), { target: { value: values.startDate } });
  fireEvent.change(screen.getByLabelText(`End date${suffix(row)}`), { target: { value: values.endDate } });
}

function fillForm(values: { name: string } & DestinationInput) {
  fireEvent.change(screen.getByLabelText("Trip name"), { target: { value: values.name } });
  fillDestination(1, values);
}

function addDestination() {
  fireEvent.click(screen.getByRole("button", { name: "Add destination" }));
}

function submit(label = "Create trip") {
  fireEvent.click(screen.getByRole("button", { name: label }));
}

const chiangMai = { city: "Chiang Mai", startDate: "01/12/2026", endDate: "05/12/2026" };
const pai = { city: "Pai", startDate: "06/12/2026", endDate: "08/12/2026" };

describe("TripForm", () => {
  it("saves a one-city trip and reports it", async () => {
    const { repository, onSaved } = renderNewTripForm();

    fillForm({ name: "Northern loop", ...chiangMai });
    submit();

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(await repository.list()).toEqual([
      {
        id: "trip-1",
        name: "Northern loop",
        destinations: [{ id: "d-1", city: "Chiang Mai", startDate: "2026-12-01", endDate: "2026-12-05" }],
        createdAt: CREATED_AT,
      },
    ]);
  });

  it("adds a second destination and saves both in date order", async () => {
    const { repository, onSaved } = renderNewTripForm();

    fillForm({ name: "Northern loop", ...pai });
    addDestination();
    fillDestination(2, chiangMai);
    submit();

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    const [saved] = await repository.list();
    expect(saved.destinations.map((destination) => destination.city)).toEqual(["Chiang Mai", "Pai"]);
  });

  it("moves focus to the new destination", () => {
    renderNewTripForm();

    addDestination();

    expect(screen.getByLabelText("Destination 2")).toHaveFocus();
  });

  it("removes a destination, but never the last one", async () => {
    const { repository, onSaved } = renderNewTripForm();
    expect(screen.queryByRole("button", { name: /Remove destination/ })).not.toBeInTheDocument();

    fillForm({ name: "Northern loop", ...chiangMai });
    addDestination();
    fillDestination(2, pai);
    fireEvent.click(screen.getByRole("button", { name: "Remove destination 1" }));
    submit();

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(screen.queryByRole("button", { name: /Remove destination/ })).not.toBeInTheDocument();
    const [saved] = await repository.list();
    expect(saved.destinations.map((destination) => destination.city)).toEqual(["Pai"]);
  });

  it(`stops adding at ${MAX_DESTINATIONS} destinations`, () => {
    renderNewTripForm();

    for (let added = 1; added < MAX_DESTINATIONS; added++) addDestination();

    expect(screen.getByLabelText(`Destination ${MAX_DESTINATIONS}`)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add destination" })).toBeDisabled();
  });

  it("shows an overlap next to the destination that overlaps and saves nothing", async () => {
    const { repository, onSaved } = renderNewTripForm();

    fillForm({ name: "Northern loop", ...chiangMai });
    addDestination();
    fillDestination(2, { ...pai, startDate: "05/12/2026" });
    submit();

    expect(await screen.findByText("Starts before Chiang Mai ends")).toBeInTheDocument();
    expect(screen.getByLabelText("Start date 2")).toHaveAccessibleDescription(
      "Starts before Chiang Mai ends Format: dd/mm/yyyy",
    );
    expect(screen.getByLabelText("Start date")).not.toHaveAttribute("aria-invalid");
    expect(await repository.list()).toEqual([]);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("shows an error next to each invalid field and saves nothing", async () => {
    const { repository, onSaved } = renderNewTripForm();

    fillForm({ name: " ", city: "", startDate: "05/12/2026", endDate: "01/12/2026" });
    submit();

    expect(await screen.findByText("Enter a trip name")).toBeInTheDocument();
    expect(screen.getByLabelText("Trip name")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Trip name")).toHaveAccessibleDescription("Enter a trip name");
    expect(screen.getByLabelText("Destination")).toHaveAccessibleDescription("Enter a destination");
    expect(screen.getByLabelText("End date")).toHaveAccessibleDescription(
      "End date must be on or after the start date Format: dd/mm/yyyy",
    );
    expect(screen.getByLabelText("Start date")).not.toHaveAttribute("aria-invalid");
    expect(await repository.list()).toEqual([]);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("explains when the trip cannot be saved", async () => {
    const repository: TripRepository = {
      list: async () => [],
      save: () => Promise.reject(new TripStorageError("unavailable")),
    };
    const { onSaved } = renderNewTripForm(repository);

    fillForm({ name: "Northern loop", ...chiangMai });
    submit();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your browser is blocking storage, so trips can't be saved on this device.",
    );
    expect(onSaved).not.toHaveBeenCalled();
  });

  it.each([
    ["month first", "12/31/2026"],
    ["an impossible day", "31/02/2027"],
    ["an ISO date", "2026-12-01"],
  ])("asks for dd/mm/yyyy when a date is typed as %s, and saves nothing", async (_label, typed) => {
    const { repository, onSaved } = renderNewTripForm();

    fillForm({ name: "Northern loop", ...chiangMai });
    addDestination();
    fillDestination(2, { ...pai, endDate: typed });
    submit();

    expect(await screen.findByText("Enter the date as dd/mm/yyyy, for example 01/12/2026")).toBeInTheDocument();
    expect(screen.getByLabelText("End date 2")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("End date")).not.toHaveAttribute("aria-invalid");
    expect(await repository.list()).toEqual([]);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("still says a date is missing when the field is empty", async () => {
    renderNewTripForm();

    fillForm({ name: "Northern loop", ...chiangMai, startDate: "" });
    submit();

    expect(await screen.findByText("Enter a start date")).toBeInTheDocument();
  });

  it("clears old field errors when a later save fails", async () => {
    const repository: TripRepository = {
      list: async () => [],
      save: () => Promise.reject(new TripStorageError("unavailable")),
    };
    renderNewTripForm(repository);
    fillForm({ name: "", ...chiangMai });
    submit();
    await screen.findByText("Enter a trip name");

    fireEvent.change(screen.getByLabelText("Trip name"), { target: { value: "Northern loop" } });
    submit();

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("Enter a trip name")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Trip name")).not.toHaveAttribute("aria-invalid");
  });

  describe("editing a saved trip", () => {
    const saved: Trip = {
      id: "trip-1",
      name: "Northern loop",
      destinations: [
        { id: "d-cnx", city: "Chiang Mai", startDate: "2026-12-01", endDate: "2026-12-05" },
        { id: "d-pai", city: "Pai", startDate: "2026-12-06", endDate: "2026-12-08" },
      ],
      createdAt: CREATED_AT,
    };

    function renderEditForm() {
      const repository = new InMemoryTripRepository([saved]);
      const onSaved = vi.fn();
      render(
        <TripForm
          initialTrip={saved}
          submitLabel="Save changes"
          cancelHref="/trips/trip-1"
          newDestinationId={destinationIds()}
          onSave={(draft) => updateTrip(repository, saved.id, draft)}
          onSaved={onSaved}
        />,
      );
      return { repository, onSaved };
    }

    it("starts filled in with the trip", () => {
      renderEditForm();

      expect(screen.getByLabelText("Trip name")).toHaveValue("Northern loop");
      expect(screen.getByLabelText("Destination")).toHaveValue("Chiang Mai");
      expect(screen.getByLabelText("Start date")).toHaveValue("01/12/2026");
      expect(screen.getByLabelText("End date 2")).toHaveValue("08/12/2026");
      expect(screen.getByRole("link", { name: "Cancel" })).toHaveAttribute("href", "/trips/trip-1");
    });

    it("saves changes and keeps the ids of destinations that stay", async () => {
      const { repository, onSaved } = renderEditForm();

      fireEvent.change(screen.getByLabelText("Destination 2"), { target: { value: "Pai town" } });
      addDestination();
      fillDestination(3, { city: "Chiang Rai", startDate: "10/12/2026", endDate: "12/12/2026" });
      submit("Save changes");

      await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
      const [updated] = await repository.list();
      expect(updated.destinations).toEqual([
        saved.destinations[0],
        { ...saved.destinations[1], city: "Pai town" },
        { id: "d-1", city: "Chiang Rai", startDate: "2026-12-10", endDate: "2026-12-12" },
      ]);
      expect(updated.createdAt).toBe(CREATED_AT);
    });
  });

  it("renders the same markup on the server every time, so the page hydrates", () => {
    const randomIds = () => Math.random().toString(36);
    const page = () =>
      renderToString(
        <TripForm submitLabel="Create trip" cancelHref="/trips" newDestinationId={randomIds} onSave={vi.fn()} onSaved={vi.fn()} />,
      );

    expect(page()).toBe(page());
  });

  it("creates destination ids only when saving, once per destination", async () => {
    const newDestinationId = vi.fn(destinationIds());
    const repository = new InMemoryTripRepository();
    render(
      <TripForm
        submitLabel="Create trip"
        cancelHref="/trips"
        newDestinationId={newDestinationId}
        onSave={(draft) => addTrip(repository, draft, clock)}
        onSaved={vi.fn()}
      />,
    );
    addDestination();
    expect(newDestinationId).not.toHaveBeenCalled();

    fillForm({ name: "", ...chiangMai });
    fillDestination(2, pai);
    submit();
    await screen.findByText("Enter a trip name");
    fireEvent.change(screen.getByLabelText("Trip name"), { target: { value: "Northern loop" } });
    submit();

    await vi.waitFor(async () => expect(await repository.list()).toHaveLength(1));
    expect(newDestinationId).toHaveBeenCalledTimes(2);
    const [saved] = await repository.list();
    expect(saved.destinations.map((destination) => destination.id)).toEqual(["d-1", "d-2"]);
  });

  it("starts fresh when its page is shown again after a save", async () => {
    // Next keeps a page mounted but hidden (Activity) after navigating away, then shows it again.
    const repository = new InMemoryTripRepository();
    const onSaved = vi.fn();
    const form = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <TripForm
          submitLabel="Create trip"
          cancelHref="/trips"
          newDestinationId={destinationIds()}
          onSave={(draft) => addTrip(repository, draft, clock)}
          onSaved={onSaved}
        />
      </Activity>
    );
    const view = render(form("visible"));
    fillForm({ name: "Northern loop", ...chiangMai });
    addDestination();
    fillDestination(2, pai);
    submit();
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce());

    act(() => view.rerender(form("hidden")));
    act(() => view.rerender(form("visible")));

    expect(screen.getByRole("button", { name: "Create trip" })).toBeEnabled();
    expect(screen.getByLabelText("Trip name")).toHaveValue("");
    expect(screen.getByLabelText("Start date")).toHaveValue("");
    expect(screen.queryByLabelText("Destination 2")).not.toBeInTheDocument();
  });

  it("keeps an unsaved draft when its page is shown again", () => {
    const form = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <TripForm submitLabel="Create trip" cancelHref="/trips" newDestinationId={destinationIds()} onSave={vi.fn()} onSaved={vi.fn()} />
      </Activity>
    );
    const view = render(form("visible"));
    fillForm({ name: "Northern loop", ...chiangMai });

    act(() => view.rerender(form("hidden")));
    act(() => view.rerender(form("visible")));

    expect(screen.getByLabelText("Trip name")).toHaveValue("Northern loop");
    expect(screen.getByLabelText("Start date")).toHaveValue("01/12/2026");
  });

  it("clears destination errors and keeps focus in the form when a destination is removed", async () => {
    renderNewTripForm();
    fillForm({ name: "Northern loop", ...chiangMai });
    addDestination();
    fillDestination(2, { ...pai, startDate: "05/12/2026" });
    submit();
    await screen.findByText("Starts before Chiang Mai ends");

    fireEvent.click(screen.getByRole("button", { name: "Remove destination 1" }));

    expect(screen.queryByText("Starts before Chiang Mai ends")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add destination" })).toHaveFocus();
  });

  it(`says why no more destinations can be added at ${MAX_DESTINATIONS}`, () => {
    renderNewTripForm();
    expect(screen.queryByText(`Up to ${MAX_DESTINATIONS} destinations`)).not.toBeInTheDocument();

    for (let added = 1; added < MAX_DESTINATIONS; added++) addDestination();

    expect(screen.getByRole("button", { name: "Add destination" })).toHaveAccessibleDescription(
      `Up to ${MAX_DESTINATIONS} destinations`,
    );
  });

  it("keeps each label on its own field when another form with the same destinations is on the page", () => {
    // Next keeps the previous page mounted but hidden, so the new-trip form and the edit form can share a document.
    const saved: Trip = {
      id: "trip-1",
      name: "Northern loop",
      destinations: [{ id: "d-1", city: "Chiang Mai", startDate: "2026-12-01", endDate: "2026-12-05" }],
      createdAt: CREATED_AT,
    };
    const formProps = {
      submitLabel: "Save",
      cancelHref: "/trips",
      newDestinationId: destinationIds(),
      onSave: async () => ({ ok: false as const, notFound: true as const }),
      onSaved: vi.fn(),
    };
    const hidden = render(<TripForm {...formProps} />).container;
    const edit = render(<TripForm {...formProps} initialTrip={saved} />).container;

    expect(within(edit).getByLabelText("Trip name")).toHaveValue("Northern loop");
    expect(within(edit).getByLabelText("Destination")).toHaveValue("Chiang Mai");
    expect(within(edit).getByLabelText("Start date")).toHaveValue("01/12/2026");
    expect(within(hidden).getByLabelText("Destination")).toHaveValue("");
  });

  it("explains when the trip being edited is no longer saved", async () => {
    const onSaved = vi.fn();
    render(
      <TripForm
        submitLabel="Save changes"
        cancelHref="/trips"
        newDestinationId={destinationIds()}
        onSave={async () => ({ ok: false, notFound: true })}
        onSaved={onSaved}
      />,
    );

    fillForm({ name: "Northern loop", ...chiangMai });
    submit("Save changes");

    expect(await screen.findByRole("alert")).toHaveTextContent("This trip isn't saved in this browser any more.");
    expect(onSaved).not.toHaveBeenCalled();
  });
});
