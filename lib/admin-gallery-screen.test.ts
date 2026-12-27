// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminGalleryWorkspace } from "@/components/admin-gallery-workspace";
import { AdminMessageProvider } from "@/components/admin-message-strip";
import { clearPollCategoryCatalogCache } from "@/lib/poll-category-catalog-client";

/**
 * The real Gallery screen, drawn with the real strip, every network call faked
 * and the files and polls made up. Each action is refused for some of three
 * files, then tried again and works; what is left on the page is checked.
 */

const FILES = ["a.png", "b.png", "c.png"];

type Server = {
  refuseEdit: Set<string>;
  refuseDelete: Set<string>;
  refuseAssociate: Set<string>;
  /** Group edits fail with no per-file answer, as when the server itself is down. */
  editBroken: boolean;
  /** The library list cannot be loaded (a lost connection). */
  listBroken: boolean;
  /** When set, the "all categories" poll list waits for this before answering. */
  holdAllPolls: Promise<void> | null;
  /** The library answers this many files at most per page (the rest load on demand). */
  pageSize: number;
  /** Files still in the library. */
  present: Set<string>;
  polls: { id: string; category: string; question: string; order_index: number; image_url: string }[];
  calls: { method: string; url: string; body: unknown }[];
};

let container: HTMLDivElement;
let root: Root;
let server: Server;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function pollsFor(count: number): Server["polls"] {
  return Array.from({ length: count }, (_, index) => ({
    id: `poll-${index + 1}`,
    category: "Pets",
    question: `Question ${index + 1}?`,
    order_index: index + 1,
    image_url: ""
  }));
}

function installServer(pollCount = 3): void {
  server = {
    refuseEdit: new Set(),
    refuseDelete: new Set(),
    refuseAssociate: new Set(),
    editBroken: false,
    listBroken: false,
    holdAllPolls: null,
    pageSize: 50,
    present: new Set(FILES),
    polls: pollsFor(pollCount),
    calls: []
  };

  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      server.calls.push({ method, url, body });

      if (url.startsWith("/api/polls/categories")) {
        return json({ data: { categories: [{ name: "Pets", slug: "pets" }] } });
      }

      if (url.startsWith("/api/admin/polls/picker")) {
        if (!url.includes("category=") && server.holdAllPolls) {
          await server.holdAllPolls;
          return json({
            polls: [{ id: "poll-other", category: "Other", question: "Other?", order_index: 1, image_url: "" }]
          });
        }

        // A question typed with no category answers from other categories, so a stale answer shows.
        if (!url.includes("category=") && url.includes("question=")) {
          return json({
            polls: [{ id: "poll-other", category: "Other", question: "Other?", order_index: 1, image_url: "" }]
          });
        }

        return json({ polls: server.polls });
      }

      if (url === "/api/admin/gallery/associate") {
        return server.refuseAssociate.has(body.storageName)
          ? json({ error: "The poll is full." }, 500)
          : json({ poll: server.polls.find((poll) => poll.id === body.pollId) });
      }

      if (url === "/api/admin/media/bulk") {
        const names = (body.storageNames as string[]) ?? [];
        const refused = names.filter((name) => (method === "DELETE" ? server.refuseDelete : server.refuseEdit).has(name));
        const worked = names.filter((name) => !refused.includes(name));
        const failures = refused.map((name) => `${name}: Storage said no.`);

        if (method === "PATCH" && server.editBroken) {
          return json({ error: "The server is down." }, 500);
        }

        // As the real server answers: when every file is refused it is a 500 that still lists each one.
        if (worked.length === 0) {
          return json({ error: failures[0], failures }, 500);
        }

        if (method === "DELETE") {
          worked.forEach((name) => server.present.delete(name));
          return json({
            deleted: worked.length,
            ...(failures.length > 0 ? { warning: `${failures.length} of ${names.length} deletes failed.`, failures } : {})
          });
        }

        return json({
          updated: worked.length,
          ...(failures.length > 0 ? { warning: `${failures.length} of ${names.length} updates failed.`, failures } : {})
        });
      }

      if (url.startsWith("/api/admin/media")) {
        if (server.listBroken) {
          return json({ error: "The connection was lost." }, 500);
        }

        const params = new URL(url, "http://localhost").searchParams;
        const offset = Number(params.get("offset") ?? 0);
        const limit = Math.min(Number(params.get("limit") ?? server.pageSize), server.pageSize);
        const all = FILES.filter((name) => server.present.has(name));
        const media = all.slice(offset, offset + limit).map((name) => ({
          name,
          path: `/gallery/${name}`,
          directory: "gallery",
          kind: "image",
          extension: ".png",
          storageName: name,
          mediaCategory: "Cats"
        }));
        return json({ media, total: all.length });
      }

      return json({});
    })
  );
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.localStorage.clear();
  clearPollCategoryCatalogCache();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function settle(): Promise<void> {
  await act(async () => {
    for (let turn = 0; turn < 12; turn += 1) {
      await Promise.resolve();
    }
  });
}

async function click(element: Element | null): Promise<void> {
  expect(element).not.toBeNull();
  await act(async () => {
    (element as HTMLElement).click();
  });
  await settle();
}

async function choose(select: HTMLSelectElement | null, value: string): Promise<void> {
  expect(select).not.toBeNull();
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!;
    setter.call(select, value);
    select!.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
}

function buttonNamed(text: string, within: ParentNode = container): HTMLButtonElement | null {
  return Array.from(within.querySelectorAll("button")).find((button) => button.textContent?.trim() === text) ?? null;
}

function actionButton(text: string): HTMLButtonElement | null {
  return buttonNamed(text, container.querySelector(".admin-gallery-filter-actions-column") ?? container);
}

function tick(name: string): HTMLInputElement {
  return container.querySelector<HTMLInputElement>(`input[aria-label="Select ${name}"]`)!;
}

function ticked(): string[] {
  return FILES.filter((name) => tick(name)?.checked);
}

function errorsOnPage(): string[] {
  return [
    ...Array.from(container.querySelectorAll(".admin-message-strip-error .admin-message-strip-text")),
    ...Array.from(container.querySelectorAll(".admin-result-displaced-text"))
  ]
    .map((element) => element.textContent ?? "")
    .sort();
}

/** The poll each file was given, in the order asked: `a.png=poll-1`. */
function linksMade(): string[] {
  return server.calls
    .filter((call) => call.url === "/api/admin/gallery/associate")
    .map((call) => {
      const body = call.body as { storageName: string; pollId: string };
      return `${body.storageName}=${body.pollId}`;
    });
}

function stripText(): string {
  return container.querySelector(".admin-message-strip")?.textContent ?? "";
}

async function openGallery(pollCount = 3): Promise<void> {
  installServer(pollCount);
  await act(async () => {
    root.render(createElement(AdminMessageProvider, null, createElement(AdminGalleryWorkspace)));
  });
  await settle();
  expect(container.querySelectorAll('article input[type="checkbox"]')).toHaveLength(3);
}

async function tickAll(): Promise<void> {
  for (const name of FILES) {
    await click(tick(name));
  }
  expect(ticked()).toEqual(FILES);
}


const CATEGORY_SELECT = '.admin-gallery-associate-menu select[aria-label="Filter polls by category"]';

/** Draws a box over the cards the way a mouse does; cards sit at 100px steps. */
async function dragBoxOverCards(fromX: number, toX: number): Promise<void> {
  const cards = Array.from(container.querySelectorAll<HTMLElement>("[data-gallery-storage-name]"));
  const grid = cards[0].parentElement as HTMLElement;
  grid.setPointerCapture = () => undefined;
  grid.releasePointerCapture = () => undefined;
  grid.hasPointerCapture = () => false;
  cards.forEach((card, index) => {
    card.getBoundingClientRect = () =>
      ({ left: index * 100, right: index * 100 + 90, top: 0, bottom: 90, width: 90, height: 90, x: index * 100, y: 0 }) as DOMRect;
  });

  const fire = (target: EventTarget, type: string, x: number) => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: 40 });
    Object.defineProperty(event, "pointerId", { value: 1 });
    target.dispatchEvent(event);
  };

  await act(async () => {
    fire(grid, "pointerdown", fromX);
  });
  await act(async () => {
    fire(document, "pointermove", toX);
  });
  await act(async () => {
    fire(document, "pointerup", toX);
  });
  await settle();
}

async function waitPastTimers(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 450));
  });
  await settle();
}

describe("the Gallery's group actions say what happened to each file", () => {
  it("edit: two of three refused, each named alone and left ticked; the second try works and leaves no red line", async () => {
    await openGallery();
    server.refuseEdit = new Set(["b.png", "c.png"]);
    await tickAll();
    const aspect = container.querySelector<HTMLSelectElement>('select[aria-label="Aspect"]')!;
    const option = Array.from(aspect.options).find((entry) => entry.value !== "")!;
    await choose(aspect, option.value);

    await click(actionButton("Edit"));
    expect(errorsOnPage()).toEqual([
      'Could not update file "b.png": Storage said no.',
      'Could not update file "c.png": Storage said no.'
    ]);
    expect(stripText()).toContain('Updated metadata for "a.png".');
    expect(ticked()).toEqual(["b.png", "c.png"]);

    server.refuseEdit = new Set();
    await click(actionButton("Edit"));
    expect(errorsOnPage()).toEqual([]);
    expect(stripText()).toContain('Updated metadata for "b.png", "c.png".');
    expect(ticked()).toEqual([]);
  });

  it("delete: one of three refused is named alone and stays ticked; the second try works and leaves no red line", async () => {
    await openGallery();
    server.refuseDelete = new Set(["c.png"]);
    await tickAll();

    await click(actionButton("Delete"));
    await click(buttonNamed("Delete Files", document.body));
    expect(errorsOnPage()).toEqual(['Could not delete file "c.png": Storage said no.']);
    expect(stripText()).toContain('Deleted "a.png", "b.png" from the gallery.');
    expect(Array.from(container.querySelectorAll("article")).map((card) => card.getAttribute("data-gallery-storage-name"))).toEqual(["c.png"]);
    expect(tick("c.png").checked).toBe(true);

    server.refuseDelete = new Set();
    await click(actionButton("Delete"));
    await click(buttonNamed("Delete File", document.body));
    expect(errorsOnPage()).toEqual([]);
    expect(stripText()).toContain('Deleted "c.png" from the gallery.');
    expect(container.querySelectorAll("article")).toHaveLength(0);
  });

  it("associate: refused files and files with no poll are named and stay ticked, the popup closes, and a second try leaves no red line", async () => {
    // Two polls for three files: c.png has no poll. a.png is refused by the server.
    await openGallery(2);
    server.refuseAssociate = new Set(["a.png"]);
    await tickAll();

    await click(actionButton("Associate"));
    const category = container.querySelector<HTMLSelectElement>('.admin-gallery-associate-menu select[aria-label="Filter polls by category"]')!;
    await choose(category, "Pets");
    await click(buttonNamed("Associate All (3)"));

    expect(errorsOnPage()).toEqual([
      "Could not associate a.png: The poll is full.",
      "Could not associate c.png: there is no poll left in Pets for it."
    ]);
    expect(stripText()).toContain('Associated "b.png" with Pets polls.');
    expect(linksMade()).toEqual(["a.png=poll-1", "b.png=poll-2"]);
    expect(ticked()).toEqual(["a.png", "c.png"]);
    // A part success closes the popup.
    expect(container.querySelector(".admin-gallery-associate-menu")).toBeNull();

    // Second try with only the two left: a.png is accepted now, and each has a poll.
    // b.png already took poll-2, so a retry must not give it out again: a.png and c.png get poll-1 and poll-3.
    server.refuseAssociate = new Set();
    server.polls = pollsFor(3);
    server.calls.length = 0;
    await click(actionButton("Associate"));
    await choose(container.querySelector<HTMLSelectElement>('.admin-gallery-associate-menu select[aria-label="Filter polls by category"]'), "Pets");
    await click(buttonNamed("Associate All (2)"));
    expect(linksMade()).toEqual(["a.png=poll-1", "c.png=poll-3"]);
    expect(errorsOnPage()).toEqual([]);
    expect(stripText()).toContain('Associated "a.png", "c.png" with Pets polls.');
    expect(ticked()).toEqual([]);
    expect(container.querySelector(".admin-gallery-associate-menu")).toBeNull();
  });

  it("associate: the ticks are locked while it runs and the popup stays open when every file is refused", async () => {
    await openGallery();
    server.refuseAssociate = new Set(FILES);
    await tickAll();
    await click(actionButton("Associate"));
    await choose(container.querySelector<HTMLSelectElement>('.admin-gallery-associate-menu select[aria-label="Filter polls by category"]'), "Pets");

    // Hold the server's answer so the action is still running.
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const original = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string, init?: RequestInit) => {
        if (String(input) === "/api/admin/gallery/associate") {
          await held;
        }
        return original(input, init);
      })
    );

    await act(async () => {
      buttonNamed("Associate All (3)")!.click();
    });
    await settle();
    expect(tick("a.png").disabled).toBe(true);
    expect(ticked()).toEqual(FILES);

    await act(async () => {
      release();
    });
    await settle();
    expect(tick("a.png").disabled).toBe(false);
    expect(ticked()).toEqual(FILES);
    expect(errorsOnPage()).toHaveLength(3);
    expect(container.querySelector(".admin-gallery-associate-menu")).not.toBeNull();
  });

  it("delete: when every file is refused each one is named, and a later delete never wipes an earlier file's error", async () => {
    await openGallery();
    server.refuseDelete = new Set(FILES);
    await tickAll();

    await click(actionButton("Delete"));
    await click(buttonNamed("Delete Files", document.body));
    expect(errorsOnPage()).toEqual([
      'Could not delete file "a.png": Storage said no.',
      'Could not delete file "b.png": Storage said no.',
      'Could not delete file "c.png": Storage said no.'
    ]);
    expect(ticked()).toEqual(FILES);

    // Delete one file on its own: the others' errors stay until their own action is tried again.
    await click(tick("b.png"));
    await click(tick("c.png"));
    await click(actionButton("Delete"));
    await click(buttonNamed("Delete File", document.body));
    expect(errorsOnPage()).toHaveLength(3);

    // Trying a.png again, now working, clears only a.png's line.
    server.refuseDelete = new Set();
    await click(actionButton("Delete"));
    await click(buttonNamed("Delete File", document.body));
    expect(errorsOnPage()).toEqual([
      'Could not delete file "b.png": Storage said no.',
      'Could not delete file "c.png": Storage said no.'
    ]);
  });

  it("edit: when every file is refused each one is named, and a failed server answer is filed under each file", async () => {
    await openGallery();
    server.refuseEdit = new Set(FILES);
    await tickAll();
    const aspect = container.querySelector<HTMLSelectElement>('select[aria-label="Aspect"]')!;
    await choose(aspect, Array.from(aspect.options).find((entry) => entry.value !== "")!.value);

    await click(actionButton("Edit"));
    expect(errorsOnPage()).toHaveLength(3);
    expect(errorsOnPage()[0]).toBe('Could not update file "a.png": Storage said no.');

    server.refuseEdit = new Set();
    server.editBroken = true;
    await click(actionButton("Edit"));
    expect(errorsOnPage()).toEqual([
      'Could not update file "a.png": The server is down.',
      'Could not update file "b.png": The server is down.',
      'Could not update file "c.png": The server is down.'
    ]);

    server.editBroken = false;
    await click(actionButton("Edit"));
    expect(errorsOnPage()).toEqual([]);
    expect(ticked()).toEqual([]);
  });

  it("associate: one file ticked closes the popup, clears the tick, and locks the tick while it runs", async () => {
    await openGallery();
    await click(tick("a.png"));
    await click(actionButton("Associate"));
    const popup = () => container.querySelector(".admin-gallery-associate-menu");
    expect(popup()).not.toBeNull();
    await click(container.querySelector(".admin-gallery-associate-option"));

    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const original = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string, init?: RequestInit) => {
        if (String(input) === "/api/admin/gallery/associate") {
          await held;
        }
        return original(input, init);
      })
    );

    await act(async () => {
      buttonNamed("Save Association")!.click();
    });
    await settle();
    expect(tick("a.png").disabled).toBe(true);

    await act(async () => {
      release();
    });
    await settle();
    expect(errorsOnPage()).toEqual([]);
    expect(popup()).toBeNull();
    expect(ticked()).toEqual([]);
    expect(tick("a.png").disabled).toBe(false);
  });

  it("associate: after Check All, files that are not on the page yet stay ticked when they get no poll", async () => {
    await openGallery(2);
    server.pageSize = 2;
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    await act(async () => {
      root.render(createElement(AdminMessageProvider, null, createElement(AdminGalleryWorkspace)));
    });
    await settle();
    expect(container.querySelectorAll('article input[type="checkbox"]')).toHaveLength(2);

    await click(container.querySelector('input[aria-label="Check all filtered media"]'));
    expect(container.textContent).toContain("3 files selected");

    await click(actionButton("Associate"));
    await choose(container.querySelector<HTMLSelectElement>('.admin-gallery-associate-menu select[aria-label="Filter polls by category"]'), "Pets");
    await click(buttonNamed("Associate All (3)"));

    // c.png was never on the page, yet it is named and stays ticked.
    expect(errorsOnPage()).toEqual(["Could not associate c.png: there is no poll left in Pets for it."]);
    expect(linksMade()).toEqual(["a.png=poll-1", "b.png=poll-2"]);
    expect(container.textContent).toContain("1 file selected");
  });

  it("associate: a failed category update leaves no red line once the next try works", async () => {
    await openGallery();
    server.editBroken = true;
    await click(tick("a.png"));
    await click(tick("b.png"));
    await click(actionButton("Associate"));
    await choose(container.querySelector<HTMLSelectElement>('.admin-gallery-associate-menu select[aria-label="Filter polls by category"]'), "Pets");
    await click(buttonNamed("Associate All (2)"));
    expect(errorsOnPage()).toEqual([
      "Associated a.png, but could not set its category to Pets: The server is down.",
      "Associated b.png, but could not set its category to Pets: The server is down."
    ]);

    server.editBroken = false;
    await click(tick("a.png"));
    await click(tick("b.png"));
    await click(actionButton("Associate"));
    await choose(container.querySelector<HTMLSelectElement>('.admin-gallery-associate-menu select[aria-label="Filter polls by category"]'), "Pets");
    await click(buttonNamed("Associate All (2)"));
    expect(errorsOnPage()).toEqual([]);
  });

  it("detail popup: each saved change names the file", async () => {
    await openGallery();
    await click(buttonNamed("a.png"));
    const field = (label: string) =>
      Array.from(document.body.querySelectorAll<HTMLLabelElement>(".admin-gallery-detail-modal label"))
        .find((entry) => entry.textContent?.startsWith(label))!
        .querySelector("select")!;

    for (const [label, message] of [
      ["Aspect", 'Updated aspect of "a.png".'],
      ["Media Type", 'Updated media type of "a.png".'],
      ["Media Category", 'Updated media category of "a.png".']
    ] as const) {
      const select = field(label);
      await choose(select, Array.from(select.options).find((entry) => entry.value !== select.value)!.value);
      expect(stripText()).toContain(message);
    }
  });

  it("associate: a category error stays on its own files when a later try with other files works", async () => {
    await openGallery();
    server.editBroken = true;
    await click(tick("a.png"));
    await click(tick("b.png"));
    await click(actionButton("Associate"));
    await choose(container.querySelector<HTMLSelectElement>('.admin-gallery-associate-menu select[aria-label="Filter polls by category"]'), "Pets");
    await click(buttonNamed("Associate All (2)"));
    expect(errorsOnPage()).toHaveLength(2);

    server.editBroken = false;
    await click(tick("c.png"));
    await click(tick("b.png"));
    await click(tick("a.png"));
    await click(actionButton("Associate"));
    await choose(container.querySelector<HTMLSelectElement>('.admin-gallery-associate-menu select[aria-label="Filter polls by category"]'), "Pets");
    await click(buttonNamed("Associate All (3)"));
    // Trying a.png and b.png again clears their own lines; nothing else was lost on the way.
    expect(errorsOnPage()).toEqual([]);

    // A try with only c.png-like new files must not wipe lines of files it does not touch.
    server.editBroken = true;
    await click(tick("a.png"));
    await click(tick("b.png"));
    await click(actionButton("Associate"));
    await choose(container.querySelector<HTMLSelectElement>('.admin-gallery-associate-menu select[aria-label="Filter polls by category"]'), "Pets");
    await click(buttonNamed("Associate All (2)"));
    expect(errorsOnPage()).toHaveLength(2);

    server.editBroken = false;
    await click(tick("c.png"));
    await click(actionButton("Associate"));
    await click(container.querySelector(".admin-gallery-associate-option"));
    await click(buttonNamed("Save Association"));
    expect(errorsOnPage()).toHaveLength(2);
  });

  it("associate: polls used by an earlier selection are free again once the last tick is removed by hand", async () => {
    await openGallery(2);
    server.refuseAssociate = new Set(["a.png"]);
    await click(tick("a.png"));
    await click(tick("b.png"));
    await click(actionButton("Associate"));
    await choose(container.querySelector<HTMLSelectElement>('.admin-gallery-associate-menu select[aria-label="Filter polls by category"]'), "Pets");
    await click(buttonNamed("Associate All (2)"));
    expect(linksMade()).toEqual(["a.png=poll-1", "b.png=poll-2"]);
    expect(ticked()).toEqual(["a.png"]);

    // Remove the last tick by hand: a new selection starts from a clean slate.
    await click(tick("a.png"));
    expect(ticked()).toEqual([]);
    server.refuseAssociate = new Set();
    server.calls.length = 0;
    await click(tick("b.png"));
    await click(tick("c.png"));
    await click(actionButton("Associate"));
    await choose(container.querySelector<HTMLSelectElement>('.admin-gallery-associate-menu select[aria-label="Filter polls by category"]'), "Pets");
    await click(buttonNamed("Associate All (2)"));
    expect(linksMade()).toEqual(["b.png=poll-1", "c.png=poll-2"]);
    // a.png's own refusal stays until a.png is tried again.
    expect(errorsOnPage()).toEqual(["Could not associate a.png: The poll is full."]);
  });

  it("group actions: Clear and each card's Associate are locked while the group runs", async () => {
    await openGallery();
    await tickAll();
    await click(actionButton("Associate"));
    await choose(container.querySelector<HTMLSelectElement>('.admin-gallery-associate-menu select[aria-label="Filter polls by category"]'), "Pets");

    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const original = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string, init?: RequestInit) => {
        if (String(input) === "/api/admin/gallery/associate") {
          await held;
        }
        return original(input, init);
      })
    );

    await act(async () => {
      buttonNamed("Associate All (3)")!.click();
    });
    await settle();

    const clears = Array.from(container.querySelectorAll("button")).filter((button) => button.textContent?.trim() === "Clear");
    expect(clears.length).toBeGreaterThan(0);
    expect(clears.every((button) => button.disabled)).toBe(true);
    const cardAssociates = Array.from(container.querySelectorAll("article button")).filter(
      (button) => button.textContent?.trim() === "Associate"
    ) as HTMLButtonElement[];
    expect(cardAssociates).toHaveLength(3);
    expect(cardAssociates.every((button) => button.disabled)).toBe(true);

    await act(async () => {
      release();
    });
    await settle();
    expect(ticked()).toEqual([]);
    expect(cardAssociates.every((button) => !button.disabled)).toBe(true);
  });

  it("a lost connection on the reload after an action keeps the files already shown", async () => {
    await openGallery();
    await click(tick("a.png"));
    const aspect = container.querySelector<HTMLSelectElement>('select[aria-label="Aspect"]')!;
    await choose(aspect, Array.from(aspect.options).find((entry) => entry.value !== "")!.value);
    server.listBroken = true;
    await click(actionButton("Edit"));

    expect(stripText()).toContain('Updated metadata for "a.png".');
    expect(container.querySelectorAll("article")).toHaveLength(3);
    expect(container.textContent).not.toContain("No media found yet.");
  });

  it("associate: an older all-polls answer never replaces the chosen category's list", async () => {
    await openGallery();
    let release: () => void = () => undefined;
    server.holdAllPolls = new Promise<void>((resolve) => {
      release = resolve;
    });
    await click(tick("a.png"));
    await click(tick("b.png"));
    await click(actionButton("Associate"));
    await choose(container.querySelector<HTMLSelectElement>('.admin-gallery-associate-menu select[aria-label="Filter polls by category"]'), "Pets");
    await act(async () => {
      release();
    });
    await settle();

    const options = Array.from(container.querySelectorAll(".admin-gallery-associate-option")).map((option) => option.textContent ?? "");
    expect(options).toHaveLength(3);
    expect(options.some((text) => text.includes("Other?"))).toBe(false);
  });

  it("associate: choosing a category right after typing a question lists only that category's polls", async () => {
    await openGallery();
    await click(tick("a.png"));
    await click(tick("b.png"));
    await click(actionButton("Associate"));
    const question = container.querySelector<HTMLInputElement>('.admin-gallery-associate-menu input[aria-label="Search poll question"]')!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(question, "Quest");
      question.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await choose(container.querySelector<HTMLSelectElement>(CATEGORY_SELECT), "Pets");
    await waitPastTimers();

    const options = Array.from(container.querySelectorAll(".admin-gallery-associate-option")).map((option) => option.textContent ?? "");
    expect(options).toHaveLength(3);
    expect(options.some((text) => text.includes("Other?"))).toBe(false);
    const lastPickerCall = server.calls.filter((call) => call.url.startsWith("/api/admin/polls/picker")).at(-1)!;
    expect(lastPickerCall.url).toContain("category=Pets");
  });

  it("delete: a file the server confirmed deleted does not come back when the reload fails", async () => {
    await openGallery();
    await click(tick("a.png"));
    server.listBroken = true;
    await click(actionButton("Delete"));
    await click(buttonNamed("Delete File"));

    expect(stripText()).toContain('Deleted "a.png" from the gallery.');
    expect(container.querySelectorAll("article")).toHaveLength(2);
    expect(tick("a.png")).toBeNull();
  });

  it("associate: a poll a card gave to one file is not given again to a file in the group, and that file is unticked", async () => {
    await openGallery(3);
    await click(tick("b.png"));
    await click(tick("c.png"));

    const cardOfC = tick("c.png").closest("article") as HTMLElement;
    await click(buttonNamed("Associate", cardOfC));
    const pollOne = Array.from(cardOfC.querySelectorAll<HTMLButtonElement>(".admin-gallery-associate-option")).find((option) =>
      option.textContent?.includes("Question 1?")
    );
    await click(pollOne ?? null);
    await click(cardOfC.querySelector('button[aria-label="Save gallery association to selected poll"]'));
    expect(linksMade()).toEqual(["c.png=poll-1"]);
    expect(ticked()).toEqual(["b.png"]);

    await click(tick("a.png"));
    await click(actionButton("Associate"));
    await choose(container.querySelector<HTMLSelectElement>(CATEGORY_SELECT), "Pets");
    await click(buttonNamed("Associate All (2)"));
    expect(linksMade()).toEqual(["c.png=poll-1", "a.png=poll-2", "b.png=poll-3"]);
  });

  it("associate: a new selection drawn with a box starts with every poll free again", async () => {
    await openGallery(3);
    server.refuseAssociate = new Set(["a.png"]);
    await click(tick("a.png"));
    await click(tick("b.png"));
    await click(actionButton("Associate"));
    await choose(container.querySelector<HTMLSelectElement>(CATEGORY_SELECT), "Pets");
    await click(buttonNamed("Associate All (2)"));
    expect(linksMade()).toEqual(["a.png=poll-1", "b.png=poll-2"]);
    expect(ticked()).toEqual(["a.png"]);

    // A box over b.png and c.png replaces the selection: poll-1 and poll-2 are free for it again.
    await dragBoxOverCards(95, 295);
    expect(ticked()).toEqual(["b.png", "c.png"]);
    server.refuseAssociate = new Set();
    server.calls.length = 0;
    await click(actionButton("Associate"));
    await choose(container.querySelector<HTMLSelectElement>(CATEGORY_SELECT), "Pets");
    await click(buttonNamed("Associate All (2)"));
    expect(linksMade()).toEqual(["b.png=poll-1", "c.png=poll-2"]);
  });
});
