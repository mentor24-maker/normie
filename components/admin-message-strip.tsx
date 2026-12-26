"use client";

import { createContext, useContext, useEffect, useId, useMemo, useReducer } from "react";
import {
  classifySuccess,
  closeDelayMs,
  initialStripState,
  stripReducer,
  visibleStripMessage,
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
  /** What the last action said went well. Empty or null when nothing is showing. */
  message?: string | null;
  /** What the last action said went wrong. Empty or null when nothing is showing. */
  error?: string | null;
  /** A step in progress ("Uploading…"). Empty or null once the step has ended. */
  working?: string | null;
};

/**
 * The one way an admin screen reports a result. It hands the words to the
 * shared strip and draws nothing itself, except an error the strip had to give
 * up for a newer message: that is written again, in red, beside its own form,
 * and goes on its × or when the same action is tried again.
 *
 * Outside the admin frame (no strip above it) the words are drawn in place.
 */
export function AdminResult({ message, error, working }: Readonly<AdminResultProps>): React.JSX.Element | null {
  const owner = useId();
  const context = useContext(StripContext);
  const dispatch = context?.dispatch;
  const errorText = error ?? "";
  const messageText = message ?? "";
  const workingText = working ?? "";

  useEffect(() => {
    if (!dispatch) {
      return;
    }
    if (messageText) {
      dispatch({ type: "publish", owner, kind: classifySuccess(messageText), text: messageText });
    } else {
      dispatch({ type: "clear", owner, what: "result" });
    }
  }, [dispatch, owner, messageText]);

  useEffect(() => {
    if (!dispatch) {
      return;
    }
    if (errorText) {
      dispatch({ type: "publish", owner, kind: "error", text: errorText });
    } else {
      dispatch({ type: "clear", owner, what: "error" });
    }
  }, [dispatch, owner, errorText]);

  useEffect(() => {
    if (!dispatch) {
      return undefined;
    }
    dispatch({ type: "work", owner, text: workingText });
    return () => dispatch({ type: "work", owner, text: "" });
  }, [dispatch, owner, workingText]);

  useEffect(() => {
    if (!dispatch) {
      return undefined;
    }
    return () => dispatch({ type: "clear", owner, what: "unmount" });
  }, [dispatch, owner]);

  if (!context) {
    return (
      <>
        {workingText ? <div className="notice admin-notice">{workingText}</div> : null}
        {messageText ? <div className="notice success admin-notice">{messageText}</div> : null}
        {errorText ? <div className="notice error admin-notice">{errorText}</div> : null}
      </>
    );
  }

  const displacedText = context.state.displaced[owner];
  if (!displacedText || displacedText !== errorText) {
    return null;
  }
  return (
    <div className="admin-result-displaced" role="alert">
      <span className="admin-result-displaced-text">{displacedText}</span>
      <button
        type="button"
        className="admin-message-strip-close"
        aria-label="Close message"
        onClick={() => context.dispatch({ type: "dismiss-displaced", owner })}
      >
        ×
      </button>
    </div>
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
