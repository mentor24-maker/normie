"use client";

import { useId, useState, type ReactNode } from "react";

type AdminFilterBarProps = {
  /** How many filters are in use; shown on the Filters button as "Filters (2)". */
  activeCount: number;
  /** Search stays in view at every width. */
  search?: ReactNode;
  /** A control that always leads the row, such as a select-all checkbox. */
  lead?: ReactNode;
  /** The other filters: inline when the row has room, in the Filters panel when it does not. */
  children: ReactNode;
  onClear: () => void;
  /** Bulk actions stay at the right-hand end of the row. */
  trailing?: ReactNode;
  /** The bar holds many controls, so it moves to the panel sooner. */
  many?: boolean;
  /** The bar holds the most controls (the Gallery): it moves to the panel at a still wider row. */
  most?: boolean;
  className?: string;
};

export function AdminFilterBar({
  activeCount,
  search,
  lead,
  children,
  onClear,
  trailing,
  many = false,
  most = false,
  className = ""
}: AdminFilterBarProps): React.JSX.Element {
  const panelId = useId();
  const [open, setOpen] = useState(false);

  return (
    <div className={`alphire-filter-frame${many ? " is-many" : ""}${most ? " is-most" : ""}`}>
      <div className={`alphire-filter-bar ${className}`.trim()}>
        {lead}
        {search}
        <div className="alphire-filter-fields" data-open={open ? "true" : "false"} id={panelId}>
          {children}
        </div>
        <button
          aria-controls={panelId}
          aria-expanded={open}
          className="btn alphire-filter-toggle"
          onClick={() => setOpen((current) => !current)}
          type="button"
        >
          {activeCount > 0 ? `Filters (${activeCount})` : "Filters"}
        </button>
        <button className="btn alphire-filter-clear" disabled={activeCount === 0} onClick={onClear} type="button">
          Clear
        </button>
        {trailing}
      </div>
    </div>
  );
}
