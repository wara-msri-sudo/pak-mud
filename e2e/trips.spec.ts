import { expect, test, type Page } from "@playwright/test";

const TRIPS_STORAGE_KEY = "pak-mud:trips";

type TripInput = { name: string; destination: string; startDate: string; endDate: string };

async function createTrip(page: Page, trip: TripInput) {
  await page.goto("/trips/new");
  await page.getByLabel("Trip name").fill(trip.name);
  await page.getByLabel("Destination").fill(trip.destination);
  await page.getByLabel("Start date", { exact: true }).fill(trip.startDate);
  await page.getByLabel("End date", { exact: true }).fill(trip.endDate);
  await page.getByRole("button", { name: "Create trip" }).click();
  await expect(page).toHaveURL("/trips");
}

test("a visitor creates trips and still sees them after a reload", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Plan a trip" }).click();
  await expect(page.getByRole("link", { name: "Create your first trip" })).toBeVisible();

  await createTrip(page, { name: "Islands", destination: "Krabi", startDate: "10/01/2027", endDate: "14/01/2027" });
  await createTrip(page, {
    name: "Northern loop",
    destination: "Chiang Mai",
    startDate: "01/12/2026",
    endDate: "05/12/2026",
  });

  await page.reload();
  const items = page.getByRole("listitem");
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toContainText("Northern loop");
  await expect(items.nth(0)).toContainText("01/12/2026 – 05/12/2026 · 5 days");
  await expect(items.nth(1)).toContainText("Islands");
});

test("an invalid form shows errors and saves nothing", async ({ page }) => {
  await page.goto("/trips/new");
  await page.getByLabel("Start date", { exact: true }).fill("05/12/2026");
  await page.getByLabel("End date", { exact: true }).fill("01/12/2026");
  await page.getByRole("button", { name: "Create trip" }).click();

  await expect(page.getByText("Enter a trip name")).toBeVisible();
  await expect(page.getByText("Enter a destination")).toBeVisible();
  await expect(page.getByText("End date must be on or after the start date")).toBeVisible();
  await expect(page).toHaveURL("/trips/new");
  expect(await page.evaluate((key) => localStorage.getItem(key), TRIPS_STORAGE_KEY)).toBeNull();
});

test("corrupt saved data shows a notice instead of crashing", async ({ page }) => {
  await page.goto("/trips");
  await page.evaluate((key) => localStorage.setItem(key, "{not json"), TRIPS_STORAGE_KEY);

  await page.reload();

  await expect(page.getByRole("heading", { name: "Your trips" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("We couldn't read your saved trips.");
});

test("the header band offers a new trip and a way back", async ({ page }) => {
  await page.goto("/trips");
  await page.getByRole("banner").getByRole("link", { name: "New trip" }).click();
  await expect(page).toHaveURL("/trips/new");

  await page.getByRole("link", { name: "Back to trips" }).click();
  await expect(page).toHaveURL("/trips");
});

test("a trip saved before dd/mm/yyyy still shows, in the new format", async ({ page }) => {
  await page.goto("/trips");
  await page.evaluate((key) => {
    const trip = { id: "old", name: "Old trip", destination: "Ayutthaya", startDate: "2026-12-01",
      endDate: "2026-12-02", createdAt: "2026-11-01T00:00:00.000Z" };
    localStorage.setItem(key, JSON.stringify({ schemaVersion: 1, trips: [trip] }));
  }, TRIPS_STORAGE_KEY);

  await page.reload();

  await expect(page.getByRole("listitem")).toContainText("01/12/2026 – 02/12/2026 · 2 days");
});

test("the calendar button fills the date as dd/mm/yyyy", async ({ page }) => {
  await page.goto("/trips/new");
  await page.getByRole("button", { name: "Choose start date" }).click();
  await page.locator('input[type="date"]').first().fill("2026-12-24");

  await expect(page.getByLabel("Start date", { exact: true })).toHaveValue("24/12/2026");
});

test("a date typed month-first asks for dd/mm/yyyy", async ({ page }) => {
  await page.goto("/trips/new");
  await page.getByLabel("Trip name").fill("Northern loop");
  await page.getByLabel("Destination").fill("Chiang Mai");
  await page.getByLabel("Start date", { exact: true }).fill("12/01/2026");
  await page.getByLabel("End date", { exact: true }).fill("12/31/2026");
  await page.getByRole("button", { name: "Create trip" }).click();

  await expect(page.getByText("Enter the date as dd/mm/yyyy, for example 01/12/2026")).toBeVisible();
  await expect(page).toHaveURL("/trips/new");
});

// Slice 2.5: trips with several destinations.

type DestinationInput = { city: string; startDate: string; endDate: string };

/**
 * Row 1 keeps the plain labels; later rows are numbered, for example "Destination 2".
 * Only visible fields: after client-side navigation Next keeps the previous page mounted but hidden.
 */
async function fillDestination(page: Page, row: number, destination: DestinationInput) {
  const suffix = row === 1 ? "" : ` ${row}`;
  const field = (label: string) => page.getByLabel(`${label}${suffix}`, { exact: true }).filter({ visible: true });
  await field("Destination").fill(destination.city);
  await field("Start date").fill(destination.startDate);
  await field("End date").fill(destination.endDate);
}

const BANGKOK = { city: "Bangkok", startDate: "08/01/2027", endDate: "11/01/2027" };
const CHIANG_MAI = { city: "Chiang Mai", startDate: "12/01/2027", endDate: "16/01/2027" };
const KRABI = { city: "Krabi", startDate: "18/01/2027", endDate: "21/01/2027" };

test("a visitor plans a trip with several cities and still sees it after a reload", async ({ page }) => {
  await page.goto("/trips/new");
  await page.getByLabel("Trip name").fill("Grand tour");
  await fillDestination(page, 1, CHIANG_MAI);
  await page.getByRole("button", { name: "Add destination" }).click();
  await fillDestination(page, 2, BANGKOK);
  await page.getByRole("button", { name: "Create trip" }).click();
  await expect(page).toHaveURL("/trips");

  await page.reload();

  const card = page.getByRole("listitem").filter({ hasText: "Grand tour" });
  await expect(card).toContainText("Bangkok → Chiang Mai");
  await expect(card).toContainText("08/01/2027 – 16/01/2027 · 9 days");
});

test("overlapping destinations show an error and save nothing", async ({ page }) => {
  await page.goto("/trips/new");
  await page.getByLabel("Trip name").fill("Grand tour");
  await fillDestination(page, 1, BANGKOK);
  await page.getByRole("button", { name: "Add destination" }).click();
  await fillDestination(page, 2, { ...CHIANG_MAI, startDate: "11/01/2027" });
  await page.getByRole("button", { name: "Create trip" }).click();

  await expect(page.getByText("Starts before Bangkok ends")).toBeVisible();
  await expect(page).toHaveURL("/trips/new");
  expect(await page.evaluate((key) => localStorage.getItem(key), TRIPS_STORAGE_KEY)).toBeNull();
});

test("a visitor edits a saved trip's destinations from the trip page", async ({ page }) => {
  await page.goto("/trips/new");
  await page.getByLabel("Trip name").fill("Grand tour");
  await fillDestination(page, 1, BANGKOK);
  await page.getByRole("button", { name: "Add destination" }).click();
  await fillDestination(page, 2, CHIANG_MAI);
  await page.getByRole("button", { name: "Create trip" }).click();
  await page.getByRole("link", { name: /Grand tour/ }).click();

  await page.getByRole("link", { name: "Edit trip" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Edit trip" })).toBeVisible();
  await page.getByRole("button", { name: "Remove destination 1" }).click();
  await page.getByRole("button", { name: "Add destination" }).click();
  await fillDestination(page, 2, KRABI);
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Grand tour" })).toBeVisible();
  await expect(page.getByText("12/01/2027 – 21/01/2027 · 10 days")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Find places in Chiang Mai, Krabi" })).toBeVisible();
  await page.getByRole("link", { name: "Back to trips" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Grand tour" })).toContainText("Chiang Mai → Krabi");
});

test("a one-city trip saved before Slice 2.5 opens, can be edited, and is then stored as version 2", async ({ page }) => {
  await page.goto("/trips");
  await page.evaluate((key) => {
    const trip = { id: "old", name: "Old trip", destination: "Ayutthaya", startDate: "2026-12-01",
      endDate: "2026-12-02", createdAt: "2026-11-01T00:00:00.000Z" };
    localStorage.setItem(key, JSON.stringify({ schemaVersion: 1, trips: [trip] }));
  }, TRIPS_STORAGE_KEY);
  await page.reload();

  await page.getByRole("link", { name: /Old trip/ }).click();
  await expect(page.getByRole("heading", { name: "Find places in Ayutthaya" })).toBeVisible();
  await page.getByRole("link", { name: "Edit trip" }).click();
  await expect(page.getByLabel("Destination", { exact: true })).toHaveValue("Ayutthaya");
  await page.getByRole("button", { name: "Add destination" }).click();
  await fillDestination(page, 2, { city: "Lopburi", startDate: "03/12/2026", endDate: "03/12/2026" });
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("01/12/2026 – 03/12/2026 · 3 days")).toBeVisible();

  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null"), TRIPS_STORAGE_KEY);
  expect(stored.schemaVersion).toBe(2);
  expect(stored.trips[0].destinations.map((destination: { city: string }) => destination.city)).toEqual([
    "Ayutthaya",
    "Lopburi",
  ]);
  expect(stored.trips[0].destinations[0].id).toBe("old:1");
});

// Next keeps a page mounted but hidden after leaving it; coming back by a link must show a usable form.

test("a visitor creates two trips one after the other through the New trip link", async ({ page }) => {
  await page.goto("/trips");
  for (const name of ["First trip", "Second trip"]) {
    await page.getByRole("banner").getByRole("link", { name: "New trip" }).click();
    await expect(page.getByRole("textbox", { name: "Trip name" })).toHaveValue("");
    await page.getByRole("textbox", { name: "Trip name" }).fill(name);
    await fillDestination(page, 1, BANGKOK);
    await page.getByRole("button", { name: "Create trip" }).click();
    await expect(page).toHaveURL("/trips");
  }

  await expect(page.getByRole("listitem")).toHaveCount(2);
});

test("a visitor edits the same trip twice through the Edit trip link", async ({ page }) => {
  await createTrip(page, { name: "Grand tour", destination: "Bangkok", startDate: "08/01/2027", endDate: "11/01/2027" });
  await page.getByRole("link", { name: /Grand tour/ }).click();

  for (const city of ["Bangkok city", "Krung Thep"]) {
    await page.getByRole("link", { name: "Edit trip" }).click();
    const save = page.getByRole("button", { name: "Save changes" });
    await expect(save).toBeEnabled();
    await page.getByRole("textbox", { name: "Destination", exact: true }).fill(city);
    await save.click();
    await expect(page.getByRole("heading", { name: `Find places in ${city}` })).toBeVisible();
  }

  await page.getByRole("link", { name: "Edit trip" }).click();
  await expect(page.getByRole("textbox", { name: "Destination", exact: true })).toHaveValue("Krung Thep");
});
