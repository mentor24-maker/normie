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
  /** Clear is available when something can be cleared that the count does not show (a file selection, a NOT box). Defaults to "any filter in use". */
  canClear?: boolean;
  /** Bulk actions stay at the right-hand end of the row. */
  trailing?: ReactNode;
  /** The bar holds many controls, so it moves to the panel sooner. */
  many?: boolean;
  /** The bar holds the most controls (the Gallery): it moves to the panel at a still wider row. */
  most?: boolean;
  /** Lets a parent keep the Filters panel and another panel (the Gallery's Actions) from being open together. */
  panelOpen?: boolean;
  onPanelOpenChange?: (open: boolean) => void;
  className?: string;
};

export function AdminFilterBar({
  activeCount,
  search,
  lead,
  children,
  onClear,
  canClear,
  trailing,
  many = false,
  most = false,
  panelOpen,
  onPanelOpenChange,
  className = ""
}: AdminFilterBarProps): React.JSX.Element {
  const panelId = useId();
  const [ownOpen, setOwnOpen] = useState(false);
  const open = panelOpen ?? ownOpen;
  const setOpen = (next: boolean): void => {
    setOwnOpen(next);
    onPanelOpenChange?.(next);
  };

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
          onClick={() => setOpen(!open)}
          type="button"
        >
          {activeCount > 0 ? `Filters (${activeCount})` : "Filters"}
        </button>
        <button className="btn alphire-filter-clear" disabled={!(canClear ?? activeCount > 0)} onClick={onClear} type="button">
          Clear
        </button>
        {trailing}
      </div>
    </div>
  );
}
