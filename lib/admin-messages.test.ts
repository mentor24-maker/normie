import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  classifySuccess,
  closeDelayMs,
  initialStripState,
  stripReducer,
  visibleStripMessage,
  type StripAction,
  type StripState
} from "@/lib/admin-messages";

function run(actions: StripAction[], from: StripState = initialStripState): StripState {
  return actions.reduce(stripReducer, from);
}

describe("the admin message strip: showing and clearing", () => {
  it("shows one message at a time, the newest", () => {
    const state = run([
      { type: "publish", owner: "polls", kind: "success", text: 'Poll "A" saved.' },
      { type: "publish", owner: "polls", kind: "success", text: 'Poll "B" saved.' }
    ]);
    expect(visibleStripMessage(state)?.text).toBe('Poll "B" saved.');
  });

  it("keeps an error until it is closed, and writes it again beside its own form when another message takes its place", () => {
    const state = run([
      { type: "publish", owner: "shop", kind: "error", text: "Failed to save product." },
      { type: "publish", owner: "blog", kind: "success", text: 'Post "Hello" saved.' }
    ]);
    expect(visibleStripMessage(state)?.text).toBe('Post "Hello" saved.');
    expect(state.displaced.shop).toBe("Failed to save product.");

    const closed = run([{ type: "dismiss-displaced", owner: "shop" }], state);
    expect(closed.displaced.shop).toBeUndefined();
  });

  it("does not displace an error when the same form moves on", () => {
    const state = run([
      { type: "publish", owner: "shop", kind: "error", text: "Failed to save product." },
      { type: "clear", owner: "shop", what: "error" },
      { type: "publish", owner: "shop", kind: "success", text: 'Saved product "Mug".' }
    ]);
    expect(state.displaced).toEqual({});
    expect(visibleStripMessage(state)?.text).toBe('Saved product "Mug".');
  });

  it("clears a displaced error when the same action is tried again", () => {
    const state = run([
      { type: "publish", owner: "shop", kind: "error", text: "Failed to save product." },
      { type: "publish", owner: "blog", kind: "success", text: "Tag saved." },
      { type: "clear", owner: "shop", what: "error" }
    ]);
    expect(state.displaced.shop).toBeUndefined();
  });

  it("only closes the message it was asked to close", () => {
    const state = run([
      { type: "publish", owner: "a", kind: "error", text: "Boom." },
      { type: "dismiss", id: 999 }
    ]);
    expect(visibleStripMessage(state)?.text).toBe("Boom.");
    const closed = run([{ type: "dismiss", id: state.current!.id }], state);
    expect(visibleStripMessage(closed)).toBeNull();
  });

  it("closes success after four seconds, a save card after three, and an error never", () => {
    expect(closeDelayMs("success")).toBe(4000);
    expect(closeDelayMs("saved")).toBe(3000);
    expect(closeDelayMs("error")).toBeNull();
    expect(classifySuccess('Post "Hello" saved.')).toBe("saved");
    expect(classifySuccess("Hidden 3 polls.")).toBe("success");
  });

  it("a failure followed by a success elsewhere is still readable", () => {
    const state = run([
      { type: "publish", owner: "row-7", kind: "error", text: 'Could not save product "Mug".' },
      { type: "publish", owner: "settings", kind: "success", text: "Poll settings saved." }
    ]);
    expect(Object.values(state.displaced)).toContain('Could not save product "Mug".');
  });

  it("a slow step keeps its working line until it ends, however it ends", () => {
    let state = run([{ type: "work", owner: "upload", text: "Uploading to the gallery…" }]);
    expect(visibleStripMessage(state)).toMatchObject({ kind: "working", text: "Uploading to the gallery…" });

    // Another form reports while the upload runs; its message closes by itself.
    state = run([{ type: "publish", owner: "shop", kind: "success", text: "Saved product." }], state);
    expect(visibleStripMessage(state)?.text).toBe("Saved product.");
    state = run([{ type: "dismiss", id: state.current!.id }], state);
    expect(visibleStripMessage(state)).toMatchObject({ kind: "working", text: "Uploading to the gallery…" });

    // It ends in failure: the error takes the strip and the working line is gone.
    state = run(
      [
        { type: "work", owner: "upload", text: "" },
        { type: "publish", owner: "upload", kind: "error", text: "Failed to upload media." }
      ],
      state
    );
    expect(visibleStripMessage(state)).toMatchObject({ kind: "error", text: "Failed to upload media." });
    expect(state.working).toEqual({});
  });

  it("a deleted row still leaves its result", () => {
    const state = run([
      { type: "publish", owner: "shop", kind: "success", text: 'Deleted product "Mug".' },
      { type: "clear", owner: "shop", what: "unmount" }
    ]);
    expect(visibleStripMessage(state)?.text).toBe('Deleted product "Mug".');
  });

  it("drops a form's working line and displaced error when it goes away", () => {
    const state = run([
      { type: "publish", owner: "a", kind: "error", text: "Boom." },
      { type: "publish", owner: "b", kind: "success", text: "Fine." },
      { type: "work", owner: "a", text: "Working…" },
      { type: "clear", owner: "a", what: "unmount" }
    ]);
    expect(state.displaced).toEqual({});
    expect(state.working).toEqual({});
  });

  it("ignores an empty message", () => {
    expect(run([{ type: "publish", owner: "a", kind: "success", text: "   " }])).toBe(initialStripState);
  });
});

/** The admin screens that draw their results through the strip. */
function adminScreenFiles(): string[] {
  const root = path.resolve(__dirname, "..");
  const components = path.join(root, "components");
  const top = readdirSync(components)
    .filter((name) => /^admin-.*\.tsx$/.test(name) || /^(personality-)?csv-import-form\.tsx$/.test(name))
    .map((name) => path.join(components, name));
  const game = readdirSync(path.join(components, "admin-game"))
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => path.join(components, "admin-game", name));
  return [...top, ...game];
}

// The strip itself draws the words when no strip is above it. The page builder
// and the sign-in screen are not under the admin frame's strip.
const OWN_RESULT_ALLOWED = new Set(["admin-message-strip.tsx", "admin-builder-editor.tsx", "admin-login-screen.tsx"]);

describe("every admin screen reports through the one strip", () => {
  it("no admin screen draws its own success or error notice", () => {
    const offenders = adminScreenFiles()
      .filter((file) => !OWN_RESULT_ALLOWED.has(path.basename(file)))
      .filter((file) => /className="notice\s+(success|error)/.test(readFileSync(file, "utf8")))
      .map((file) => path.relative(path.resolve(__dirname, ".."), file));
    expect(offenders).toEqual([]);
  });

  it("the admin frame holds the strip above every protected screen", () => {
    const layout = readFileSync(path.resolve(__dirname, "../app/admin/(protected)/layout.tsx"), "utf8");
    expect(layout).toContain("AdminMessageProvider");
  });

  it("the strip sits just under the header and sticks while the page scrolls", () => {
    const css = readFileSync(path.resolve(__dirname, "../app/styles/14-alphire-admin.css"), "utf8");
    expect(css).toMatch(/\.alphire-admin \.admin-message-strip \{[^}]*position: sticky;[^}]*top: 0;/);
  });
});
