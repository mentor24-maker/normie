// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminMessageProvider } from "@/components/admin-message-strip";
import { AdminPollsManager } from "@/components/admin-polls-manager";

/** The real Polls screen with every network call faked and made-up polls. */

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

function buttonNamed(text: string): HTMLButtonElement | null {
  return Array.from(document.body.querySelectorAll("button")).find((button) => button.textContent?.trim() === text) ?? null;
}

function poll(id: string, question: string) {
  return {
    id,
    category: "Fun",
    question,
    image_url: "",
    order_index: 1,
    created_at: "2026-12-01T00:00:00Z",
    is_published: true,
    quality: 3,
    poll_options: []
  };
}

describe("Polls: deleting a poll again after a refusal", () => {
  async function drawWithRefusingServer() {
    const bodies: { pollIds: string[]; deletePlayerRecords: boolean }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === "DELETE") {
          bodies.push(JSON.parse(String(init.body)));
          return bodies.length === 1 ? json({ error: "Database busy." }, 500) : json({ deletedCount: 1 });
        }
        if (url.startsWith("/api/admin/blog/posts")) {
          return json({ posts: [] });
        }
        return json({ polls: [poll("p1", "Cats or dogs?"), poll("p2", "Tea or coffee?")], metrics: { questionCount: 2, totalAnswers: 0 } });
      })
    );
    await act(async () => {
      root.render(createElement(AdminMessageProvider, null, createElement(AdminPollsManager)));
    });
    await settle();
    return bodies;
  }

  const recordsBox = () => document.body.querySelector<HTMLInputElement>(".admin-polls-delete-option input");
  const deleteButtons = () => Array.from(container.querySelectorAll<HTMLElement>('button[aria-label="Delete Poll"]'));

  it("keeps an unticked player-records box for the same poll, and sends what was chosen", async () => {
    const bodies = await drawWithRefusingServer();

    await click(deleteButtons()[0]);
    expect(recordsBox()?.checked).toBe(true);
    await click(recordsBox());
    expect(recordsBox()?.checked).toBe(false);
    await click(buttonNamed("Delete Poll"));
    expect(bodies[0]).toMatchObject({ pollIds: ["p1"], deletePlayerRecords: false });

    await click(deleteButtons()[0]);
    expect(recordsBox()?.checked).toBe(false);
    await click(buttonNamed("Delete Poll"));
    expect(bodies[1]).toMatchObject({ pollIds: ["p1"], deletePlayerRecords: false });
  });

  it("starts ticked again for a different poll", async () => {
    const bodies = await drawWithRefusingServer();

    await click(deleteButtons()[0]);
    await click(recordsBox());
    await click(buttonNamed("Delete Poll"));
    expect(bodies).toHaveLength(1);

    await click(deleteButtons()[1]);
    expect(recordsBox()?.checked).toBe(true);
  });
});
