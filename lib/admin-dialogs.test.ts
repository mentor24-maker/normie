// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { act, createElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useAdminConfirm } from "@/components/admin-confirm-dialog";

/** The browser's own question boxes are gone from the admin screens, and the shared dialog behaves. */

const ROOT = path.resolve(__dirname, "..");
const BUILDER_FILE = "admin-builder-editor.tsx";

function adminFiles(): string[] {
  const components = path.join(ROOT, "components");
  const direct = readdirSync(components)
    .filter((name) => name.startsWith("admin-") && name.endsWith(".tsx") && name !== BUILDER_FILE)
    .map((name) => path.join(components, name));
  const game = readdirSync(path.join(components, "admin-game"))
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => path.join(components, "admin-game", name));
  return [...direct, ...game, path.join(components, "gallery-media-detail-modal.tsx")];
}

describe("no browser question boxes on the admin screens", () => {
  it("leaves no confirm(, alert( or prompt( in the admin files", () => {
    const offenders = adminFiles().filter((file) => /window\.(?:confirm|alert|prompt)\(|(?<![\w.])(?:alert|prompt)\(|(?<!await )(?<![\w.])confirm\(/.test(readFileSync(file, "utf8")));
    expect(offenders.map((file) => path.relative(ROOT, file))).toEqual([]);
  });
});

let container: HTMLDivElement;
let root: Root;
let answers: boolean[];

function Harness() {
  const { confirm, dialog } = useAdminConfirm();
  const [deleted, setDeleted] = useState(false);

  return createElement(
    "div",
    null,
    createElement(
      "button",
      {
        id: "opener",
        onClick: () => {
          void confirm({ title: 'Delete product "Mug"?', message: "This cannot be undone.", confirmLabel: "Delete Product" }).then(
            (yes) => {
              answers.push(yes);
              if (yes) setDeleted(true);
            }
          );
        },
        type: "button"
      },
      "Delete"
    ),
    createElement("p", { id: "state" }, deleted ? "gone" : "here"),
    dialog
  );
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  answers = [];
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(createElement(Harness));
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function open(): Promise<void> {
  const opener = container.querySelector<HTMLButtonElement>("#opener")!;
  opener.focus();
  await act(async () => {
    opener.click();
  });
}

const dialog = () => container.querySelector<HTMLElement>('[role="alertdialog"]');
const state = () => container.querySelector("#state")?.textContent;
const named = (text: string) =>
  Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.trim() === text) ?? null;

async function press(element: Element | null): Promise<void> {
  expect(element).not.toBeNull();
  await act(async () => {
    (element as HTMLElement).click();
  });
}

describe("the dialog layers stay inside the screen", () => {
  const css = readFileSync(path.join(ROOT, "app/styles/14-alphire-admin.css"), "utf8");
  const layers = [
    ".alphire-admin .admin-dialog-overlay",
    ".alphire-admin .admin-gallery-detail-overlay",
    ".alphire-admin .poll-related-picker-overlay",
    ".alphire-admin .admin-image-preview-overlay",
  ];

  it("gives all four layers one column that cannot grow past the screen", () => {
    for (const layer of layers) {
      const block = css.split("}").find((chunk) => chunk.includes(layer) && chunk.includes("{"));
      expect(block, `${layer} has a rule`).toBeDefined();
      const selectors = block!.split("{")[0];
      expect(selectors).toContain(layer);
      expect(block).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)/);
    }
  });
});

describe("the shared confirm dialog", () => {
  it("names the thing, and only its named button goes ahead", async () => {
    await open();
    expect(dialog()?.textContent).toContain('Delete product "Mug"?');
    expect(dialog()?.textContent).toContain("This cannot be undone.");
    expect(named("Delete Product")?.className).toContain("btn-danger");
    await press(named("Delete Product"));
    expect(answers).toEqual([true]);
    expect(state()).toBe("gone");
    expect(dialog()).toBeNull();
  });

  it("changes nothing on Cancel, on the corner ×, on Escape and on the backdrop", async () => {
    await open();
    await press(named("Cancel"));
    await open();
    await press(container.querySelector('button[aria-label="Close"]'));
    await open();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    await open();
    await act(async () => {
      const overlay = container.querySelector(".admin-dialog-overlay")!;
      overlay.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      overlay.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(answers).toEqual([false, false, false, false]);
    expect(state()).toBe("here");
    expect(dialog()).toBeNull();
  });

  it("stays open when a press starts inside the box and is let go on the dark area", async () => {
    await open();
    await act(async () => {
      const overlay = container.querySelector(".admin-dialog-overlay")!;
      container.querySelector(".admin-dialog")!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      overlay.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(answers).toEqual([]);
    expect(dialog()).not.toBeNull();
  });

  it("starts on Cancel, keeps Tab inside, and gives focus back to the opener", async () => {
    await open();
    expect(document.activeElement).toBe(named("Cancel"));
    const go = named("Delete Product")!;
    go.focus();
    await act(async () => {
      dialog()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    });
    expect(dialog()!.contains(document.activeElement)).toBe(true);
    await press(named("Cancel"));
    expect(document.activeElement).toBe(container.querySelector("#opener"));
  });

  it("keeps Tab and Shift+Tab inside when focus has dropped to the page body", async () => {
    await open();
    (document.activeElement as HTMLElement).blur();
    expect(document.activeElement).toBe(document.body);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
    });
    expect(dialog()!.contains(document.activeElement)).toBe(true);

    (document.activeElement as HTMLElement).blur();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true }));
    });
    expect(document.activeElement).toBe(named("Delete Product"));
  });
});
