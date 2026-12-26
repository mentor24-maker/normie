import { useEffect, useRef } from "react";

const ROW_ATTRIBUTE = "data-editor-row-id";

/**
 * While an editor row is open the table's box stops limiting its height, which resets the box's own scroll
 * position. This brings the edited row (and the top of its editor below it) back on screen when the editor
 * opens, and the same row back on screen when it closes.
 */
export interface RowScrollPlan {
  rowId: string;
  block: "start" | "nearest";
  nextPreviousId: string;
}

/** Which row to bring on screen when the open editor changes: the opened row, or the one just closed. */
export function planRowScroll(previousId: string, editingId: string): RowScrollPlan | null {
  if (editingId === "new") {
    return null;
  }
  const opened = editingId !== "";
  const rowId = opened ? editingId : previousId;
  const nextPreviousId = opened ? editingId : "";
  if (rowId === "") {
    return null;
  }
  return { rowId, block: opened ? "start" : "nearest", nextPreviousId };
}

export function useKeepEditedRowInView(editingId: string): void {
  const previousId = useRef("");

  useEffect(() => {
    const plan = planRowScroll(previousId.current, editingId);
    previousId.current = editingId !== "" && editingId !== "new" ? editingId : "";
    if (!plan) {
      return;
    }
    const row = document.querySelector<HTMLElement>(`[${ROW_ATTRIBUTE}="${CSS.escape(plan.rowId)}"]`);
    row?.scrollIntoView({ block: plan.block });
  }, [editingId]);
}

export function editorRowAttributes(rowId: string): { [ROW_ATTRIBUTE]: string } {
  return { [ROW_ATTRIBUTE]: rowId };
}
