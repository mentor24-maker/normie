// @vitest-environment jsdom
import { act, createElement, useEffect, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminBlogTaxonomyList } from "@/components/admin-blog-taxonomy-list";
import { AdminBlogWorkspace } from "@/components/admin-blog-workspace";
import { AdminMessageProvider, AdminResult, useAdminReporter } from "@/components/admin-message-strip";
import { AdminShopWorkspace } from "@/components/admin-shop-workspace";
import { AdminUsersWorkspace } from "@/components/admin-users-workspace";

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
    let bRefusals = 1;
    await act(async () => {
      root.render(
        createElement(AdminMessageProvider, null, createElement(Harness, { onDeleteCall: (id) => (id === "b" ? bRefusals-- <= 0 : true) }))
      );
    });
    const boxes = () => Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    await click(boxes()[0]);
    await click(boxes()[1]);
    await click(buttonNamed("Delete Selected (2)"));
    await click(buttonNamed("Delete Topics"));
    expect(errorsOnPage()).toEqual(['Could not delete topic "Beta": In use.']);
    expect(boxes().map((box) => box.checked)).toEqual([false, true]);

    await click(buttonNamed("Delete Selected (1)"));
    await click(buttonNamed("Delete Topic"));
    expect(errorsOnPage()).toEqual([]);
    expect(container.textContent).toContain('Topic "Beta" deleted.');
  });
});

describe("a second new item never wipes the first one's unread error", () => {
  it("Users: a refused new player keeps its error when New User is pressed and another is created", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method === "POST") {
          const email = JSON.parse(String(init.body)).email as string;
          return email === "a@x.test" ? json({ error: "Email is taken." }, 409) : json({ user: { id: "u2", email } });
        }
        return json({ users: [], polls: [] });
      })
    );

    await act(async () => {
      root.render(createElement(AdminMessageProvider, null, createElement(AdminUsersWorkspace)));
    });
    await settle();
    const email = () => container.querySelector<HTMLInputElement>('input[placeholder="reader@example.com"]');
    await type(email(), "a@x.test");
    await click(buttonNamed("Create User"));
    expect(errorsOnPage()).toEqual(["Could not create a@x.test: Email is taken."]);

    await click(buttonNamed("New User"));
    await type(email(), "c@x.test");
    await click(buttonNamed("Create User"));
    expect(errorsOnPage()).toEqual(["Could not create a@x.test: Email is taken."]);
    expect(container.textContent).toContain("Created c@x.test.");
  });

  it("Shop: a refused new product keeps its error when New Product is pressed and another is saved", async () => {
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
    const refused = errorsOnPage();
    expect(refused).toHaveLength(1);

    await click(buttonNamed("New Product"));
    await type(container.querySelector('input[placeholder="Classic Mug"]'), "Classic Mug");
    await click(buttonNamed("Save Product"));
    expect(posts).toBe(2);
    expect(errorsOnPage()).toEqual(refused);
    expect(container.textContent).toContain('Saved product "Classic Mug".');
  });
});

describe("a name corrected after a refusal leaves no old red line (Blog, Team)", () => {
  it("Blog: a topic refused as Alpha, then added as Beta, leaves no error", async () => {
    let posts = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === "POST") {
          posts += 1;
          return posts === 1 ? json({ error: "That topic name is reserved." }, 409) : json({ topic: { id: "t2", name: "Beta", slug: "beta" } });
        }
        return url.includes("/blog/bootstrap") ? json({ posts: [], topics: [], categories: [], tags: [], users: [], user: { role: "admin" } }) : json({});
      })
    );

    await act(async () => {
      root.render(createElement(AdminMessageProvider, null, createElement(AdminBlogWorkspace)));
    });
    await settle();
    await click(buttonNamed("Topics"));
    const name = () => container.querySelector<HTMLInputElement>(".admin-blog-taxonomy-panel input");
    await type(name(), "Alpha");
    await click(buttonNamed("Add Topic"));
    expect(errorsOnPage()).toEqual(['Could not save topic "Alpha": That topic name is reserved.']);

    await type(name(), "Beta");
    await click(buttonNamed("Add Topic"));
    expect(posts).toBe(2);
    expect(errorsOnPage()).toEqual([]);
    expect(container.textContent).toContain('Topic "Beta" saved.');
  });

  it("Team: an invite refused for one email, then sent to the corrected email, leaves no error", async () => {
    let posts = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === "POST" && url.includes("/invite")) {
          posts += 1;
          return posts === 1 ? json({ error: "That address bounced." }, 400) : json({ message: "Invitation sent to right@x.test." });
        }
        return json({ users: [], team: [] });
      })
    );

    await act(async () => {
      root.render(
        createElement(
          AdminMessageProvider,
          null,
          createElement(AdminUsersWorkspace, { apiPath: "/api/admin/team", directoryKind: "team", pageTitle: "Team" })
        )
      );
    });
    await settle();
    const email = () => container.querySelector<HTMLInputElement>('input[placeholder="team@normie.one"]');
    await type(email(), "wrong@x.test");
    await click(buttonNamed("Invite Team Member"));
    expect(errorsOnPage()).toEqual(["Could not invite wrong@x.test: That address bounced."]);

    await type(email(), "right@x.test");
    await click(buttonNamed("Invite Team Member"));
    expect(posts).toBe(2);
    expect(errorsOnPage()).toEqual([]);
  });
});

describe("Team: Resend on one member leaves another person's refused invite on the page", () => {
  it("keeps the red error for a typed invite when Resend succeeds for a listed member", async () => {
    const member = {
      id: "m1",
      email: "pending@x.test",
      fullName: "Pending Person",
      role: "editor",
      status: "invited",
      notes: "",
      createdAt: "2026-12-20T00:00:00Z",
      updatedAt: "2026-12-20T00:00:00Z",
      lastSignInAt: "",
      emailConfirmedAt: ""
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === "POST" && url.includes("/invite")) {
          const body = JSON.parse(String(init.body)) as { email: string };
          return body.email === "wrong@x.test"
            ? json({ error: "That address bounced." }, 400)
            : json({ message: "Invitation sent to pending@x.test." });
        }
        return json({ users: [member] });
      })
    );

    await act(async () => {
      root.render(
        createElement(
          AdminMessageProvider,
          null,
          createElement(AdminUsersWorkspace, { apiPath: "/api/admin/team", directoryKind: "team", pageTitle: "Team" })
        )
      );
    });
    await settle();
    await type(container.querySelector<HTMLInputElement>('input[placeholder="team@normie.one"]'), "wrong@x.test");
    await click(buttonNamed("Invite Team Member"));
    expect(errorsOnPage()).toEqual(["Could not invite wrong@x.test: That address bounced."]);

    await click(container.querySelector('button[aria-label="Resend invite"]'));
    expect(container.textContent).toContain("Invitation sent to pending@x.test.");
    expect(errorsOnPage()).toEqual(["Could not invite wrong@x.test: That address bounced."]);
  });
});

describe("removing topics when one connection drops", () => {
  it("names only the topic whose connection dropped, keeps it ticked and reads the list again", async () => {
    const onChanged = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.endsWith("/b")) {
          throw new TypeError("Failed to fetch");
        }
        return json({});
      })
    );
    function Harness(): ReactNode {
      const reporter = useAdminReporter("blog");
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
          onChanged,
          onError: (text: string, action: string) => (text ? reporter.fail(`topics:${action}`, text) : reporter.begin(`topics:${action}`)),
          onMessage: (text: string, action: string) => reporter.success(`topics:${action}`, text)
        })
      );
    }
    await act(async () => {
      root.render(createElement(AdminMessageProvider, null, createElement(Harness)));
    });
    const boxes = () => Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    await click(boxes()[0]);
    await click(boxes()[1]);
    await click(buttonNamed("Delete Selected (2)"));
    await click(buttonNamed("Delete Topics"));
    expect(errorsOnPage()).toEqual(['Could not delete topic "Beta": Failed to fetch']);
    expect(boxes().map((box) => box.checked)).toEqual([false, true]);
    expect(onChanged).toHaveBeenCalled();
  });
});

describe("Team: inviting while another member is selected keeps a refused invite's error", () => {
  it("keeps the red error for a typed invite when Edit is pressed on a member and Invite Team Member is used", async () => {
    const member = {
      id: "m1",
      email: "pending@x.test",
      fullName: "Pending Person",
      role: "editor",
      status: "invited",
      notes: "",
      createdAt: "2026-12-20T00:00:00Z",
      updatedAt: "2026-12-20T00:00:00Z",
      lastSignInAt: "",
      emailConfirmedAt: ""
    };
    let invites = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === "POST" && url.includes("/invite")) {
          invites += 1;
          return invites === 1
            ? json({ error: "That address bounced." }, 400)
            : json({ user: member, message: "Invitation sent to pending@x.test." });
        }
        return json({ users: [member] });
      })
    );

    await act(async () => {
      root.render(
        createElement(
          AdminMessageProvider,
          null,
          createElement(AdminUsersWorkspace, { apiPath: "/api/admin/team", directoryKind: "team", pageTitle: "Team" })
        )
      );
    });
    await settle();
    await type(container.querySelector<HTMLInputElement>('input[placeholder="team@normie.one"]'), "wrong@x.test");
    await click(buttonNamed("Invite Team Member"));
    expect(errorsOnPage()).toEqual(["Could not invite wrong@x.test: That address bounced."]);

    await click(container.querySelector('button[aria-label="Edit User"]'));
    await click(buttonNamed("Invite Team Member"));
    expect(invites).toBe(2);
    expect(container.textContent).toContain("Invitation sent to pending@x.test.");
    expect(errorsOnPage()).toEqual(["Could not invite wrong@x.test: That address bounced."]);
  });
});

describe("removing topics after a lost reply", () => {
  it("counts and sends only the topics still in the list", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === "DELETE") {
          calls.push(url);
        }
        return json({});
      })
    );
    const alpha = { id: "a", name: "Alpha", slug: "alpha" };
    const beta = { id: "b", name: "Beta", slug: "beta" };
    const draw = (items: { id: string; name: string; slug: string }[]) =>
      createElement(AdminBlogTaxonomyList, {
        items,
        label: "topic",
        resource: "topics",
        onChanged: () => undefined,
        onError: () => undefined,
        onMessage: () => undefined
      });
    await act(async () => {
      root.render(draw([alpha, beta]));
    });
    const boxes = () => Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    await click(boxes()[1]);
    expect(buttonNamed("Delete Selected (1)")).not.toBeNull();

    // The server deleted Beta but the reply was lost: the list is read again without it.
    await act(async () => {
      root.render(draw([alpha]));
    });
    expect(buttonNamed("Delete Selected")).not.toBeNull();
    expect(buttonNamed("Delete Selected")?.disabled).toBe(true);
    expect(buttonNamed("Delete Selected (1)")).toBeNull();

    await click(boxes()[0]);
    await click(buttonNamed("Delete Selected (1)"));
    await click(buttonNamed("Delete Topic"));
    expect(calls).toEqual(["/api/admin/blog/topics/a"]);
  });

  it("says categories, not categorys, for two selected categories", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({})));
    await act(async () => {
      root.render(
        createElement(AdminBlogTaxonomyList, {
          items: [
            { id: "a", name: "Alpha", slug: "alpha" },
            { id: "b", name: "Beta", slug: "beta" }
          ],
          label: "category",
          resource: "categories",
          onChanged: () => undefined,
          onError: () => undefined,
          onMessage: () => undefined
        })
      );
    });
    for (const box of Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'))) {
      await click(box);
    }
    await click(buttonNamed("Delete Selected (2)"));
    expect(document.body.textContent).toContain("Delete 2 selected categories?");
    expect(buttonNamed("Delete Categories")).not.toBeNull();
    expect(document.body.textContent).not.toContain("categorys");
  });
});
