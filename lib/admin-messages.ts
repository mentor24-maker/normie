/**
 * The one rule for showing and clearing what just happened on an admin screen
 * (Alphire UX 7.1 to 7.3). The strip component and its tests share it.
 *
 * - One message at a time sits in the strip.
 * - An error stays until its × is pressed, or until the same action is tried
 *   again (its owner clears it).
 * - An error another message pushes out is not lost: it is remembered as
 *   "displaced" so its own form can write it again in red beside itself.
 * - A working line ("Uploading…") stays until its step ends, however it ends.
 */

export type StripKind = "success" | "saved" | "error" | "info";

export type StripMessage = {
  id: number;
  owner: string;
  kind: StripKind;
  text: string;
};

export type StripState = {
  current: StripMessage | null;
  /** Working lines by owner; shown whenever nothing else holds the strip. */
  working: Record<string, string>;
  /** Errors pushed out of the strip, by owner, still to be read beside their form. */
  displaced: Record<string, string>;
  nextId: number;
};

export type StripAction =
  | { type: "publish"; owner: string; kind: StripKind; text: string }
  | { type: "work"; owner: string; text: string }
  | { type: "clear"; owner: string; what: "error" | "result" | "working" | "unmount" }
  | { type: "dismiss"; id: number }
  | { type: "dismiss-displaced"; owner: string };

/** Success closes after four seconds; the small card after a Save, after three. */
export const SUCCESS_CLOSE_MS = 4000;
export const SAVED_CLOSE_MS = 3000;

export const initialStripState: StripState = { current: null, working: {}, displaced: {}, nextId: 1 };

function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  if (!(key in record)) {
    return record;
  }
  const { [key]: _removed, ...rest } = record;
  void _removed;
  return rest;
}

/** A success that says a save happened is drawn as the small card (7.2). */
export function classifySuccess(text: string): "saved" | "success" {
  return /\b(saved|created|updated|published)\b/i.test(text) ? "saved" : "success";
}

export function closeDelayMs(kind: StripKind): number | null {
  if (kind === "error") {
    return null;
  }
  return kind === "saved" ? SAVED_CLOSE_MS : SUCCESS_CLOSE_MS;
}

export function stripReducer(state: StripState, action: StripAction): StripState {
  switch (action.type) {
    case "publish": {
      const text = action.text.trim();
      if (!text) {
        return state;
      }
      let displaced = without(state.displaced, action.owner);
      const previous = state.current;
      if (previous && previous.kind === "error" && previous.owner !== action.owner) {
        displaced = { ...displaced, [previous.owner]: previous.text };
      }
      return {
        ...state,
        displaced,
        working: without(state.working, action.owner),
        current: { id: state.nextId, owner: action.owner, kind: action.kind, text },
        nextId: state.nextId + 1
      };
    }
    case "work": {
      const text = action.text.trim();
      if (!text) {
        return { ...state, working: without(state.working, action.owner) };
      }
      return { ...state, working: { ...state.working, [action.owner]: text } };
    }
    case "clear": {
      const held = state.current;
      const holds = (kinds: StripKind[]): boolean => Boolean(held && held.owner === action.owner && kinds.includes(held.kind));
      // A form that goes away (its row was deleted, its tab closed) leaves the
      // message it already sent; only its working line and displaced error end.
      const dropCurrent =
        action.what === "error" ? holds(["error"]) : action.what === "result" ? holds(["success", "saved", "info"]) : false;
      return {
        ...state,
        current: dropCurrent ? null : state.current,
        working: action.what === "working" || action.what === "unmount" ? without(state.working, action.owner) : state.working,
        displaced: action.what === "error" || action.what === "unmount" ? without(state.displaced, action.owner) : state.displaced
      };
    }
    case "dismiss": {
      if (!state.current || state.current.id !== action.id) {
        return state;
      }
      return { ...state, current: null };
    }
    case "dismiss-displaced":
      return { ...state, displaced: without(state.displaced, action.owner) };
    default:
      return state;
  }
}

/** What the strip draws now: the held message, else the first working line. */
export function visibleStripMessage(state: StripState): { kind: StripKind | "working"; text: string; id: number | null } | null {
  if (state.current) {
    return { kind: state.current.kind, text: state.current.text, id: state.current.id };
  }
  const [firstOwner] = Object.keys(state.working);
  if (firstOwner) {
    return { kind: "working", text: state.working[firstOwner], id: null };
  }
  return null;
}
