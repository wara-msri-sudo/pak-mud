"use client";

import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import type { UpdateTripResult } from "../application/tripUseCases";
import {
  MAX_DESTINATIONS,
  TRIP_TEXT_MAX_LENGTH,
  type Destination,
  type DestinationErrors,
  type DestinationField,
  type Trip,
  type TripDraft,
  type TripValidationErrors,
} from "../domain/trip";
import { DateField } from "./DateField";
import { parseDayMonthYear } from "./dayMonthYear";
import { storageProblemMessage } from "./storageProblemMessage";

type TripFormProps = {
  /** The saved trip when editing. Leave out for a new trip. */
  initialTrip?: Trip;
  submitLabel: string;
  cancelHref: string;
  /** Gives each destination the visitor adds its id. */
  newDestinationId: () => string;
  onSave: (draft: TripDraft) => Promise<UpdateTripResult>;
  onSaved: (trip: Trip) => void;
};

/**
 * One destination on the form. `key` names its fields and is the same on the server and in the browser, so the page
 * hydrates. `id` is the destination's id: saved destinations keep theirs, new ones get one when the visitor saves.
 */
type DestinationRow = { key: string; id?: string; saved?: Destination };
type RowWithId = DestinationRow & { id: string };

type FormErrors = Omit<TripValidationErrors, "destinations"> & {
  destinations: Record<string, DestinationErrors>;
};

const NO_ERRORS: FormErrors = { destinations: {} };
const DATE_FORMAT_ERROR = "Enter the date as dd/mm/yyyy, for example 01/12/2026";
const NOT_SAVED_ANY_MORE = "This trip isn't saved in this browser any more.";
const OUTLINE_BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] border border-border px-4 font-medium disabled:opacity-60";

function fieldName(field: DestinationField, rowKey: string) {
  return `${field}-${rowKey}`;
}

/** Row 1 keeps the plain labels; later rows are numbered, for example "Destination 2". */
function rowLabel(label: string, rowIndex: number) {
  return rowIndex === 0 ? label : `${label} ${rowIndex + 1}`;
}

/** Dates are typed as dd/mm/yyyy. The domain only ever receives ISO dates, or "" when the text can't be read. */
function readForm(form: HTMLFormElement, rows: readonly RowWithId[]) {
  const data = new FormData(form);
  const text = (name: string) => String(data.get(name) ?? "").trim();
  // Wrongly formatted dates need a format hint, not the domain's "Enter a date".
  const formatErrors: Record<string, DestinationErrors> = {};
  const readDate = (field: DestinationField, row: RowWithId) => {
    const typed = text(fieldName(field, row.key));
    const isoDate = parseDayMonthYear(typed);
    if (isoDate === null && typed !== "") {
      formatErrors[row.id] = { ...formatErrors[row.id], [field]: DATE_FORMAT_ERROR };
    }
    return isoDate ?? "";
  };
  const draft: TripDraft = {
    name: text("name"),
    destinations: rows.map((row) => ({
      id: row.id,
      city: text(fieldName("city", row.key)),
      startDate: readDate("startDate", row),
      endDate: readDate("endDate", row),
    })),
  };
  return { draft, formatErrors };
}

function withFormatErrors(errors: TripValidationErrors, formatErrors: Record<string, DestinationErrors>): FormErrors {
  const destinations = { ...errors.destinations };
  for (const [rowId, rowErrors] of Object.entries(formatErrors)) {
    destinations[rowId] = { ...destinations[rowId], ...rowErrors };
  }
  return { ...errors, destinations };
}

/**
 * Next keeps a page mounted but hidden after the visitor leaves it (Cache Components), and shows the same state when
 * they come back. After a save the form starts fresh next time: it is rebuilt when its page is hidden.
 * A draft that was never saved is kept.
 */
export function TripForm({ onSaved, ...props }: TripFormProps) {
  const [generation, setGeneration] = useState(0);
  const savedSinceShown = useRef(false);

  useLayoutEffect(
    () => () => {
      if (!savedSinceShown.current) return;
      savedSinceShown.current = false;
      setGeneration((current) => current + 1);
    },
    [],
  );

  function handleSaved(trip: Trip) {
    savedSinceShown.current = true;
    onSaved(trip);
  }

  return <TripFormFields key={generation} {...props} onSaved={handleSaved} />;
}

function TripFormFields({ initialTrip, submitLabel, cancelHref, newDestinationId, onSave, onSaved }: TripFormProps) {
  const [rows, setRows] = useState<DestinationRow[]>(() =>
    initialTrip
      ? initialTrip.destinations.map((destination) => ({ key: destination.id, id: destination.id, saved: destination }))
      : [{ key: "new-0" }],
  );
  const addedRows = useRef(0);
  const fullHintId = useId();
  const [addedRowKey, setAddedRowKey] = useState<string | null>(null);
  const [errors, setErrors] = useState<FormErrors>(NO_ERRORS);
  const [saveProblem, setSaveProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const focusAddButtonAfterRender = useRef(false);

  // After a row is removed its Remove button is gone, so focus moves to "Add destination" once it is enabled again.
  useEffect(() => {
    if (!focusAddButtonAfterRender.current) return;
    focusAddButtonAfterRender.current = false;
    addButtonRef.current?.focus();
  }, [rows]);

  function addRow() {
    addedRows.current += 1;
    const key = `new-${addedRows.current}`;
    setRows((current) => [...current, { key }]);
    setAddedRowKey(key);
  }

  function removeRow(rowKey: string) {
    setRows((current) => current.filter((row) => row.key !== rowKey));
    // Errors such as "Starts before Bangkok ends" may be about the removed row, so they wait for the next save.
    setErrors((current) => ({ ...current, destinations: {} }));
    focusAddButtonAfterRender.current = true;
  }

  /** New destinations get their id on the first save, and keep it if that save is refused. */
  function rowsWithIds(): RowWithId[] {
    const withIds = rows.map((row) => ({ ...row, id: row.id ?? newDestinationId() }));
    setRows(withIds);
    return withIds;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setSaveProblem(null);
    setErrors(NO_ERRORS);
    try {
      const { draft, formatErrors } = readForm(event.currentTarget, rowsWithIds());
      const result = await onSave(draft);
      if (result.ok) {
        onSaved(result.trip);
        return;
      }
      if ("notFound" in result) {
        setSaveProblem(NOT_SAVED_ANY_MORE);
      } else {
        setErrors(withFormatErrors(result.errors, formatErrors));
      }
    } catch (error) {
      setSaveProblem(storageProblemMessage(error));
    }
    setIsSaving(false);
  }

  const isFull = rows.length >= MAX_DESTINATIONS;

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
      {saveProblem && (
        <p role="alert" className="rounded-xl border border-danger p-4">
          {saveProblem}
        </p>
      )}
      <TextField
        name="name"
        label="Trip name"
        defaultValue={initialTrip?.name}
        error={errors.name}
      />
      {rows.map((row, rowIndex) => {
        const rowErrors = (row.id && errors.destinations[row.id]) || {};
        return (
          <div key={row.key} className="grid gap-5 rounded-xl border border-border p-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <TextField
                name={fieldName("city", row.key)}
                label={rowLabel("Destination", rowIndex)}
                defaultValue={row.saved?.city}
                error={rowErrors.city}
                autoFocus={row.key === addedRowKey}
              />
            </div>
            <DateField
              name={fieldName("startDate", row.key)}
              label={rowLabel("Start date", rowIndex)}
              defaultValue={row.saved?.startDate}
              error={rowErrors.startDate}
            />
            <DateField
              name={fieldName("endDate", row.key)}
              label={rowLabel("End date", rowIndex)}
              defaultValue={row.saved?.endDate}
              error={rowErrors.endDate}
            />
            {rows.length > 1 && (
              <button
                type="button"
                onClick={() => removeRow(row.key)}
                aria-label={`Remove destination ${rowIndex + 1}`}
                className="link min-h-11 justify-self-start"
              >
                Remove
              </button>
            )}
          </div>
        );
      })}
      <div className="flex flex-col items-start gap-1.5">
        <button
          ref={addButtonRef}
          type="button"
          onClick={addRow}
          disabled={isFull}
          aria-describedby={isFull ? fullHintId : undefined}
          className={OUTLINE_BUTTON}
        >
          Add destination
        </button>
        {isFull && (
          <p id={fullHintId} className="text-sm text-muted">
            Up to {MAX_DESTINATIONS} destinations
          </p>
        )}
        {errors.destinationCount && <p className="text-sm text-danger">{errors.destinationCount}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={isSaving} className="button-primary">
          {submitLabel}
        </button>
        <Link href={cancelHref} className="link">
          Cancel
        </Link>
      </div>
    </form>
  );
}

type TextFieldProps = {
  name: string;
  label: string;
  defaultValue?: string;
  error?: string;
  autoFocus?: boolean;
};

/** Ids come from useId: Next keeps the previous page mounted but hidden, and its form may use the same names. */
function TextField({ name, label, defaultValue, error, autoFocus }: TextFieldProps) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="font-medium">
        {label}
      </label>
      <input
        id={inputId}
        name={name}
        type="text"
        autoComplete="off"
        maxLength={TRIP_TEXT_MAX_LENGTH}
        defaultValue={defaultValue}
        autoFocus={autoFocus}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="field-input"
      />
      {error && (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
