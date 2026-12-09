"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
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

/** One destination on the form. Saved destinations keep their id and start with their values. */
type DestinationRow = { id: string; saved?: Destination };

type FormErrors = Omit<TripValidationErrors, "destinations"> & {
  destinations: Record<string, DestinationErrors>;
};

const NO_ERRORS: FormErrors = { destinations: {} };
const DATE_FORMAT_ERROR = "Enter the date as dd/mm/yyyy, for example 01/12/2026";
const NOT_SAVED_ANY_MORE = "This trip isn't saved in this browser any more.";
const OUTLINE_BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] border border-border px-4 font-medium disabled:opacity-60";

function fieldName(field: DestinationField, rowId: string) {
  return `${field}-${rowId}`;
}

/** Row 1 keeps the plain labels; later rows are numbered, for example "Destination 2". */
function rowLabel(label: string, rowIndex: number) {
  return rowIndex === 0 ? label : `${label} ${rowIndex + 1}`;
}

/** Dates are typed as dd/mm/yyyy. The domain only ever receives ISO dates, or "" when the text can't be read. */
function readForm(form: HTMLFormElement, rows: readonly DestinationRow[]) {
  const data = new FormData(form);
  const text = (name: string) => String(data.get(name) ?? "").trim();
  // Wrongly formatted dates need a format hint, not the domain's "Enter a date".
  const formatErrors: Record<string, DestinationErrors> = {};
  const readDate = (field: DestinationField, rowId: string) => {
    const typed = text(fieldName(field, rowId));
    const isoDate = parseDayMonthYear(typed);
    if (isoDate === null && typed !== "") {
      formatErrors[rowId] = { ...formatErrors[rowId], [field]: DATE_FORMAT_ERROR };
    }
    return isoDate ?? "";
  };
  const draft: TripDraft = {
    name: text("name"),
    destinations: rows.map(({ id }) => ({
      id,
      city: text(fieldName("city", id)),
      startDate: readDate("startDate", id),
      endDate: readDate("endDate", id),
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

export function TripForm({ initialTrip, submitLabel, cancelHref, newDestinationId, onSave, onSaved }: TripFormProps) {
  const [rows, setRows] = useState<DestinationRow[]>(() =>
    initialTrip
      ? initialTrip.destinations.map((destination) => ({ id: destination.id, saved: destination }))
      : [{ id: newDestinationId() }],
  );
  const [addedRowId, setAddedRowId] = useState<string | null>(null);
  const [errors, setErrors] = useState<FormErrors>(NO_ERRORS);
  const [saveProblem, setSaveProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  function addRow() {
    const id = newDestinationId();
    setRows((current) => [...current, { id }]);
    setAddedRowId(id);
  }

  function removeRow(rowId: string) {
    setRows((current) => current.filter((row) => row.id !== rowId));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setSaveProblem(null);
    setErrors(NO_ERRORS);
    try {
      const { draft, formatErrors } = readForm(event.currentTarget, rows);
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
        const rowErrors = errors.destinations[row.id] ?? {};
        return (
          <div key={row.id} className="grid gap-5 rounded-xl border border-border p-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <TextField
                name={fieldName("city", row.id)}
                label={rowLabel("Destination", rowIndex)}
                defaultValue={row.saved?.city}
                error={rowErrors.city}
                autoFocus={row.id === addedRowId}
              />
            </div>
            <DateField
              name={fieldName("startDate", row.id)}
              label={rowLabel("Start date", rowIndex)}
              defaultValue={row.saved?.startDate}
              error={rowErrors.startDate}
            />
            <DateField
              name={fieldName("endDate", row.id)}
              label={rowLabel("End date", rowIndex)}
              defaultValue={row.saved?.endDate}
              error={rowErrors.endDate}
            />
            {rows.length > 1 && (
              <button
                type="button"
                onClick={() => removeRow(row.id)}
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
        <button type="button" onClick={addRow} disabled={rows.length >= MAX_DESTINATIONS} className={OUTLINE_BUTTON}>
          Add destination
        </button>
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
