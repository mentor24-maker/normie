import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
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

function run(actions: StripAction[], from: StripState = initialStripState): StripState {
  return actions.reduce(stripReducer, from);
}

const NONE = { error: "", message: "", working: "" };

/**
 * A form on screen, driven the way `AdminResult` drives the strip: the screen
 * sets its words and the strip is told of each change. Every screen starts an
 * action by emptying its error and message and naming the action.
 */
class Form {
  private words: ResultWords | null = null;
  private mounted = false;
  constructor(
    private readonly owner: string,
    private readonly strip: { state: StripState }
  ) {}

  mount(): this {
    this.mounted = true;
    return this;
  }

  say(key: string, words: Partial<typeof NONE>): this {
    const next: ResultWords = { key, ...NONE, ...words };
    this.strip.state = run(resultActionsFor(this.owner, this.words, next), this.strip.state);
    this.words = next;
    return this;
  }

  /** What the real component does when the strip closes this form's message. */
  forgetClosedWords(): this {
    const closed = this.strip.state.closed;
    if (closed && closed.owner === this.owner && this.words) {
      this.say(this.words.key, { working: this.words.working });
    }
    return this;
  }

  unmount(): void {
    if (this.mounted) {
      this.strip.state = run([{ type: "unmount", owner: this.owner }], this.strip.state);
      this.mounted = false;
    }
  }
}

function newStrip(): { state: StripState } {
  return { state: initialStripState };
}

function errorsStillToRead(state: StripState): string[] {
  const shown = state.current?.kind === "error" ? [state.current.text] : [];
  return [...shown, ...state.displaced.map((entry) => entry.text)];
}

describe("the admin message strip: showing and clearing", () => {
  it("shows one message at a time, the newest", () => {
    const state = run([
      { type: "publish", owner: "polls", key: "polls:a", kind: "success", text: 'Poll "A" saved.' },
      { type: "publish", owner: "polls", key: "polls:b", kind: "success", text: 'Poll "B" saved.' }
    ]);
    expect(visibleStripMessage(state)?.text).toBe('Poll "B" saved.');
  });

  it("closes success after four seconds, a save card after three, and an error never", () => {
    expect(closeDelayMs("success")).toBe(4000);
    expect(closeDelayMs("saved")).toBe(3000);
    expect(closeDelayMs("error")).toBeNull();
    expect(classifySuccess('Post "Hello" saved.')).toBe("saved");
    expect(classifySuccess("Hidden 3 polls.")).toBe("success");
  });

  it("only closes the message it was asked to close", () => {
    const state = run([{ type: "publish", owner: "a", key: "a", kind: "error", text: "Boom." }]);
    expect(visibleStripMessage(run([{ type: "dismiss", id: 999 }], state))?.text).toBe("Boom.");
    expect(visibleStripMessage(run([{ type: "dismiss", id: state.current!.id }], state))).toBeNull();
  });

  it("ignores an empty message", () => {
    expect(run([{ type: "publish", owner: "a", key: "a", kind: "success", text: "   " }])).toBe(initialStripState);
  });
});

describe("a screen with many rows, the way it really behaves", () => {
  it("a failed row save is still readable after another row is saved", () => {
    const strip = newStrip();
    const polls = new Form("polls-screen", strip).mount();

    // Poll 40's quality save fails.
    polls.say("polls:quality:40", {});
    polls.say("polls:quality:40", { error: 'Could not save quality for poll "Forty": Made-up failure.' });
    // The reader then saves poll 42: the screen empties its words, names the new action, then succeeds.
    polls.say("polls:quality:42", {});
    polls.say("polls:quality:42", { message: 'Saved quality "Good" for poll "Forty-two".' });

    expect(visibleStripMessage(strip.state)?.text).toBe('Saved quality "Good" for poll "Forty-two".');
    expect(errorsStillToRead(strip.state)).toEqual(['Could not save quality for poll "Forty": Made-up failure.']);
    // It is written again beside its own form.
    expect(strip.state.displaced[0].owner).toBe("polls-screen");
  });

  it("two failed rows are both still readable", () => {
    const strip = newStrip();
    const polls = new Form("polls-screen", strip).mount();
    polls.say("polls:quality:40", { error: "Poll Forty failed." });
    polls.say("polls:quality:42", {});
    polls.say("polls:quality:42", { error: "Poll Forty-two failed." });
    expect(errorsStillToRead(strip.state).sort()).toEqual(["Poll Forty failed.", "Poll Forty-two failed."]);
  });

  it("a failed save followed by a different button's result keeps the error", () => {
    const strip = newStrip();
    const settings = new Form("settings", strip).mount();
    settings.say("poll-settings:save", { error: "Failed to save poll settings." });
    settings.say("poll-settings:clone", {});
    settings.say("poll-settings:clone", { message: "Copied layout from Current Poll to Previous Results." });
    expect(errorsStillToRead(strip.state)).toEqual(["Failed to save poll settings."]);
  });

  it("an error goes when the same action is tried again, and not before", () => {
    const strip = newStrip();
    const polls = new Form("polls-screen", strip).mount();
    polls.say("polls:quality:40", { error: "Poll Forty failed." });
    polls.say("polls:quality:42", {});
    polls.say("polls:quality:42", { message: "Poll Forty-two saved." });
    expect(errorsStillToRead(strip.state)).toEqual(["Poll Forty failed."]);

    polls.say("polls:quality:40", {});
    expect(errorsStillToRead(strip.state)).toEqual([]);
    polls.say("polls:quality:40", { message: "Poll Forty saved." });
    expect(visibleStripMessage(strip.state)?.text).toBe("Poll Forty saved.");
    expect(strip.state.displaced).toEqual([]);
  });

  it("an error closed with its × goes, and is said again when the same words come back", () => {
    const strip = newStrip();
    const upload = new Form("csv", strip).mount();
    upload.say("csv-import", { error: "Choose a CSV file first." });
    strip.state = run([{ type: "dismiss", id: strip.state.current!.id }], strip.state);
    expect(visibleStripMessage(strip.state)).toBeNull();

    // The form forgets the closed words, so pressing Upload again says them again.
    upload.forgetClosedWords();
    upload.say("csv-import", { error: "Choose a CSV file first." });
    expect(visibleStripMessage(strip.state)?.text).toBe("Choose a CSV file first.");
  });

  it("a success closed by itself can be said again", () => {
    const strip = newStrip();
    const polls = new Form("polls-screen", strip).mount();
    polls.say("polls:hide", { message: "Hidden 3 polls." });
    strip.state = run([{ type: "dismiss", id: strip.state.current!.id }], strip.state);
    polls.forgetClosedWords();
    polls.say("polls:hide", {});
    polls.say("polls:hide", { message: "Hidden 3 polls." });
    expect(visibleStripMessage(strip.state)?.text).toBe("Hidden 3 polls.");
  });

  it("a form closed and opened again clears its old error when the same action starts", () => {
    const strip = newStrip();
    const first = new Form("import-1", strip).mount();
    first.say("csv-import", { error: "Import failed." });
    first.unmount();
    expect(visibleStripMessage(strip.state)?.text).toBe("Import failed.");

    const reopened = new Form("import-2", strip).mount();
    reopened.say("csv-import", { working: "Importing polls.csv…" });
    expect(visibleStripMessage(strip.state)).toMatchObject({ kind: "working" });
    reopened.say("csv-import", {});
    expect(errorsStillToRead(strip.state)).toEqual([]);
  });

  it("a different form's working line or result never removes an error", () => {
    const strip = newStrip();
    const shop = new Form("shop", strip).mount();
    const blog = new Form("blog", strip).mount();
    shop.say("shop:save:7", { error: "Failed to save product." });
    blog.say("blog:topic", { working: "Saving blog changes…" });
    blog.say("blog:topic", { message: 'Topic "News" saved.' });
    expect(errorsStillToRead(strip.state)).toEqual(["Failed to save product."]);
  });

  it("a slow step keeps its working line until it ends, however it ends", () => {
    const strip = newStrip();
    const gallery = new Form("gallery", strip).mount();
    const shop = new Form("shop", strip).mount();
    gallery.say("gallery:upload", { working: "Uploading to the gallery…" });
    expect(visibleStripMessage(strip.state)).toMatchObject({ kind: "working", text: "Uploading to the gallery…" });

    // Another form reports while the upload runs; its message closes by itself.
    shop.say("shop:save:7", { message: "Saved product." });
    strip.state = run([{ type: "dismiss", id: strip.state.current!.id }], strip.state);
    expect(visibleStripMessage(strip.state)).toMatchObject({ kind: "working", text: "Uploading to the gallery…" });

    // It ends in failure: the error takes the strip and the working line is gone.
    gallery.say("gallery:upload", { error: "Failed to upload media." });
    expect(visibleStripMessage(strip.state)).toMatchObject({ kind: "error", text: "Failed to upload media." });
    expect(strip.state.working).toEqual({});
  });

  it("a deleted row still leaves its result", () => {
    const strip = newStrip();
    const row = new Form("shop", strip).mount();
    row.say("shop:delete:7", { message: 'Deleted product "Mug".' });
    row.unmount();
    expect(visibleStripMessage(strip.state)?.text).toBe('Deleted product "Mug".');
  });

  it("drops a form's working line and displaced errors when it goes away", () => {
    const strip = newStrip();
    const a = new Form("a", strip).mount();
    const b = new Form("b", strip).mount();
    a.say("a:one", { error: "Boom." });
    b.say("b:one", { message: "Fine." });
    a.say("a:two", { working: "Working…" });
    a.unmount();
    expect(strip.state.displaced).toEqual([]);
    expect(strip.state.working).toEqual({});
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

describe("the names the screens really use", () => {
  it("polls: a refused delete is still readable after another poll is deleted", () => {
    const strip = newStrip();
    const polls = new Form("polls-screen", strip).mount();
    polls.say("polls:delete:poll-1", {});
    polls.say("polls:delete:poll-1", { error: "Poll 1 delete refused." });
    polls.say("polls:delete:poll-2", {});
    polls.say("polls:delete:poll-2", { message: 'Deleted poll "Two".' });
    expect(errorsStillToRead(strip.state)).toEqual(["Poll 1 delete refused."]);
  });

  it("blog topics: a refused edit is still readable after another topic is saved", () => {
    const strip = newStrip();
    const blog = new Form("blog-screen", strip).mount();
    blog.say("blog:topics:edit:topic-a", { error: "Topic A could not be saved." });
    blog.say("blog:topics:edit:topic-b", {});
    blog.say("blog:topics:edit:topic-b", { message: 'Topic "B" updated.' });
    expect(errorsStillToRead(strip.state)).toEqual(["Topic A could not be saved."]);
  });

  it("blog posts: a retried delete that works leaves no old error behind", () => {
    const strip = newStrip();
    const blog = new Form("blog-screen", strip).mount();
    // Post 1 is refused, post 2 is deleted, the green message closes by itself.
    blog.say("blog:delete:post-1", {});
    blog.say("blog:delete:post-1", { error: "Post 1 delete refused." });
    blog.say("blog:delete:post-2", {});
    blog.say("blog:delete:post-2", { message: 'Post "Two" deleted.' });
    strip.state = run([{ type: "dismiss", id: strip.state.current!.id }], strip.state);
    blog.forgetClosedWords();
    expect(errorsStillToRead(strip.state)).toEqual(["Post 1 delete refused."]);

    // Post 1 again: the action starts, with no working line and no words showing.
    blog.say("blog:delete:post-1", {});
    expect(errorsStillToRead(strip.state)).toEqual([]);
    blog.say("blog:delete:post-1", { message: 'Post "One" deleted.' });
    expect(visibleStripMessage(strip.state)?.text).toBe('Post "One" deleted.');
    expect(strip.state.displaced).toEqual([]);
  });
});

describe("every action name says which thing it is about", () => {
  const read = (file: string): string => readFileSync(path.join(process.cwd(), file), "utf8");

  it("polls delete and hide carry the poll ids", () => {
    const source = read("components/admin-polls-manager.tsx");
    expect(source).not.toMatch(/setResultAction\("(delete|hide)"\)/);
    expect(source).toMatch(/setResultAction\(`delete:\$\{actionIds\(/);
    expect(source).toMatch(/setResultAction\(`hide:\$\{actionIds\(/);
  });

  it("blog lists pass up which item and which action", () => {
    const source = read("components/admin-blog-workspace.tsx");
    expect(source).not.toMatch(/setResultAction\("(topics|categories|tags)"\)/);
    expect(source).toMatch(/setResultAction\(`topics:\$\{action\}`\)/);
    const list = read("components/admin-blog-taxonomy-list.tsx");
    expect(list).toMatch(/`edit:\$\{editingId\}`/);
    expect(list).toMatch(/`delete:\$\{/);
  });

  it("an action's result is never renamed to a refresh in the same step", () => {
    expect(read("components/admin-blog-workspace.tsx")).not.toMatch(/setResultAction\("refresh"\)/);
    expect(read("components/admin-users-workspace.tsx")).toMatch(/loadUsers\(true\)/);
  });

  it("gallery menus and the file window name their file", () => {
    const source = read("components/admin-gallery-workspace.tsx");
    expect(source).not.toMatch(/onError=\{setError\}/);
  });
});

describe("every admin screen reports through the one strip", () => {
  it("no admin screen draws its own success or error notice", () => {
    const offenders = adminScreenFiles()
      .filter((file) => !OWN_RESULT_ALLOWED.has(path.basename(file)))
      .filter((file) => /className=\{?["'`][^"'`]*\bnotice\b/.test(readFileSync(file, "utf8")))
      .map((file) => path.relative(path.resolve(__dirname, ".."), file));
    expect(offenders).toEqual([]);
  });

  it("the blog keeps its result mounted while a post is open, so an error there is never silent", () => {
    const blog = readFileSync(path.resolve(__dirname, "../components/admin-blog-workspace.tsx"), "utf8");
    const editorBranch = blog.slice(blog.indexOf("if (editingDraft) {"), blog.indexOf("<AdminBlogPostEditor"));
    expect(editorBranch).toContain("{result}");
  });

  it("a failed list never reads as an empty one", () => {
    const root = path.resolve(__dirname, "..");
    for (const file of [
      "components/admin-shop-workspace.tsx",
      "components/admin-polls-manager.tsx",
      "components/admin-blog-workspace.tsx",
      "components/admin-users-workspace.tsx",
      "components/admin-gallery-workspace.tsx"
    ]) {
      expect(readFileSync(path.join(root, file), "utf8"), file).toContain("The list could not be loaded");
    }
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
