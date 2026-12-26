// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { act, createElement, useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AdminMessageProvider,
  AdminResult,
  useAdminReporter,
  type AdminReporter
} from "@/components/admin-message-strip";
import {
  classifySuccess,
  closeDelayMs,
  displacedFor,
  initialStripState,
  newDraftId,
  orphanedErrors,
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
      { type: "publish", scope: "polls", key: "polls:a", kind: "success", text: 'Poll "A" saved.' },
      { type: "publish", scope: "polls", key: "polls:b", kind: "success", text: 'Poll "B" saved.' }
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
    const state = run([{ type: "publish", scope: "a", key: "a", kind: "error", text: "Boom." }]);
    expect(visibleStripMessage(run([{ type: "dismiss", id: 999 }], state))?.text).toBe("Boom.");
    expect(visibleStripMessage(run([{ type: "dismiss", id: state.current!.id }], state))).toBeNull();
  });

  it("ignores an empty message", () => {
    expect(run([{ type: "publish", scope: "a", key: "a", kind: "success", text: "   " }])).toBe(initialStripState);
  });

  it("a result never removes a working line, and an error whose screen has gone is still drawn", () => {
    let state = run([
      { type: "mount", scope: "gallery" },
      { type: "work", owner: "gallery-form", text: "Uploading to the gallery…" },
      { type: "publish", scope: "gallery", key: "gallery:edit:a.png", kind: "error", text: "a.png failed." },
      { type: "publish", scope: "gallery", key: "gallery:edit:b.png", kind: "success", text: "b.png saved." }
    ]);
    expect(state.working).toEqual({ "gallery-form": "Uploading to the gallery…" });
    expect(displacedFor(state, "gallery").map((entry) => entry.text)).toEqual(["a.png failed."]);
    expect(orphanedErrors(state)).toEqual([]);

    state = run([{ type: "unmount", scope: "gallery", owner: "gallery-form" }], state);
    expect(state.working).toEqual({});
    expect(orphanedErrors(state).map((entry) => entry.text)).toEqual(["a.png failed."]);
  });
});

// ---- The real strip and the real reporter, drawn in a browser stand-in -------------------------

type Screen = { scope: string; working?: string | null };

let container: HTMLDivElement;
let root: Root;
const reporters: Record<string, AdminReporter> = {};

function ScreenStub({ scope, working }: Readonly<Screen>): ReactNode {
  const reporter = useAdminReporter(scope);
  useEffect(() => {
    reporters[scope] = reporter;
  });
  return createElement(AdminResult, { reporter, working });
}

function show(screens: Screen[], extra?: ReactNode): void {
  act(() => {
    root.render(
      createElement(
        AdminMessageProvider,
        null,
        ...screens.map((screen) => createElement(ScreenStub, { key: screen.scope, ...screen })),
        extra
      )
    );
  });
}

function say(fn: () => void): void {
  act(fn);
}

function textsOf(selector: string): string[] {
  return Array.from(container.querySelectorAll(selector)).map((element) => element.textContent ?? "");
}

/** Every error still on the page: in the strip, beside its screen, or under the strip. */
function errorsOnPage(): string[] {
  return [...textsOf(".admin-message-strip-error .admin-message-strip-text"), ...textsOf(".admin-result-displaced-text")].sort();
}

function stripText(): string | null {
  return container.querySelector(".admin-message-strip-text")?.textContent ?? null;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe("the real strip: no unread error is lost", () => {
  it("two saves at once: poll 31 is refused, then poll 32 saves, and poll 31's error is still readable", () => {
    show([{ scope: "polls" }]);
    const polls = reporters.polls;
    say(() => {
      polls.begin("quality:31");
      polls.begin("quality:32");
    });
    // The answers come back out of turn, each reported with its own name.
    say(() => polls.fail("quality:31", 'Could not save quality for poll "Thirty-one": refused.'));
    say(() => polls.success("quality:32", 'Saved quality "Good" for poll "Thirty-two".'));

    expect(stripText()).toBe('Saved quality "Good" for poll "Thirty-two".');
    expect(errorsOnPage()).toEqual(['Could not save quality for poll "Thirty-one": refused.']);
  });

  it("changing screens: a refused Shop save is still read after a Blog result", () => {
    show([{ scope: "shop" }]);
    say(() => reporters.shop.fail("save:7", 'Could not save product "Mug": refused.'));
    show([{ scope: "blog" }]);
    say(() => reporters.blog.success("topic:news", 'Topic "News" saved.'));

    expect(stripText()).toBe('Topic "News" saved.');
    expect(errorsOnPage()).toEqual(['Could not save product "Mug": refused.']);

    // Going back to Shop, the error is drawn beside it, and goes only on its ×.
    show([{ scope: "shop" }]);
    expect(errorsOnPage()).toEqual(['Could not save product "Mug": refused.']);
    act(() => container.querySelector<HTMLButtonElement>(".admin-result-displaced .admin-message-strip-close")!.click());
    expect(errorsOnPage()).toEqual([]);
  });

  it("gallery: a refused delete of aaa.png is still readable after bbb.png is deleted", () => {
    show([{ scope: "gallery" }]);
    const gallery = reporters.gallery;
    say(() => gallery.fail("bulk-delete:aaa.png", 'Could not delete file "aaa.png": refused.'));
    say(() => gallery.success("bulk-delete:bbb.png", 'Deleted file "bbb.png" from the gallery.'));
    expect(errorsOnPage()).toEqual(['Could not delete file "aaa.png": refused.']);
  });

  it("poll editor: poll A's refused save is still readable after poll B is saved", () => {
    show([{ scope: "poll-editor" }]);
    const editor = reporters["poll-editor"];
    say(() => editor.fail("save:poll-a", 'Could not save poll "A": refused.'));
    say(() => editor.success("save:poll-b", 'Poll "B" saved.'));
    expect(errorsOnPage()).toEqual(['Could not save poll "A": refused.']);
  });

  it("same words, second file: retrying aaa.png does not clear bbb.png's error", () => {
    show([{ scope: "gallery" }]);
    const gallery = reporters.gallery;
    say(() => gallery.fail("associate:aaa.png", "Could not associate aaa.png: the poll is full."));
    say(() => gallery.fail("associate:bbb.png", "Could not associate bbb.png: the poll is full."));
    say(() => gallery.begin("associate:aaa.png"));
    say(() => gallery.success("associate:aaa.png", "aaa.png: associated."));

    expect(errorsOnPage()).toEqual(["Could not associate bbb.png: the poll is full."]);
  });

  it("bulk reward actions on different selections keep their own errors", () => {
    show([{ scope: "game" }]);
    const game = reporters.game;
    say(() => game.fail("applyBulkRewardSizeUpdate:r1,r2", "Could not update r1 and r2."));
    say(() => game.fail("applyBulkRewardSizeUpdate:r3", "Could not update r3."));
    expect(errorsOnPage()).toEqual(["Could not update r1 and r2.", "Could not update r3."]);
  });

  it("two different new drafts keep their own errors; the same draft tried again replaces its own", () => {
    show([{ scope: "team" }]);
    const team = reporters.team;
    say(() => team.fail(`invite:${newDraftId("a@x.test")}`, "Could not invite a@x.test: refused."));
    say(() => team.begin(`invite:${newDraftId("b@x.test")}`));
    say(() => team.success(`invite:${newDraftId("b@x.test")}`, "Invitation sent to b@x.test."));
    expect(errorsOnPage()).toEqual(["Could not invite a@x.test: refused."]);
    say(() => team.begin(`invite:${newDraftId("a@x.test")}`));
    expect(errorsOnPage()).toEqual([]);
    expect(newDraftId({ a: 1 })).toBe(newDraftId({ a: 1 }));
    expect(newDraftId({ a: 1 })).not.toBe(newDraftId({ a: 2 }));
  });

  it("bulk reward size updates for different targets keep their own errors", () => {
    const game = readFileSync(path.resolve(__dirname, "../components/admin-game/redemptions-section.tsx"), "utf8");
    expect(game).toContain("applyBulkRewardSizeUpdate:${target}:");
    expect(game).toContain("copySelectedRewardsToNextTier:${rewardBulkAction}:");
  });

  it("an error goes when the same action is tried again, on its ×, and not before", () => {
    show([{ scope: "shop" }]);
    const shop = reporters.shop;
    say(() => shop.fail("save:7", "Could not save product Mug."));
    act(() => void vi.advanceTimersByTime(120_000));
    expect(errorsOnPage()).toEqual(["Could not save product Mug."]);

    say(() => shop.success("delete:8", "Deleted product Cup."));
    act(() => void vi.advanceTimersByTime(10_000));
    expect(errorsOnPage()).toEqual(["Could not save product Mug."]);

    say(() => shop.begin("save:7"));
    expect(errorsOnPage()).toEqual([]);
  });

  it("a deleted row still leaves its result when its screen goes", () => {
    show([{ scope: "shop" }]);
    say(() => reporters.shop.success("delete:7", 'Deleted product "Mug".'));
    show([]);
    expect(stripText()).toBe('Deleted product "Mug".');
  });

  it("success closes by itself after four seconds; the save card after three", () => {
    show([{ scope: "polls" }]);
    say(() => reporters.polls.success("hide:1", 'Hidden poll "A".'));
    act(() => void vi.advanceTimersByTime(3999));
    expect(stripText()).toBe('Hidden poll "A".');
    act(() => void vi.advanceTimersByTime(1));
    expect(stripText()).toBeNull();

    say(() => reporters.polls.success("quality:1", 'Saved quality "Good" for poll "A".'));
    act(() => void vi.advanceTimersByTime(3000));
    expect(stripText()).toBeNull();
  });
});

describe("the real strip: a working line", () => {
  it("stays until the step ends, though results come and go meanwhile", () => {
    show([{ scope: "gallery", working: "Uploading to the gallery…" }, { scope: "shop" }]);
    expect(stripText()).toBe("Uploading to the gallery…");

    // Associating another file reports while the upload runs, and its message closes itself.
    say(() => reporters.gallery.success("associate:bbb.png", "bbb.png: associated."));
    expect(stripText()).toBe("bbb.png: associated.");
    act(() => void vi.advanceTimersByTime(4000));
    expect(stripText()).toBe("Uploading to the gallery…");

    // The step ends in failure: the working line goes and the error stays.
    show([{ scope: "gallery", working: null }, { scope: "shop" }]);
    expect(stripText()).toBeNull();
    say(() => reporters.gallery.fail("upload:a.png", "a.png: Failed to upload media."));
    expect(errorsOnPage()).toEqual(["a.png: Failed to upload media."]);
  });
});

describe("the real strip: reporting never redraws the screen that reports", () => {
  it("a message closing by itself does not redraw a screen that only reports, so typed work survives", () => {
    const draws = { count: 0 };
    const countDraw = (): void => {
      draws.count += 1;
    };
    function Typing(): ReactNode {
      const reporter = useAdminReporter("gallery");
      const [typed, setTyped] = useState("");
      const keep = useRef(reporter);
      countDraw();
      useEffect(() => {
        reporters.gallery = keep.current;
      });
      return createElement("input", { "aria-label": "question", value: typed, onChange: (event) => setTyped(event.target.value) });
    }
    show([], createElement(Typing, { key: "typing" }));
    const input = container.querySelector("input")!;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "Which one?");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const before = draws.count;

    say(() => reporters.gallery.success("upload:a.png", "Uploaded a.png to the gallery."));
    act(() => void vi.advanceTimersByTime(4000));

    expect(draws.count).toBe(before);
    expect(container.querySelector("input")!.value).toBe("Which one?");
  });

  it("the reporter is the same object between draws", () => {
    const seen: AdminReporter[] = [];
    function Probe(): ReactNode {
      seen.push(useAdminReporter("probe"));
      return null;
    }
    show([], createElement(Probe, { key: "probe" }));
    show([], createElement(Probe, { key: "probe" }));
    expect(new Set(seen).size).toBe(1);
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
      .filter((file) => /className=\{?["'`][^"'`]*\bnotice\b/.test(readFileSync(file, "utf8")))
      .map((file) => path.relative(path.resolve(__dirname, ".."), file));
    expect(offenders).toEqual([]);
  });

  it("the blog keeps its result mounted while a post is open, so an error there is never silent", () => {
    const blog = readFileSync(path.resolve(__dirname, "../components/admin-blog-workspace.tsx"), "utf8");
    const editorBranch = blog.slice(blog.indexOf("if (editingDraft) {"), blog.indexOf("<AdminBlogPostEditor"));
    expect(editorBranch).toContain("{result}");
  });

  it("a failed repair check, blog refresh, topic delete and bulk associate each say the right thing", () => {
    const read = (file: string) => readFileSync(path.resolve(__dirname, "..", file), "utf8");
    const repair = read("components/admin-poll-repair-panel.tsx");
    expect(repair.match(/!hasTried && !loadTrouble\)/g)).toHaveLength(2);
    expect(read("components/admin-blog-workspace.tsx")).toMatch(/setLoadTrouble\(null\);\s+setPosts\(/);
    const taxonomy = read("components/admin-blog-taxonomy-list.tsx");
    expect(taxonomy).toContain("failedNames");
    expect(read("components/gallery-poll-associate-menu.tsx")).toContain("Not associated:");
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
