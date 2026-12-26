import { describe, expect, it } from "vitest";

import { nextTableSort, sortableText, sortTableRows } from "./admin-table-sort";

type Key = "name" | "count";
const rows = [
  { id: "a", name: "beta", count: 10 },
  { id: "b", name: "Alpha", count: 2 },
  { id: "c", name: "", count: 5 },
  { id: "d", name: "gamma", count: 2 }
];
const read = (row: (typeof rows)[number], key: Key) => row[key];

describe("nextTableSort", () => {
  it("starts a new column ascending and flips the same column", () => {
    expect(nextTableSort<Key>(null, "name")).toEqual({ key: "name", direction: "asc" });
    expect(nextTableSort<Key>({ key: "name", direction: "asc" }, "name")).toEqual({ key: "name", direction: "desc" });
    expect(nextTableSort<Key>({ key: "name", direction: "desc" }, "name")).toEqual({ key: "name", direction: "asc" });
    expect(nextTableSort<Key>({ key: "name", direction: "desc" }, "count")).toEqual({ key: "count", direction: "asc" });
  });
});

describe("sortTableRows", () => {
  it("keeps the order the rows were read in when nothing is chosen", () => {
    expect(sortTableRows(rows, null, read).map((row) => row.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("sorts text without regard to case and numbers by size", () => {
    expect(sortTableRows(rows, { key: "name", direction: "asc" }, read).map((row) => row.id)).toEqual(["b", "a", "d", "c"]);
    expect(sortTableRows(rows, { key: "count", direction: "desc" }, read).map((row) => row.id)).toEqual(["a", "c", "b", "d"]);
  });

  it("sinks empty values to the end both ways and never changes the input", () => {
    const copy = [...rows];

    expect(sortTableRows(rows, { key: "name", direction: "desc" }, read).map((row) => row.id)).toEqual(["d", "a", "b", "c"]);
    expect(rows).toEqual(copy);
  });
});

describe("sortableText", () => {
  it("treats the dash a blank cell shows as empty, so blanks sink in both directions", () => {
    expect(sortableText("—")).toBeNull();
    expect(sortableText("  ")).toBeNull();
    expect(sortableText("https://youtu.be/x")).toBe("https://youtu.be/x");

    const polls = [
      { id: "none-1", link: "—" },
      { id: "linked", link: "https://youtu.be/x" },
      { id: "none-2", link: "—" }
    ];
    const value = (poll: (typeof polls)[number]) => sortableText(poll.link);
    expect(sortTableRows(polls, { key: "link", direction: "asc" }, value).map((p) => p.id)).toEqual(["linked", "none-1", "none-2"]);
    expect(sortTableRows(polls, { key: "link", direction: "desc" }, value).map((p) => p.id)).toEqual(["linked", "none-1", "none-2"]);
  });
});
