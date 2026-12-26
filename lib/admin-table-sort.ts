export type TableSortDirection = "asc" | "desc";

export type TableSort<Key extends string> = {
  key: Key;
  direction: TableSortDirection;
} | null;

export type TableSortValue = string | number | boolean | null | undefined;

/** What one press of a heading's sort button does: a new column starts ascending, the same column flips. */
export function nextTableSort<Key extends string>(current: TableSort<Key>, key: Key): TableSort<Key> {
  if (current && current.key === key) {
    return { key, direction: current.direction === "asc" ? "desc" : "asc" };
  }

  return { key, direction: "asc" };
}

function compareValues(left: TableSortValue, right: TableSortValue): number {
  if (typeof left === "number" && typeof right === "number") {
    return left - right;
  }

  if (typeof left === "boolean" && typeof right === "boolean") {
    return Number(left) - Number(right);
  }

  return String(left ?? "").localeCompare(String(right ?? ""), undefined, { numeric: true, sensitivity: "base" });
}

/**
 * Returns the rows in the chosen order, never touching the list it was given.
 * With no sort chosen the rows come back in the order they were read in. Empty
 * values always sink to the end, whichever way the column runs.
 */
export function sortTableRows<Row, Key extends string>(
  rows: readonly Row[],
  sort: TableSort<Key>,
  getValue: (row: Row, key: Key) => TableSortValue
): Row[] {
  if (!sort) {
    return [...rows];
  }

  const sign = sort.direction === "asc" ? 1 : -1;
  const isEmpty = (value: TableSortValue) => value === null || value === undefined || value === "";

  return rows
    .map((row, index) => ({ row, index, value: getValue(row, sort.key) }))
    .sort((left, right) => {
      const leftEmpty = isEmpty(left.value);
      const rightEmpty = isEmpty(right.value);

      if (leftEmpty || rightEmpty) {
        return leftEmpty === rightEmpty ? left.index - right.index : leftEmpty ? 1 : -1;
      }

      return sign * compareValues(left.value, right.value) || left.index - right.index;
    })
    .map((entry) => entry.row);
}

/** The dash a table shows for a blank cell is not a value: a sort must see it as empty. */
export function sortableText(shown: string): string | null {
  const trimmed = shown.trim();
  return trimmed === "" || trimmed === "—" ? null : trimmed;
}
