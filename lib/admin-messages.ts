/**
 * The one rule for showing and clearing what just happened on an admin screen
 * (Alphire UX 7.1 to 7.3). The strip component and its tests share it.
 *
 * A screen never leaves its words lying around for the strip to guess from.
 * When something happens it reports it once, as its own event, carrying the
 * action and thing it was about, its kind and its words.
 *
 * - One message at a time sits in the strip.
 * - Every message belongs to an action on a thing (its `key`, such as
 *   "polls:quality:<poll id>"), so a screen's other buttons never touch it.
 * - An error stays until its × is pressed, or until the same action on the
 *   same thing is tried again. Nothing else removes it: not another action's
 *   result, not the screen starting a different action, not leaving the screen.
 * - An error another message pushes out is not lost: it is "displaced", and
 *   written again in red beside its own screen. When that screen is not on the
 *   page, it is written again just under the strip instead.
 * - A working line ("Uploading…") belongs to the form that started it and
 *   stays until that step ends, however it ends. No result removes it.
 */

export type StripKind = "success" | "saved" | "error" | "info";

export type StripMessage = {
  id: number;
  /** The screen that reported it, such as "polls" or "gallery". */
  scope: string;
  /** The action and thing it is about; the same action tried again replaces it. */
  key: string;
  kind: StripKind;
  text: string;
};

export type DisplacedError = {
  id: number;
  scope: string;
  key: string;
  text: string;
};

export type StripState = {
  current: StripMessage | null;
  /** Working lines by the form that started them; shown whenever nothing else holds the strip. */
  working: Record<string, string>;
  /** Errors pushed out of the strip, still to be read. */
  displaced: DisplacedError[];
  /** How many forms of each scope are on the page now. */
  mounted: Record<string, number>;
  nextId: number;
};

export type StripAction =
  | { type: "publish"; scope: string; key: string; kind: StripKind; text: string }
  | { type: "work"; owner: string; text: string }
  /** An action was started (or tried again): drop what that same action and thing said before. */
  | { type: "restart"; key: string }
  | { type: "mount"; scope: string }
  /** A form went away: its working line ends; what it already said stays. */
  | { type: "unmount"; scope: string; owner: string }
  | { type: "dismiss"; id: number }
  | { type: "dismiss-displaced"; id: number };

/** Success closes after four seconds; the small card after a Save, after three. */
export const SUCCESS_CLOSE_MS = 4000;
export const SAVED_CLOSE_MS = 3000;

export const initialStripState: StripState = { current: null, working: {}, displaced: [], mounted: {}, nextId: 1 };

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

/** The key an action on a thing is filed under. A screen with one action files it under its scope. */
/**
 * The name a save of a not-yet-saved draft is filed under. Each different
 * draft gets its own, so one refused draft is never wiped by the next; the
 * same draft tried again gets the same name, so its old error goes.
 */
export function newDraftId(draft: unknown): string {
  const text = typeof draft === "string" ? draft : JSON.stringify(draft) ?? "";
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash * 33) ^ text.charCodeAt(index)) >>> 0;
  }
  return `new-${hash.toString(36)}`;
}

export function resultKey(scope: string, action?: string | null): string {
  return action ? `${scope}:${action}` : scope;
}

export function stripReducer(state: StripState, action: StripAction): StripState {
  switch (action.type) {
    case "publish": {
      const text = action.text.trim();
      if (!text) {
        return state;
      }
      // The same action on the same thing saying something new replaces what it said before.
      let displaced = state.displaced.filter((entry) => entry.key !== action.key);
      let held = state.current;
      if (held && held.key === action.key) {
        held = null;
      }
      // A different action's error is pushed out, not lost.
      if (held && held.kind === "error") {
        displaced = [...displaced, { id: held.id, scope: held.scope, key: held.key, text: held.text }];
      }
      return {
        ...state,
        displaced,
        current: { id: state.nextId, scope: action.scope, key: action.key, kind: action.kind, text },
        nextId: state.nextId + 1
      };
    }
    case "work": {
      const text = action.text.trim();
      if (!text) {
        return { ...state, working: without(state.working, action.owner) };
      }
      if (state.working[action.owner] === text) {
        return state;
      }
      return { ...state, working: { ...state.working, [action.owner]: text } };
    }
    case "restart": {
      const dropCurrent = Boolean(state.current && state.current.key === action.key);
      const displaced = state.displaced.filter((entry) => entry.key !== action.key);
      if (!dropCurrent && displaced.length === state.displaced.length) {
        return state;
      }
      return { ...state, current: dropCurrent ? null : state.current, displaced };
    }
    case "mount":
      return { ...state, mounted: { ...state.mounted, [action.scope]: (state.mounted[action.scope] ?? 0) + 1 } };
    case "unmount": {
      const count = (state.mounted[action.scope] ?? 0) - 1;
      return {
        ...state,
        working: without(state.working, action.owner),
        mounted: count > 0 ? { ...state.mounted, [action.scope]: count } : without(state.mounted, action.scope)
      };
    }
    case "dismiss": {
      if (!state.current || state.current.id !== action.id) {
        return state;
      }
      return { ...state, current: null };
    }
    case "dismiss-displaced":
      return { ...state, displaced: state.displaced.filter((entry) => entry.id !== action.id) };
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

/** Errors still to be read beside their own screen (that screen is on the page). */
export function displacedFor(state: StripState, scope: string): DisplacedError[] {
  return state.displaced.filter((entry) => entry.scope === scope);
}

/** Errors still to be read whose screen is not on the page, so nothing else would draw them. */
export function orphanedErrors(state: StripState): DisplacedError[] {
  return state.displaced.filter((entry) => !state.mounted[entry.scope]);
}
