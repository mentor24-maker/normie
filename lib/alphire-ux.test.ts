import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Alphire UX base values in Normie's admin (NO-16).
 *
 * `app/styles/14-alphire-admin.css` holds a copy of alphire-ux's
 * `css/tokens.css` under the admin frame's class instead of `:root`, followed
 * by the frame's own rules. GitHub's check cannot read the private alphire-ux
 * repository, so this test holds the commit the copy came from, the file's
 * SHA-256 fingerprint, and every value, and compares with those. To take newer
 * values, see docs/ALPHIRE_UX.md.
 */
const COPIED_FROM = {
  commit: "d03515eb1773cc85c1942c10d14fb812ac00572a",
  sha256: "ba03af6dc9ce4d5cd0ac2169c71eabcc2b1a55e44ed0b6a65418ca13b056be3b"
};

const FRAME_CLASS = ".alphire-admin";

const EXPECTED_TOKENS: Record<string, string> = {
  "--font-sans": "-apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, Helvetica, Arial, sans-serif",
  "--font-mono": "ui-monospace, Menlo, monospace",
  "--text-xs": "0.75rem",
  "--text-sm": "0.82rem",
  "--text-base": "0.9rem",
  "--text-md": "1rem",
  "--text-lg": "1.1rem",
  "--text-xl": "1.25rem",
  "--text-2xl": "1.5rem",
  "--text-3xl": "2rem",
  "--text-4xl": "2.875rem",
  "--text-code": "0.9em",
  "--page-title-size": "var(--text-2xl)",
  "--page-desc-size": "var(--text-sm)",
  "--leading-tight": "1.25",
  "--leading-normal": "1.5",
  "--ink-primary": "#000000",
  "--ink-secondary": "#475569",
  "--ink-muted": "#5f6e85",
  "--ink-warning": "#b45309",
  "--ink-error": "var(--btn-danger-flat)",
  "--link-ink": "#0066cc",
  "--border-light": "#e2e8f0",
  "--border-strong": "#cbd5e1",
  "--border-black": "#000000",
  "--bg-page": "#ffffff",
  "--bg-surface": "#ffffff",
  "--bg-input": "#f7f9fc",
  "--bg-hover": "#f1f5f9",
  "--status-ok": "#16a34a",
  "--status-ok-bg": "#dcfce7",
  "--status-ok-ink": "#15803d",
  "--status-warn": "#d97706",
  "--status-warn-bg": "#fef3c7",
  "--status-warn-ink": "var(--ink-warning)",
  "--focus-ring-color": "#2563eb",
  "--tab-selected": "#0a74bd",
  "--mark-bg": "#fff3b0",
  "--btn-text": "#ffffff",
  "--btn-green": "#00cc00",
  "--btn-green-hover": "#00a300",
  "--btn-green-disabled": "#aaccaa",
  "--btn-blue": "#0000cc",
  "--btn-blue-hover": "#0000a3",
  "--btn-blue-disabled": "#aaaacc",
  "--btn-danger-flat": "#cc0000",
  "--btn-danger-flat-hover": "#a30000",
  "--btn-danger-flat-disabled": "#ccaaaa",
  "--btn-secondary-bg": "var(--bg-surface)",
  "--btn-secondary-ink": "var(--ink-primary)",
  "--btn-secondary-border": "var(--border-strong)",
  "--btn-secondary-hover-bg": "var(--bg-hover)",
  "--btn-secondary-hover-border": "var(--ink-secondary)",
  "--btn-secondary-disabled-ink": "#94a3b8",
  "--btn-secondary-disabled-border": "var(--border-light)",
  "--message-success": "#2f855a",
  "--message-error": "#c53030",
  "--message-info": "#1a73e8",
  "--table-head-bg": "#000000",
  "--table-head-ink": "#ffffff",
  "--table-filter-bg": "#b8e0ff",
  "--table-filter-ink": "#0b3d7a",
  "--space-1": "4px",
  "--space-2": "6px",
  "--space-3": "8px",
  "--space-4": "12px",
  "--space-5": "16px",
  "--space-6": "24px",
  "--space-7": "32px",
  "--space-8": "48px",
  "--radius-sm": "4px",
  "--radius-input": "8px",
  "--radius-btn": "10px",
  "--radius-container": "20px",
  "--radius-pill": "999px",
  "--btn-height": "32px",
  "--btn-height-sm": "24px",
  "--btn-pad-x": "0.875rem",
  "--btn-pad-x-sm": "0.625rem",
  "--icon-btn-size": "var(--btn-height)",
  "--icon-btn-size-sm": "var(--btn-height-sm)",
  "--field-w-number": "calc(6ch + 2rem)",
  "--field-w-short": "calc(24ch + 2rem)",
  "--field-w-long": "calc(48ch + 2rem)",
  "--field-pad-y": "calc(0.55rem - 2px)",
  "--field-pad-x": "0.75rem",
  "--field-label-min": "140px",
  "--field-label-max": "16rem",
  "--table-head-pad-y": "calc(0.65rem - 2px)",
  "--table-row-pad-y": "0.5rem",
  "--table-cell-pad-x": "0.85rem"
};

const ROOT = path.resolve(__dirname, "..");
const css = readFileSync(path.join(ROOT, "app", "styles", "14-alphire-admin.css"), "utf8");

const BEGIN = "/* alphire-ux tokens: begin */\n";
const END = "/* alphire-ux tokens: end */";

function tokenBlock(): string {
  const start = css.indexOf(BEGIN);
  const end = css.indexOf(END);
  expect(start, "the begin marker is missing").toBeGreaterThan(-1);
  expect(end, "the end marker is missing").toBeGreaterThan(start);
  return css.slice(start + BEGIN.length, end);
}

function ownRules(): string {
  const start = css.indexOf(BEGIN);
  const end = css.indexOf(END) + END.length;
  return (css.slice(0, start) + css.slice(end)).replace(/\/\*[\s\S]*?\*\//g, "");
}

function declaredTokens(block: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const match of block.matchAll(/^\s*(--[a-z0-9-]+):\s*(.+?);\s*$/gm)) {
    found[match[1]] = match[2];
  }
  return found;
}

describe("Alphire UX base values in the admin", () => {
  it("holds every value, each with the recorded value", () => {
    const found = declaredTokens(tokenBlock());
    const wrong = Object.entries(EXPECTED_TOKENS)
      .filter(([name, value]) => found[name] !== value)
      .map(([name, value]) => `${name}: expected "${value}", found "${found[name] ?? "(missing)"}"`);
    expect(wrong, `Alphire UX values changed in app/styles/14-alphire-admin.css:\n${wrong.join("\n")}`).toEqual([]);
    const extra = Object.keys(found).filter((name) => !(name in EXPECTED_TOKENS));
    expect(extra, `Values the recorded copy does not have: ${extra.join(", ")}`).toEqual([]);
  });

  it("matches the recorded alphire-ux file byte for byte, apart from the frame class", () => {
    const original = tokenBlock().replace(/^\.alphire-admin \{/m, ":root {");
    const sha256 = createHash("sha256").update(original).digest("hex");
    expect(sha256, `Copy differs from alphire-ux commit ${COPIED_FROM.commit}`).toBe(COPIED_FROM.sha256);
  });

  it("sets the values under the frame class, never in :root", () => {
    expect(tokenBlock()).toMatch(/^\.alphire-admin \{/m);
    expect(css.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/:root/);
  });

  it("starts every rule with the frame class", () => {
    const text = ownRules().replace(/\{[^{}]*\}/g, "{}");
    const selectors = text
      .split("{}")
      .map((chunk) => chunk.trim())
      .filter(Boolean)
      .flatMap((chunk) => chunk.split(","))
      .map((selector) => selector.trim());
    expect(selectors.length).toBeGreaterThan(10);
    const outside = selectors.filter((selector) => !selector.startsWith(FRAME_CLASS));
    expect(outside, `Rules that do not start with ${FRAME_CLASS}: ${outside.join(" | ")}`).toEqual([]);
    expect(tokenBlock()).not.toMatch(/@media|@import/);
    expect(ownRules()).not.toMatch(/@/);
  });

  it("writes no colour, font size, corner or gap of its own outside the values", () => {
    const rules = ownRules();
    const literals = [
      ...rules.matchAll(/#[0-9a-fA-F]{3,8}\b/g),
      ...rules.matchAll(/\brgba?\(/g),
      ...rules.matchAll(/(?:font-size|border-radius|gap|padding[a-z-]*|margin[a-z-]*)\s*:\s*[^;]*\b\d+(?:\.\d+)?(?:px|rem|em)\b/g)
    ].map((match) => match[0]);
    expect(literals, `Written out instead of a value: ${literals.join(" | ")}`).toEqual([]);
  });

  it("is imported last by globals.css", () => {
    const imports = [...readFileSync(path.join(ROOT, "app", "globals.css"), "utf8").matchAll(/@import "\.\/styles\/([^"]+)";/g)].map(
      (match) => match[1]
    );
    expect(imports[imports.length - 1]).toBe("14-alphire-admin.css");
  });
});

describe("the admin frame", () => {
  const read = (file: string): string => readFileSync(path.join(ROOT, file), "utf8");

  it("carries the frame class and no eyebrow or control-room title", () => {
    const layout = read("app/admin/(protected)/layout.tsx");
    expect(layout).toContain("alphire-admin");
    expect(layout).not.toContain("page-eyebrow");
    expect(layout).not.toContain("Normie Control Room");
    expect(layout).toContain('href="https://normie.one"');
  });

  it("links the ten screens and Log Out", () => {
    const nav = read("components/admin-nav.tsx");
    for (const label of ["Home", "Polls", "Builder", "Gallery", "Shop", "Game", "Blog", "Crypto", "Users", "Team"]) {
      expect(nav).toContain(`label: "${label}"`);
    }
    expect(read("components/admin-logout-button.tsx")).toContain("Log Out");
  });

  it("gives every admin screen a title row with its own h1", () => {
    const screens = [
      "app/admin/(protected)/dashboard/page.tsx",
      "components/admin-polls-manager.tsx",
      "components/admin-builder-editor.tsx",
      "components/admin-gallery-workspace.tsx",
      "components/admin-shop-workspace.tsx",
      "components/admin-game-workspace.tsx",
      "components/admin-blog-workspace.tsx",
      "components/admin-crypto-holders-workspace.tsx",
      "components/admin-users-workspace.tsx",
      "components/admin-login-screen.tsx"
    ];
    for (const file of screens) {
      expect(read(file), `${file} has no h1`).toMatch(/<h1 className="alphire-admin-title"/);
    }
  });
});
