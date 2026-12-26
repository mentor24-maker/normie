/**
 * The one rule for showing and clearing what just happened on an admin screen
 * (Alphire UX 7.1 to 7.3). The strip component and its tests share it.
 *
 * - One message at a time sits in the strip.
 * - Every message belongs to an action on a thing (its `key`, such as
 *   "polls:quality:<poll id>"), so a screen's other buttons never touch it.
 * - An error stays until its × is pressed, or until the same action is tried
 *   again. Nothing else removes it: not another action's result, not the
 *   screen starting a different action.
 * - An error another message pushes out is not lost: it is remembered as
 *   "displaced" so its own form can write it again in red beside itself.
 * - A working line ("Uploading…") stays until its step ends, however it ends.
 */

export type StripKind = "success" | "saved" | "error" | "info";

export type StripMessage = {
  id: number;
  /** The form on screen that reported it (where a displaced error is written again). */
  owner: string;
  /** The action and thing it is about; the same action tried again replaces it. */
  key: string;
  kind: StripKind;
  text: string;
};

export type DisplacedError = {
  id: number;
  owner: string;
  key: string;
  text: string;
};

export type StripState = {
  current: StripMessage | null;
  /** Working lines by owner; shown whenever nothing else holds the strip. */
  working: Record<string, string>;
  /** Errors pushed out of the strip, still to be read beside their own form. */
  displaced: DisplacedError[];
  /** The last message closed (by ×, or by itself), so its form can forget it. */
  closed: { count: number; owner: string; kind: StripKind } | null;
  nextId: number;
};

export type StripAction =
  | { type: "publish"; owner: string; key: string; kind: StripKind; text: string }
  | { type: "work"; owner: string; text: string }
  /** An action began (or its form cleared its words): drop what that same action said before. */
  | { type: "restart"; owner: string; key: string }
  /** A form went away: its working line and displaced errors end; what it already said stays. */
  | { type: "unmount"; owner: string }
  | { type: "dismiss"; id: number }
  | { type: "dismiss-displaced"; id: number };

/** Success closes after four seconds; the small card after a Save, after three. */
export const SUCCESS_CLOSE_MS = 4000;
export const SAVED_CLOSE_MS = 3000;

export const initialStripState: StripState = { current: null, working: {}, displaced: [], closed: null, nextId: 1 };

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
      // The same action saying something new replaces what it said before.
      let displaced = state.displaced.filter((entry) => entry.key !== action.key);
      let held = state.current;
      if (held && held.key === action.key) {
        held = null;
      }
      // A different action's error is pushed out, not lost.
      if (held && held.kind === "error") {
        displaced = [...displaced, { id: held.id, owner: held.owner, key: held.key, text: held.text }];
      }
      return {
        ...state,
        displaced,
        working: without(state.working, action.owner),
        current: { id: state.nextId, owner: action.owner, key: action.key, kind: action.kind, text },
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
    case "restart": {
      const held = state.current;
      const dropCurrent = Boolean(held && held.key === action.key);
      const displaced = state.displaced.filter((entry) => entry.key !== action.key);
      if (!dropCurrent && displaced.length === state.displaced.length) {
        return state;
      }
      return { ...state, current: dropCurrent ? null : state.current, displaced };
    }
    case "unmount": {
      const displaced = state.displaced.filter((entry) => entry.owner !== action.owner);
      return {
        ...state,
        working: without(state.working, action.owner),
        displaced: displaced.length === state.displaced.length ? state.displaced : displaced
      };
    }
    case "dismiss": {
      if (!state.current || state.current.id !== action.id) {
        return state;
      }
      const { owner, kind } = state.current;
      return { ...state, current: null, closed: { count: (state.closed?.count ?? 0) + 1, owner, kind } };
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

/** What a form is saying right now, and which action and thing it is about. */
export type ResultWords = { key: string; error: string; message: string; working: string };

/**
 * What the strip must be told when a form's words change from `previous` to
 * `next`. A form is only ever heard when something about its words changed;
 * the same words again are not a new event, which is why a screen forgets its
 * words when the strip closes them (see `closed` in the state).
 */
export function resultActionsFor(owner: string, previous: ResultWords | null, next: ResultWords): StripAction[] {
  const actions: StripAction[] = [];
  const changed = (pick: (words: ResultWords) => string): boolean =>
    previous === null || pick(previous) !== pick(next);

  if (previous && previous.key !== next.key) {
    // The form turned to another action or thing: that action is being tried (again), so its old words go.
    actions.push({ type: "restart", owner, key: next.key });
  }
  if (next.working && changed((words) => words.working)) {
    // A step started: this same action is being tried again.
    actions.push({ type: "restart", owner, key: next.key });
  }
  if (previous && (previous.error || previous.message) && !next.error && !next.message) {
    // The form emptied its words to begin an action: only that action's old words go.
    actions.push({ type: "restart", owner, key: next.key });
  }
  if (next.message && changed((words) => words.message)) {
    actions.push({ type: "publish", owner, key: next.key, kind: classifySuccess(next.message), text: next.message });
  }
  if (next.error && changed((words) => words.error)) {
    actions.push({ type: "publish", owner, key: next.key, kind: "error", text: next.error });
  }
  if (changed((words) => words.working) && (next.working || previous?.working)) {
    actions.push({ type: "work", owner, text: next.working });
  }
  return actions;
}
