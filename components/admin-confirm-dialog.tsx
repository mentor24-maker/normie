"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { CloseIcon } from "@/components/admin-icons";

/**
 * The one question box for the admin screens (Alphire UX 9.1 to 9.3). It replaces the browser's own
 * confirm box: it names the thing, says what goes with it, closes with the corner × and Escape,
 * keeps the keyboard inside, and gives focus back to the button that opened it.
 */

export type AdminConfirmTone = "danger" | "save" | "choice";

export type AdminConfirmOptions = {
  /** The question, naming the thing: `Delete product "Mug"?` */
  title: string;
  /** What goes with it, and whether it can be undone. */
  message?: ReactNode;
  /** The go-ahead button's words, Title Case: `Delete Product`. */
  confirmLabel: string;
  /** Delete is red, Publish and Save green, any other choice blue (Alphire UX 3.9). */
  tone?: AdminConfirmTone;
};

const FOCUSABLE = "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";

/** Escape closes a window, Tab stays inside it, and focus goes back to what opened it. */
export function useDialogBehaviour(
  panelRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  initialFocus?: RefObject<HTMLElement | null>
): { onKeyDown: (event: KeyboardEvent<HTMLElement>) => void } {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const first = initialFocus?.current ?? panelRef.current?.querySelector<HTMLElement>(FOCUSABLE) ?? panelRef.current;
    first?.focus();

    function onDocumentKeyDown(event: globalThis.KeyboardEvent): void {
      if (event.key === "Escape") {
        event.stopPropagation();
        onCloseRef.current();
      }
    }

    document.addEventListener("keydown", onDocumentKeyDown);
    return () => {
      document.removeEventListener("keydown", onDocumentKeyDown);
      if (opener?.isConnected) {
        opener.focus();
      }
    };
  }, [initialFocus, panelRef]);

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== "Tab" || !panelRef.current) {
        return;
      }

      const items = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (items.length === 0) {
        event.preventDefault();
        return;
      }

      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && (active === first || !panelRef.current.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !panelRef.current.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    },
    [panelRef]
  );

  return { onKeyDown };
}

type AdminConfirmDialogProps = AdminConfirmOptions & {
  onAnswer: (confirmed: boolean) => void;
};

export function AdminConfirmDialog({
  title,
  message,
  confirmLabel,
  tone = "danger",
  onAnswer
}: AdminConfirmDialogProps): React.JSX.Element {
  const titleId = useId();
  const messageId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const cancel = useCallback(() => onAnswer(false), [onAnswer]);
  const { onKeyDown } = useDialogBehaviour(panelRef, cancel, cancelRef);

  return (
    <div className="admin-dialog-overlay" onMouseDown={(event) => {
      if (event.target === event.currentTarget) {
        cancel();
      }
    }} role="presentation">
      <div
        aria-describedby={message ? messageId : undefined}
        aria-labelledby={titleId}
        aria-modal="true"
        className="admin-dialog admin-confirm-dialog"
        onKeyDown={onKeyDown}
        ref={panelRef}
        role="alertdialog"
      >
        <button aria-label="Close" className="btn btn-sm admin-dialog-close" onClick={cancel} type="button">
          <CloseIcon />
        </button>
        <h2 className="admin-dialog-title" id={titleId}>{title}</h2>
        {message ? <p className="admin-dialog-text" id={messageId}>{message}</p> : null}
        <div className="admin-dialog-actions">
          <button className="btn" onClick={cancel} ref={cancelRef} type="button">Cancel</button>
          {tone === "danger" ? (
            <button className="btn btn-danger" onClick={() => onAnswer(true)} type="button">{confirmLabel}</button>
          ) : tone === "save" ? (
            <button className="btn btn-save" onClick={() => onAnswer(true)} type="button">{confirmLabel}</button>
          ) : (
            <button className="btn btn-primary" onClick={() => onAnswer(true)} type="button">{confirmLabel}</button>
          )}
        </div>
      </div>
    </div>
  );
}

type PendingQuestion = AdminConfirmOptions & { resolve: (confirmed: boolean) => void };

/**
 * `const { confirm, dialog } = useAdminConfirm();` then `if (!(await confirm({...}))) return;`
 * and draw `{dialog}` once in the screen. Only one question is open at a time; a second one
 * while another is open is answered "no".
 */
export function useAdminConfirm(): {
  confirm: (options: AdminConfirmOptions) => Promise<boolean>;
  dialog: ReactNode;
} {
  const [pending, setPending] = useState<PendingQuestion | null>(null);
  const resolveRef = useRef<((confirmed: boolean) => void) | null>(null);

  const confirm = useCallback((options: AdminConfirmOptions): Promise<boolean> => {
    if (resolveRef.current) {
      return Promise.resolve(false);
    }

    return new Promise<boolean>((resolve) => {
      resolveRef.current = resolve;
      setPending({ ...options, resolve });
    });
  }, []);

  const answer = useCallback((confirmed: boolean) => {
    const resolve = resolveRef.current;
    resolveRef.current = null;
    setPending(null);
    resolve?.(confirmed);
  }, []);

  const dialog = pending ? (
    <AdminConfirmDialog
      confirmLabel={pending.confirmLabel}
      message={pending.message}
      onAnswer={answer}
      title={pending.title}
      tone={pending.tone}
    />
  ) : null;

  return { confirm, dialog };
}
