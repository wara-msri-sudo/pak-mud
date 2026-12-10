import { beforeEach, describe, expect, it } from "vitest";
import { hasStringFields, VersionedLocalStorageList, type StorageProblem } from "./versionedLocalStorage";

const KEY = "test:notes";

type Note = { id: string; text: string };

class NoteStorageError extends Error {
  constructor(readonly problem: StorageProblem) {
    super(problem);
  }
}

function isNote(value: unknown): value is Note {
  return hasStringFields(value, ["id", "text"]);
}

/** Version 1 stored { id, body }. Version 2 renames body to text. */
function upgradeV1Note(value: unknown): Note | null {
  return hasStringFields(value, ["id", "body"]) ? { id: value.id, text: value.body } : null;
}

function notesList() {
  return new VersionedLocalStorageList<Note>({
    getStorage: () => window.localStorage,
    key: KEY,
    schemaVersion: 2,
    listField: "notes",
    isItem: isNote,
    upgrades: { 1: upgradeV1Note },
    toError: (problem) => new NoteStorageError(problem),
  });
}

function store(value: unknown) {
  window.localStorage.setItem(KEY, JSON.stringify(value));
}

function readProblem(): StorageProblem | undefined {
  try {
    notesList().read();
    return undefined;
  } catch (error) {
    return (error as NoteStorageError).problem;
  }
}

beforeEach(() => {
  window.localStorage.clear();
});

describe("VersionedLocalStorageList upgrades", () => {
  it("upgrades an older version in memory and leaves storage as it was", () => {
    store({ schemaVersion: 1, notes: [{ id: "n1", body: "Hello" }] });
    const before = window.localStorage.getItem(KEY);

    expect(notesList().read()).toEqual([{ id: "n1", text: "Hello" }]);
    expect(window.localStorage.getItem(KEY)).toBe(before);
  });

  it("writes only the current version after reading an older one", () => {
    store({ schemaVersion: 1, notes: [{ id: "n1", body: "Hello" }] });
    const list = notesList();

    list.write(list.read());

    expect(JSON.parse(window.localStorage.getItem(KEY) ?? "null")).toEqual({
      schemaVersion: 2,
      notes: [{ id: "n1", text: "Hello" }],
    });
  });

  it.each([
    ["a version with no upgrade", { schemaVersion: 0, notes: [] }],
    ["a newer version", { schemaVersion: 3, notes: [] }],
    ["an older item the upgrade cannot read", { schemaVersion: 1, notes: [{ id: "n1" }] }],
    ["an older version whose list is not a list", { schemaVersion: 1, notes: {} }],
  ])("treats %s as corrupt", (_label, value) => {
    store(value);

    expect(readProblem()).toBe("corrupt");
  });

  it("does not upgrade items already in the current version", () => {
    store({ schemaVersion: 2, notes: [{ id: "n1", body: "Hello" }] });

    expect(readProblem()).toBe("corrupt");
  });
});
