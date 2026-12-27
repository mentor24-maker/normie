"use client";

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useReducer, useState } from "react";
import {
  classifySuccess,
  closeDelayMs,
  displacedFor,
  initialStripState,
  orphanedErrors,
  resultKey,
  stripReducer,
  visibleStripMessage,
  type DisplacedError,
  type StripAction,
  type StripState
} from "@/lib/admin-messages";

/** The strip's state. Only the strip and the forms drawing a displaced error read it. */
const StripStateContext = createContext<StripState | null>(null);
/** The way to report. It never changes, so a form that only reports is not redrawn by other forms' results. */
const StripDispatchContext = createContext<((action: StripAction) => void) | null>(null);

/**
 * Holds the one strip every protected admin screen shares (Alphire UX 7.1) and
 * draws it, in normal flow just under the header, sticking while the page
 * scrolls so a result can be seen from anywhere on a long page.
 */
export function AdminMessageProvider({ children }: Readonly<{ children: React.ReactNode }>): React.JSX.Element {
  const [state, dispatch] = useReducer(stripReducer, initialStripState);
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
    <StripDispatchContext.Provider value={dispatch}>
      <StripStateContext.Provider value={state}>
        <AdminMessageStrip state={state} dispatch={dispatch} />
        {children}
      </StripStateContext.Provider>
    </StripDispatchContext.Provider>
  );
}

function DisplacedErrors({ errors, dispatch }: Readonly<{ errors: DisplacedError[]; dispatch: (action: StripAction) => void }>): React.JSX.Element | null {
  if (errors.length === 0) {
    return null;
  }
  return (
    <>
      {errors.map((entry) => (
        <div key={entry.id} className="admin-result-displaced" role="alert">
          <span className="admin-result-displaced-text">{entry.text}</span>
          <button
            type="button"
            className="admin-message-strip-close"
            aria-label="Close message"
            onClick={() => dispatch({ type: "dismiss-displaced", id: entry.id })}
          >
            ×
          </button>
        </div>
      ))}
    </>
  );
}

function AdminMessageStrip({ state, dispatch }: Readonly<{ state: StripState; dispatch: (action: StripAction) => void }>): React.JSX.Element | null {
  const visible = visibleStripMessage(state);
  const orphans = orphanedErrors(state);
  if (!visible && orphans.length === 0) {
    return null;
  }
  return (
    <>
      {visible ? <StripLine kind={visible.kind} text={visible.text} id={visible.id} dispatch={dispatch} /> : null}
      {/* An error whose screen has gone is still read here, until its × or until that action is tried again. */}
      <DisplacedErrors errors={orphans} dispatch={dispatch} />
    </>
  );
}

function StripLine({ kind, text, id, dispatch }: Readonly<{ kind: string; text: string; id: number | null; dispatch: (action: StripAction) => void }>): React.JSX.Element {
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
          onClick={() => dispatch({ type: "dismiss", id })}
        >
          ×
        </button>
      ) : null}
    </div>
  );
}

/** What a screen reports a result of: the action, and which thing it was done to. */
export type AdminReporter = {
  readonly scope: string;
  /** An action is starting, or being tried again: what that same action on that same thing said before goes. */
  /** `family` also clears the errors of earlier tries of this form under another typed name, such as `topic:`. */
  begin: (action?: string | null, family?: string) => void;
  /** One result, reported once as its own event, carrying its own action name. */
  success: (action: string | null | undefined, text: string) => void;
  fail: (action: string | null | undefined, text: string) => void;
  /** Outside the admin frame there is no strip; the last words are kept here to be drawn in place. */
  readonly inPlace: { message: string; error: string };
};

/**
 * The way a screen reports. Every result is its own event with its own action
 * name, so two results arriving together cannot be filed under each other.
 * The reporter never changes between renders.
 */
export function useAdminReporter(scope: string): AdminReporter {
  const dispatch = useContext(StripDispatchContext);
  const [inPlace, setInPlace] = useState({ message: "", error: "" });

  const begin = useCallback(
    (action?: string | null, family?: string) => {
      if (dispatch) {
        dispatch({ type: "restart", key: resultKey(scope, action), family: family ? resultKey(scope, family) : undefined });
      } else {
        setInPlace({ message: "", error: "" });
      }
    },
    [dispatch, scope]
  );
  const success = useCallback(
    (action: string | null | undefined, text: string) => {
      if (dispatch) {
        dispatch({ type: "publish", scope, key: resultKey(scope, action), kind: classifySuccess(text), text });
      } else {
        setInPlace({ message: text, error: "" });
      }
    },
    [dispatch, scope]
  );
  const fail = useCallback(
    (action: string | null | undefined, text: string) => {
      if (dispatch) {
        dispatch({ type: "publish", scope, key: resultKey(scope, action), kind: "error", text });
      } else {
        setInPlace({ message: "", error: text });
      }
    },
    [dispatch, scope]
  );

  return useMemo(() => ({ scope, begin, success, fail, inPlace }), [scope, begin, success, fail, inPlace]);
}

type AdminResultProps = {
  reporter: AdminReporter;
  /** A step in progress ("Uploading…"). Empty or null once the step has ended, however it ended. */
  working?: string | null;
};

/**
 * Shows what a screen is working on, and writes again, in red beside its own
 * form, an error the strip had to give up for a newer message. That error
 * goes on its × or when the same action on the same thing is tried again.
 * The results themselves are reported with `useAdminReporter`.
 *
 * Outside the admin frame (no strip above it) the words are drawn in place.
 */
export function AdminResult({ reporter, working }: Readonly<AdminResultProps>): React.JSX.Element | null {
  const owner = useId();
  const state = useContext(StripStateContext);
  const dispatch = useContext(StripDispatchContext);
  const { scope } = reporter;
  const workingText = working ?? "";

  useEffect(() => {
    if (!dispatch) {
      return undefined;
    }
    dispatch({ type: "mount", scope });
    return () => dispatch({ type: "unmount", scope, owner });
  }, [dispatch, scope, owner]);

  useEffect(() => {
    dispatch?.({ type: "work", owner, text: workingText });
  }, [dispatch, owner, workingText]);

  if (!state || !dispatch) {
    return (
      <>
        {workingText ? <div className="notice admin-notice">{workingText}</div> : null}
        {reporter.inPlace.message ? <div className="notice success admin-notice">{reporter.inPlace.message}</div> : null}
        {reporter.inPlace.error ? <div className="notice error admin-notice">{reporter.inPlace.error}</div> : null}
      </>
    );
  }
  return <DisplacedErrors errors={displacedFor(state, scope)} dispatch={dispatch} />;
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
