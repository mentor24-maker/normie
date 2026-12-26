// @vitest-environment jsdom
import { act, createElement, useEffect, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminBlogTaxonomyList } from "@/components/admin-blog-taxonomy-list";
import { AdminMessageProvider, AdminResult, useAdminReporter } from "@/components/admin-message-strip";
import { AdminShopWorkspace } from "@/components/admin-shop-workspace";
import { bulkDeleteGalleryMedia, bulkUpdateGalleryMediaMetadata, failedGalleryFiles } from "@/lib/gallery-media-bulk";

/**
 * The real screens, drawn with the real strip, with every network call faked and made-up data.
 * Each case refuses once, then corrects or retries, and checks what is left on the page.
 */

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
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

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

async function settle(): Promise<void> {
  await act(async () => {
    for (let turn = 0; turn < 8; turn += 1) {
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

async function type(input: HTMLInputElement | null, value: string): Promise<void> {
  expect(input).not.toBeNull();
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(input, value);
    input!.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function buttonNamed(text: string): HTMLButtonElement | null {
  return Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.trim() === text) ?? null;
}

function errorsOnPage(): string[] {
  return [
    ...Array.from(container.querySelectorAll(".admin-message-strip-error .admin-message-strip-text")),
    ...Array.from(container.querySelectorAll(".admin-result-displaced-text"))
  ]
    .map((element) => element.textContent ?? "")
    .sort();
}

describe("a new item refused, then corrected: no red line is left", () => {
  it("Shop: a new product with a bad save, then a good one under the corrected name", async () => {
    let posts = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method === "POST") {
          posts += 1;
          return posts === 1
            ? json({ error: "Name is required." }, 400)
            : json({ product: { id: "p1", name: "Classic Mug", productType: "mug", productUrl: "", imageUrl: "", updatedAt: "2026-12-26T00:00:00Z" } });
        }
        return json({ products: [] });
      })
    );

    await act(async () => {
      root.render(createElement(AdminMessageProvider, null, createElement(AdminShopWorkspace)));
    });
    await settle();
    await click(buttonNamed("New Product"));
    await click(buttonNamed("Save Product"));
    expect(errorsOnPage()).toHaveLength(1);

    await type(container.querySelector('input[placeholder="Classic Mug"]'), "Classic Mug");
    await click(buttonNamed("Save Product"));
    expect(posts).toBe(2);
    expect(errorsOnPage()).toEqual([]);
    expect(container.textContent).toContain('Saved product "Classic Mug".');
  });
});

describe("removing topics: only the refused ones are named, and a retry clears them", () => {
  function Harness({ onDeleteCall }: Readonly<{ onDeleteCall: (id: string) => boolean }>): ReactNode {
    const reporter = useAdminReporter("blog");
    useEffect(() => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string, init?: RequestInit) => {
          const id = url.split("/").pop() ?? "";
          return init?.method === "DELETE" && !onDeleteCall(id) ? json({ error: "In use." }, 409) : json({});
        })
      );
    });
    return createElement(
      "div",
      null,
      createElement(AdminResult, { reporter }),
      createElement(AdminBlogTaxonomyList, {
        items: [
          { id: "a", name: "Alpha", slug: "alpha" },
          { id: "b", name: "Beta", slug: "beta" }
        ],
        label: "topic",
        resource: "topics",
        onChanged: () => undefined,
        onError: (text: string, action: string) => (text ? reporter.fail(`topics:${action}`, text) : reporter.begin(`topics:${action}`)),
        onMessage: (text: string, action: string) => reporter.success(`topics:${action}`, text)
      })
    );
  }

  it("B is refused with A, then removed alone: the page says so and keeps no error", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    let bRefusals = 1;
    await act(async () => {
      root.render(
        createElement(AdminMessageProvider, null, createElement(Harness, { onDeleteCall: (id) => (id === "b" ? bRefusals-- <= 0 : true) }))
      );
    });
    const boxes = () => Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    await click(boxes()[0]);
    await click(boxes()[1]);
    await click(buttonNamed("Delete selected (2)"));
    expect(errorsOnPage()).toEqual(['Could not delete topic "Beta": In use.']);
    expect(boxes().map((box) => box.checked)).toEqual([false, true]);

    await click(buttonNamed("Delete selected (1)"));
    expect(errorsOnPage()).toEqual([]);
    expect(container.textContent).toContain('Topic "Beta" deleted.');
  });
});

describe("a bulk gallery call that part-fails names only the refused files", () => {
  it("reads the failures the server sends instead of ignoring them", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json({ updated: 2, deleted: 2, warning: "1 of 3 updates failed.", failures: ["ccc.png: Storage said no."] })
      )
    );
    const names = ["aaa.png", "bbb.png", "ccc.png"];
    const edit = await bulkUpdateGalleryMediaMetadata(names, { media_category: "x" });
    expect(edit.updated).toBe(2);
    expect(failedGalleryFiles(names, edit.failures)).toEqual({ names: ["ccc.png"], reason: "Storage said no." });
    const removal = await bulkDeleteGalleryMedia(names);
    expect(removal.deleted).toBe(2);
    expect(failedGalleryFiles(names, removal.failures).names).toEqual(["ccc.png"]);
  });
});
