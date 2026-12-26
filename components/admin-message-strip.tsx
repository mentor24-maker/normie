"use client";

import { createContext, useContext, useEffect, useId, useMemo, useReducer, useRef } from "react";
import {
  classifySuccess,
  closeDelayMs,
  initialStripState,
  resultActionsFor,
  stripReducer,
  visibleStripMessage,
  type ResultWords,
  type StripAction,
  type StripState
} from "@/lib/admin-messages";

type StripContextValue = {
  state: StripState;
  dispatch: (action: StripAction) => void;
};

const StripContext = createContext<StripContextValue | null>(null);

/**
 * Holds the one strip every protected admin screen shares (Alphire UX 7.1) and
 * draws it, in normal flow just under the header, sticking while the page
 * scrolls so a result can be seen from anywhere on a long page.
 */
export function AdminMessageProvider({ children }: Readonly<{ children: React.ReactNode }>): React.JSX.Element {
  const [state, dispatch] = useReducer(stripReducer, initialStripState);
  const value = useMemo(() => ({ state, dispatch }), [state]);
  const current = state.current;

  useEffect(() => {
    if (!current) {
      return undefined;
    }
    const delay = closeDelayMs(current.kind);
    if (delay === null) {
      return undefined;
    }
    const timer = window.setTimeout(() => dispatch({ type: "dismiss", id: current.id }), delay);
    return () => window.clearTimeout(timer);
  }, [current]);

  return (
    <StripContext.Provider value={value}>
      <AdminMessageStrip />
      {children}
    </StripContext.Provider>
  );
}

function AdminMessageStrip(): React.JSX.Element | null {
  const context = useContext(StripContext);
  if (!context) {
    return null;
  }
  const visible = visibleStripMessage(context.state);
  if (!visible) {
    return null;
  }
  const { kind, text, id } = visible;
  const isError = kind === "error";
  const classes = ["admin-message-strip", `admin-message-strip-${kind}`].join(" ");

  return (
    <div className={classes} role={isError ? "alert" : "status"} aria-live={isError ? "assertive" : "polite"}>
      <span className="admin-message-strip-text">{text}</span>
      {isError && id !== null ? (
        <button
          type="button"
          className="admin-message-strip-close"
          aria-label="Close message"
          onClick={() => context.dispatch({ type: "dismiss", id })}
        >
          ×
        </button>
      ) : null}
    </div>
  );
}

type AdminResultProps = {
  /** Which screen or form speaks, such as "polls" or "csv-import". Stays the same when the form is closed and opened again. */
  scope: string;
  /**
   * The action and thing the words are about, such as "quality:<poll id>".
   * Leave it out when the form only has one action. The same action tried
   * again replaces what it said before; no other action does.
   */
  action?: string | null;
  /** What the last action said went well. Empty or null when nothing is showing. */
  message?: string | null;
  /** What the last action said went wrong. Empty or null when nothing is showing. */
  error?: string | null;
  /** A step in progress ("Uploading…"). Empty or null once the step has ended. */
  working?: string | null;
  /** The message was closed (its ×, or by itself): forget it, so the same words can be said again. */
  onClose?: (kind: "message" | "error") => void;
};

/**
 * The one way an admin screen reports a result. It hands the words to the
 * shared strip and draws nothing itself, except an error the strip had to give
 * up for a newer message: that is written again, in red, beside its own form,
 * and goes on its × or when the same action is tried again.
 *
 * Outside the admin frame (no strip above it) the words are drawn in place.
 */
export function AdminResult({ scope, action, message, error, working, onClose }: Readonly<AdminResultProps>): React.JSX.Element | null {
  const owner = useId();
  const context = useContext(StripContext);
  const dispatch = context?.dispatch;
  const errorText = error ?? "";
  const messageText = message ?? "";
  const workingText = working ?? "";
  const key = action ? `${scope}:${action}` : scope;
  const onCloseRef = useRef(onClose);
  const closedCount = context?.state.closed?.count ?? 0;
  const handledClosed = useRef(closedCount);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const previousWords = useRef<ResultWords | null>(null);
  useEffect(() => {
    if (!dispatch) {
      return;
    }
    const next: ResultWords = { key, error: errorText, message: messageText, working: workingText };
    for (const stripAction of resultActionsFor(owner, previousWords.current, next)) {
      dispatch(stripAction);
    }
    previousWords.current = next;
  }, [dispatch, owner, key, errorText, messageText, workingText]);

  useEffect(() => {
    if (!dispatch) {
      return undefined;
    }
    return () => dispatch({ type: "unmount", owner });
  }, [dispatch, owner]);

  const closed = context?.state.closed ?? null;
  useEffect(() => {
    if (!closed || closed.count === handledClosed.current) {
      return;
    }
    handledClosed.current = closed.count;
    if (closed.owner === owner) {
      onCloseRef.current?.(closed.kind === "error" ? "error" : "message");
    }
  }, [closed, owner]);

  if (!context) {
    return (
      <>
        {workingText ? <div className="notice admin-notice">{workingText}</div> : null}
        {messageText ? <div className="notice success admin-notice">{messageText}</div> : null}
        {errorText ? <div className="notice error admin-notice">{errorText}</div> : null}
      </>
    );
  }

  const displaced = context.state.displaced.filter((entry) => entry.owner === owner);
  if (displaced.length === 0) {
    return null;
  }
  return (
    <>
      {displaced.map((entry) => (
        <div key={entry.id} className="admin-result-displaced" role="alert">
          <span className="admin-result-displaced-text">{entry.text}</span>
          <button
            type="button"
            className="admin-message-strip-close"
            aria-label="Close message"
            onClick={() => context.dispatch({ type: "dismiss-displaced", id: entry.id })}
          >
            ×
          </button>
        </div>
      ))}
    </>
  );
}

/**
 * Trouble a screen has to say beside itself, never in the strip: a list that
 * loads by itself and cannot, or a page that cannot be drawn at all
 * (Alphire UX 7.1).
 */
export function AdminInlineNote({ children }: Readonly<{ children: React.ReactNode }>): React.JSX.Element {
  return (
    <div className="admin-inline-note" role="alert">
      {children}
    </div>
  );
}
