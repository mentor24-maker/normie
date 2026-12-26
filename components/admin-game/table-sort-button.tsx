import { SortDirection } from "./helpers";

type SortButtonProps<Key extends string> = {
  label: string;
  sortKey: Key;
  activeSortKey: Key | null;
  sortDirection: SortDirection;
  onSort: (key: Key) => void;
};

export function AdminTableSortButton<Key extends string>({
  label,
  sortKey,
  activeSortKey,
  sortDirection,
  onSort
}: SortButtonProps<Key>) {
  const isActive = activeSortKey === sortKey;
  const indicator = isActive ? (sortDirection === "asc" ? "▲" : "▼") : "↕";

  return (
    <button
      className={`admin-table-sort-button${isActive ? " is-active" : ""}`}
      onClick={() => onSort(sortKey)}
      type="button"
    >
      <span>{label}</span>
      <span aria-hidden="true" className="admin-table-sort-indicator">
        {indicator}
      </span>
    </button>
  );
}

/** A table heading cell that sorts: the button inside it, `aria-sort` on the cell (Alphire UX 8.7). */
export function AdminSortableHeading<Key extends string>({
  className,
  ...buttonProps
}: SortButtonProps<Key> & { className?: string }) {
  const isActive = buttonProps.activeSortKey === buttonProps.sortKey;
  const ariaSort = isActive ? (buttonProps.sortDirection === "asc" ? "ascending" : "descending") : "none";

  return (
    <th aria-sort={ariaSort} className={className} scope="col">
      <AdminTableSortButton {...buttonProps} />
    </th>
  );
}
