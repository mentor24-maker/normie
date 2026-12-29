import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Alphire UX base values in Normie's admin (NO-16).
 *
 * `app/styles/14-alphire-admin.css` sets every base-value name under the admin
 * frame's class. Two groups:
 * - shared (text sizes, line heights, spacing, control and field sizes): the
 *   same as alphire-ux's `css/tokens.css`. GitHub's check cannot read the
 *   private alphire-ux repository, so this test holds the commit they came
 *   from, a SHA-256 fingerprint of them, and each value;
 * - look (colours, the font, the corners): Normie's own. The test only checks
 *   that every name has a value and that text on its background is readable.
 * To take newer shared values, see docs/ALPHIRE_UX.md.
 */
const COPIED_FROM = {
  commit: "645b647abfc026788b9220ad39cb2d42da56ae8b",
  sha256: "b5d72f1ffe20810451225d4c0b723a5ad28a6ef31629f9b9d38c1679c1b67948"
};

const FRAME_CLASS = ".alphire-admin";

const SHARED_TOKENS: Record<string, string> = {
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
  "--space-1": "4px",
  "--space-2": "6px",
  "--space-3": "8px",
  "--space-4": "12px",
  "--space-5": "16px",
  "--space-6": "24px",
  "--space-7": "32px",
  "--space-8": "48px",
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

const LOOK_TOKENS = [
  "--font-sans",
  "--ink-primary",
  "--ink-secondary",
  "--ink-muted",
  "--ink-warning",
  "--ink-error",
  "--link-ink",
  "--border-strong",
  "--border-black",
  "--bg-page",
  "--bg-surface",
  "--bg-input",
  "--bg-hover",
  "--status-ok",
  "--status-ok-bg",
  "--status-ok-ink",
  "--status-warn",
  "--status-warn-bg",
  "--status-warn-ink",
  "--focus-ring-color",
  "--tab-selected",
  "--mark-bg",
  "--btn-text",
  "--btn-green",
  "--btn-green-hover",
  "--btn-green-disabled",
  "--btn-blue",
  "--btn-blue-hover",
  "--btn-blue-disabled",
  "--btn-danger-flat",
  "--btn-danger-flat-hover",
  "--btn-danger-flat-disabled",
  "--btn-secondary-bg",
  "--btn-secondary-ink",
  "--btn-secondary-border",
  "--btn-secondary-hover-bg",
  "--btn-secondary-hover-border",
  "--btn-secondary-disabled-ink",
  "--btn-secondary-disabled-border",
  "--message-success",
  "--message-error",
  "--message-info",
  "--table-head-bg",
  "--table-head-ink",
  "--table-selected-bg",
  "--table-selected-hover-bg",
  "--table-filter-bg",
  "--table-filter-ink",
  "--radius-sm",
  "--radius-input",
  "--radius-btn",
  "--radius-container",
  "--radius-pill"
];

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
  it("holds every shared value, each with the recorded value", () => {
    const found = declaredTokens(tokenBlock());
    const wrong = Object.entries(SHARED_TOKENS)
      .filter(([name, value]) => found[name] !== value)
      .map(([name, value]) => `${name}: expected "${value}", found "${found[name] ?? "(missing)"}"`);
    expect(wrong, `Alphire UX shared values changed in app/styles/14-alphire-admin.css:\n${wrong.join("\n")}`).toEqual([]);
  });

  it("matches the recorded alphire-ux fingerprint for the shared values", () => {
    const found = declaredTokens(tokenBlock());
    const lines = Object.keys(SHARED_TOKENS)
      .map((name) => `${name}: ${found[name]};\n`)
      .sort();
    const sha256 = createHash("sha256").update(lines.join("")).digest("hex");
    expect(sha256, `Shared values differ from alphire-ux commit ${COPIED_FROM.commit}`).toBe(COPIED_FROM.sha256);
  });

  it("gives every look name a value, and has no name outside the two groups", () => {
    const found = declaredTokens(tokenBlock());
    const missing = LOOK_TOKENS.filter((name) => !found[name]);
    expect(missing, `Look values with no value: ${missing.join(", ")}`).toEqual([]);
    const extra = Object.keys(found).filter((name) => !(name in SHARED_TOKENS) && !LOOK_TOKENS.includes(name));
    expect(extra, `Names in neither group: ${extra.join(", ")}`).toEqual([]);
  });

  it("keeps text readable on its background (4.5 to 1)", () => {
    const found = declaredTokens(tokenBlock());
    const resolve = (value: string, depth = 0): string => {
      const ref = /^var\((--[a-z0-9-]+)\)$/.exec(value.trim());
      if (!ref || depth > 5) return value.trim().toLowerCase();
      return resolve(found[ref[1]] ?? "", depth + 1);
    };
    const channel = (hex: string, at: number): number => {
      const v = parseInt(hex.slice(at, at + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    const luminance = (hex: string): number => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
    const ratio = (ink: string, background: string): number => {
      const [light, dark] = [luminance(resolve(ink)), luminance(resolve(background))].sort((x, y) => y - x);
      return (light + 0.05) / (dark + 0.05);
    };
    const surfaces = ["--bg-page", "--bg-surface", "--bg-input", "--bg-hover"];
    const pairs: Array<[string, string]> = [
      ...["--ink-primary", "--ink-secondary", "--ink-muted", "--ink-warning", "--ink-error", "--link-ink", "--tab-selected", "--message-success", "--message-error", "--message-info", "--btn-secondary-ink"].flatMap(
        (ink): Array<[string, string]> => surfaces.map((surface) => [ink, surface])
      ),
      ["--btn-text", "--btn-green"],
      ["--btn-text", "--btn-green-hover"],
      ["--btn-text", "--btn-blue"],
      ["--btn-text", "--btn-blue-hover"],
      ["--btn-text", "--btn-danger-flat"],
      ["--btn-text", "--btn-danger-flat-hover"],
      ["--btn-secondary-ink", "--btn-secondary-hover-bg"],
      ["--status-ok-ink", "--status-ok-bg"],
      ["--status-warn-ink", "--status-warn-bg"],
      ["--table-head-ink", "--table-head-bg"],
      ["--table-filter-ink", "--table-filter-bg"],
      ["--ink-primary", "--mark-bg"]
    ];
    const weak = pairs
      .map(([ink, background]) => ({ ink, background, value: ratio(found[ink], found[background]) }))
      .filter((pair) => !(pair.value >= 4.5))
      .map((pair) => `${pair.ink} on ${pair.background}: ${pair.value.toFixed(2)} to 1`);
    expect(weak, `Text below 4.5 to 1:\n${weak.join("\n")}`).toEqual([]);
  });

  it("draws every border dark enough to see (4.5 to 1) and never brings back --border-light", () => {
    const found = declaredTokens(tokenBlock());
    const resolve = (value: string, depth = 0): string => {
      const ref = /^var\((--[a-z0-9-]+)\)$/.exec(value.trim());
      if (!ref || depth > 5) return value.trim().toLowerCase();
      return resolve(found[ref[1]] ?? "", depth + 1);
    };
    const channel = (hex: string, at: number): number => {
      const v = parseInt(hex.slice(at, at + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    const luminance = (hex: string): number => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
    const ratio = (a: string, b: string): number => {
      const [light, dark] = [luminance(resolve(a)), luminance(resolve(b))].sort((x, y) => y - x);
      return (light + 0.05) / (dark + 0.05);
    };
    expect(css.replace(/\/\*[\s\S]*?\*\//g, ""), "--border-light is gone (2.7)").not.toMatch(/--border-light/);
    const surfaces = ["--bg-page", "--bg-surface", "--bg-input", "--bg-hover"];
    const borders = ["--border-strong", "--btn-secondary-border", "--btn-secondary-hover-border", "--btn-secondary-disabled-border"];
    const weak = borders.flatMap((border) =>
      surfaces
        .map((surface) => ({ border, surface, value: ratio(found[border], found[surface]) }))
        .filter((pair) => !(pair.value >= 4.5))
        .map((pair) => `${pair.border} on ${pair.surface}: ${pair.value.toFixed(2)} to 1`)
    );
    expect(weak, `Borders below 4.5 to 1:\n${weak.join("\n")}`).toEqual([]);
    expect(found["--btn-secondary-disabled-border"]).toBe("var(--border-strong)");
    expect(found["--btn-secondary-hover-border"]).toBe("var(--ink-primary)");
  });

  it("gives the older admin classes a dark border under the frame (2.7)", () => {
    const older = [
      ".admin-shell:not(:has(> .alphire-admin-builder))", ".admin-login-card", ".admin-polls-metric-card", ".admin-polls-filter-bar", ".admin-poll-upload-pod",
      ".admin-poll-editor-deep-dive", ".admin-poll-pod-tab", ".admin-poll-pod-section", ".admin-survey-question-card",
      ".admin-product-thumb-button", ".admin-game-tile", ".admin-game-tile.is-active", ".admin-game-drag-handle",
      ".admin-blog-settings-group", ".admin-blog-rainbow-button", ".admin-blog-taxonomy-row", ".admin-blog-taxonomy-toolbar",
      ".blog-rich-text-shell", ".blog-rich-text-toolbar", ".blog-rich-text-toolbar button", ".admin-blog-fieldset", ".admin-blog-seo-panel",
      ".admin-gallery-detail-modal", ".admin-gallery-detail-preview", ".admin-gallery-filters-module", ".gallery-upload-card",
      ".admin-blog-paint-modal", ".admin-blog-paint-preview",
      ".alphire-admin-forms .builder-product-editor:not(.admin-game-reward-editor):not(.admin-game-level-event-editor)",
      ".alphire-admin-forms .builder-gallery-card", ".alphire-admin-forms .builder-gallery-empty",
      ".admin-gallery-associate-option", ".admin-gallery-associate-option:hover:not(:disabled)",
      ".admin-gallery-associate-option:focus-visible:not(:disabled)", ".admin-gallery-associate-option.is-selected:not(:disabled)",
      ".admin-game-reward-style-column .admin-game-reward-disc-live-preview", ".admin-poll-upload-pod .personality-import-diagnostics", ".admin-poll-upload-pod .starcaster-import-diagnostics",
      ".admin-gallery-filters-module.is-bulk-edit"
    ];
    const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const rules = [...stripped.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
      selectors: m[1].split(",").map((s) => s.trim().replace(/\s+/g, " ")),
      body: m[2]
    }));
    const dark = /border(?:-top|-bottom|-left|-right)?(?:-color)?:[^;]*var\(--(?:border-strong|ink-primary|message-success)\)/;
    const missing = older.filter(
      (name) => !rules.some((rule) => rule.selectors.includes(`.alphire-admin ${name}`) && dark.test(rule.body))
    );
    expect(missing, `No dark border under .alphire-admin for:\n${missing.join("\n")}`).toEqual([]);
    expect(stripped, "the builder's own page card keeps its look").not.toMatch(/\.alphire-admin \.admin-shell,/);
    expect(stripped, "the shared crash card (app/error.tsx) is drawn outside the frame").not.toMatch(/\.incident-card/);
    expect(stripped, "the builder's Reminder card keeps its look").not.toMatch(/admin-game-reminder-criterion-card/);
  });

  it("sets the values under the frame class, never in :root", () => {
    expect(tokenBlock()).toMatch(/^\.alphire-admin \{/m);
    expect(css.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/:root/);
  });

  it("starts every rule with the frame class", () => {
    const text = ownRules()
      .replace(/\{[^{}]*\}/g, "\u0000")
      .replace(/@container[^{]*\{/g, "")
      .replace(/\}/g, "")
      .replace(/\u0000/g, "{}");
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
    expect(ownRules().replace(/@container \(max-width: \d+px\)/g, "")).not.toMatch(/@/);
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

/**
 * Every admin button takes a kind (Alphire UX 3.1, NO-17): `btn` plus nothing
 * (secondary), `btn-primary`, `btn-save` or `btn-danger`. A control that draws
 * itself by a rule of its own is listed here by its class, with its reason
 * (3.11), in the pull request that adds it. The page builder's buttons are not
 * part of this check.
 */
const OWN_RULES: Record<string, string> = {
  "admin-table-sort-button": "a table heading's sort button (8.7)",
  "admin-game-tile": "a tile that switches the Game screen's section, drawn as a tab",
  "admin-blog-taxonomy-display": "a name that opens its row for editing, drawn as text",
  "admin-blog-rainbow-button": "a colour swatch on the paint picker",
  "admin-gallery-file-name-button": "a file name that opens its detail, drawn as a link",
  "admin-gallery-associate-option": "a poll in the Gallery's pick list, drawn as a list row",
  "admin-product-thumb-button": "a product picture that opens the full image",
  "admin-message-strip-close": "the × on a message, drawn as text on the message's own colour (7.1)"
};

type FoundButton = { file: string; line: number; tag: string; classes: string };

function adminFiles(): string[] {
  const components = path.join(ROOT, "components");
  const own = readdirSync(components)
    // admin-legacy-reminders-import-panel.tsx is shown only inside the page builder, so it keeps the builder's buttons
    .filter(
      (name) =>
        /^admin-.*\.tsx$/.test(name) &&
        name !== "admin-builder-editor.tsx" &&
        name !== "admin-legacy-reminders-import-panel.tsx"
    )
    .map((name) => `components/${name}`);
  const game = readdirSync(path.join(components, "admin-game"))
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => `components/admin-game/${name}`);
  const shared = [
    "components/csv-import-form.tsx",
    "components/personality-csv-import-form.tsx",
    "components/gallery-media-filter-bar.tsx",
    "components/gallery-media-card-metadata.tsx",
    "components/gallery-media-detail-modal.tsx",
    "components/gallery-poll-associate-menu.tsx",
    "components/gallery-poll-create-panel.tsx",
    "components/poll-related-picker-modal.tsx"
  ];
  return [...own, ...game, ...shared];
}

function classNameOf(tag: string): string {
  const at = tag.indexOf("className=");
  if (at < 0) return "";
  const rest = tag.slice(at + "className=".length);
  if (rest.startsWith('"')) return rest.slice(1, rest.indexOf('"', 1));
  let depth = 0;
  for (let index = 0; index < rest.length; index += 1) {
    if (rest[index] === "{") depth += 1;
    if (rest[index] === "}") depth -= 1;
    if (depth === 0) return rest.slice(1, index);
  }
  return "";
}

function buttonsIn(file: string): FoundButton[] {
  const source = readFileSync(path.join(ROOT, file), "utf8");
  const found: FoundButton[] = [];
  for (const match of source.matchAll(/<button\b/g)) {
    const start = match.index ?? 0;
    let depth = 0;
    let quote: string | null = null;
    let end = -1;
    for (let at = start + 7; at < source.length; at += 1) {
      const char = source[at];
      if (quote) {
        if (char === quote && source[at - 1] !== "\\") quote = null;
      } else if (depth > 0 && (char === '"' || char === "'" || char === "`")) {
        quote = char;
      } else if (char === "{") {
        depth += 1;
      } else if (char === "}") {
        depth -= 1;
      } else if (char === ">" && depth === 0 && source[at - 1] !== "=") {
        end = at;
        break;
      }
    }
    const tag = source.slice(start, end + 1);
    const classes = classNameOf(tag);
    found.push({ file, line: source.slice(0, start).split("\n").length, tag, classes });
  }
  return found;
}

describe("the admin's buttons", () => {
  const buttons = adminFiles().flatMap(buttonsIn);

  it("finds the admin's buttons", () => {
    expect(buttons.length).toBeGreaterThan(100);
  });

  it("gives every admin button a kind, or lists its own rule", () => {
    const without = buttons
      .filter(({ classes }) => !/(^|[\s`"])btn(?=[\s`"$]|$)/.test(classes))
      .filter(({ classes }) => !Object.keys(OWN_RULES).some((name) => classes.includes(name)))
      .map(({ file, line, classes }) => `${file}:${line} (${classes || "no class"})`);
    expect(without, `Admin buttons with no kind:\n${without.join("\n")}`).toEqual([]);
  });

  it("names every icon-only button", () => {
    const unnamed = buttons
      .filter(({ classes }) => classes.includes("btn-icon"))
      .filter(({ tag }) => !tag.includes("aria-label"))
      .map(({ file, line }) => `${file}:${line}`);
    expect(unnamed, `Icon buttons with no aria-label:\n${unnamed.join("\n")}`).toEqual([]);
  });

  it("uses no kind other than the four", () => {
    const odd = buttons
      .flatMap(({ file, line, classes }) =>
        [...classes.matchAll(/\bbtn-([a-z]+)/g)]
          .map((match) => match[1])
          .filter((name) => !["primary", "save", "danger", "sm", "icon"].includes(name))
          .map((name) => `${file}:${line} btn-${name}`)
      );
    expect(odd).toEqual([]);
  });

  it("keeps the old button classes out of the pieces only the admin shows", () => {
    const old = buttons
      .filter(({ file }) => !/csv-import-form|gallery-media-filter-bar|gallery-poll-associate-menu|admin-import-diagnostics/.test(file))
      .filter(({ classes }) => /secondary-button|submit-button|danger-button|polls-icon-button/.test(classes))
      .map(({ file, line }) => `${file}:${line}`);
    expect(old).toEqual([]);
  });
});

/**
 * Every box on the content screens has a permanent label (Alphire UX 6.1,
 * NO-18): it sits inside a `<label>`, or carries an `aria-label` or an `id`
 * that a `<label for>` names. Every admin screen is covered (NO-19).
 */
const FORM_FILES = [
  "components/admin-polls-manager.tsx",
  "components/admin-poll-editor-form.tsx",
  "components/admin-poll-settings-form.tsx",
  "components/admin-poll-pod-editor.tsx",
  "components/admin-poll-deep-dive-editor.tsx",
  "components/admin-poll-repair-panel.tsx",
  "components/admin-poll-response-purge-panel.tsx",
  "components/admin-survey-interstitial-fields.tsx",
  "components/admin-import-diagnostics.tsx",
  "components/admin-blog-workspace.tsx",
  "components/admin-blog-post-editor.tsx",
  "components/admin-blog-taxonomy-list.tsx",
  "components/admin-gallery-workspace.tsx",
  "components/admin-shop-workspace.tsx",
  "components/csv-import-form.tsx",
  "components/personality-csv-import-form.tsx",
  "components/gallery-media-filter-bar.tsx",
  "components/admin-game-workspace.tsx",
  "components/admin-game/interstitial-editor.tsx",
  "components/admin-game/interstitials-section.tsx",
  "components/admin-game/level-editors.tsx",
  "components/admin-game/level-event-editor.tsx",
  "components/admin-game/level-up-section.tsx",
  "components/admin-game/levels-section.tsx",
  "components/admin-game/redemptions-section.tsx",
  "components/admin-game/reward-editor.tsx",
  "components/admin-game/scoring-rule-editor.tsx",
  "components/admin-game/scoring-section.tsx",
  "components/admin-users-workspace.tsx",
  "components/admin-crypto-holders-workspace.tsx",
  "components/admin-login-screen.tsx",
  "components/reminder-criteria-editor.tsx"
];

type FoundBox = { file: string; line: number; tag: string; labelled: boolean };

function boxesIn(file: string): FoundBox[] {
  const source = readFileSync(path.join(ROOT, file), "utf8");
  const found: FoundBox[] = [];
  for (const match of source.matchAll(/<(input|select|textarea)\b/g)) {
    const start = match.index ?? 0;
    let depth = 0;
    let quote: string | null = null;
    let end = -1;
    for (let at = start + 1; at < source.length; at += 1) {
      const char = source[at];
      if (quote) {
        if (char === quote && source[at - 1] !== "\\") quote = null;
      } else if (depth > 0 && (char === '"' || char === "'" || char === "`")) {
        quote = char;
      } else if (char === "{") {
        depth += 1;
      } else if (char === "}") {
        depth -= 1;
      } else if (char === ">" && depth === 0 && source[at - 1] !== "=") {
        end = at;
        break;
      }
    }
    const tag = source.slice(start, end + 1);
    const before = source.slice(0, start);
    const insideLabel = before.lastIndexOf("<label") > before.lastIndexOf("</label>");
    const named = /aria-label(?:ledby)?=|\bid=/.test(tag);
    if (/type="hidden"/.test(tag)) continue;
    found.push({ file, line: before.split("\n").length, tag, labelled: insideLabel || named });
  }
  return found;
}

describe("the admin's forms", () => {
  const boxes = FORM_FILES.flatMap(boxesIn);

  it("finds the boxes on the content screens", () => {
    expect(boxes.length).toBeGreaterThan(100);
  });

  it("gives every box a permanent label (6.1)", () => {
    const bare = boxes.filter(({ labelled }) => !labelled).map(({ file, line }) => `${file}:${line}`);
    expect(bare, `Boxes with no label:\n${bare.join("\n")}`).toEqual([]);
  });

  it("lets every filter be cleared (6.9)", () => {
    for (const file of [
      "components/admin-polls-manager.tsx",
      "components/admin-blog-workspace.tsx",
      "components/admin-shop-workspace.tsx",
      "components/admin-users-workspace.tsx",
      "components/admin-game/levels-section.tsx",
      "components/admin-game/scoring-section.tsx",
      "components/admin-game/level-up-section.tsx",
      "components/admin-game/redemptions-section.tsx",
      "components/gallery-media-filter-bar.tsx"
    ]) {
      const source = readFileSync(path.join(ROOT, file), "utf8");
      expect(source, `${file} has a filter and no Clear button`).toMatch(/>\s*Clear\s*<|<AdminFilterBar/);
    }
  });
  it("keeps every filter bar on one row, with a Filters panel when it is too narrow (8.10)", () => {
    const bar = readFileSync(path.join(ROOT, "components/admin-filter-bar.tsx"), "utf8");
    expect(bar).toMatch(/>\s*Clear\s*</);
    expect(bar).toContain("Filters (");
    expect(bar).toContain("canClear");
    const gallery = readFileSync(path.join(ROOT, "components/gallery-media-filter-bar.tsx"), "utf8");
    expect(gallery, "Gallery Clear must stay on for a file selection and NOT boxes").toMatch(/canClear = [^;]*selectedCount > 0/);
    const css = readFileSync(path.join(ROOT, "app/styles/14-alphire-admin.css"), "utf8");
    expect(css).toMatch(/\.alphire-filter-bar \{[^}]*flex-wrap: nowrap/);
    expect(css).toContain("@container (max-width");
    expect(css).not.toContain("@container (max-width: 1500px)");
    expect(css, "Search's 16-character minimum must use the box's own font and padding").toMatch(/min-width: calc\(16ch \+ 2 \* var\(--search-pad\)/);
    expect(css).toMatch(/\.admin-gallery-filter-poll-toggle \{[^}]*width: auto/);
    expect(css).toMatch(/input\[type="checkbox"\][^{}]*\{[^}]*width: auto/);
    for (const file of [
      "components/admin-polls-manager.tsx",
      "components/admin-blog-workspace.tsx",
      "components/admin-shop-workspace.tsx",
      "components/admin-users-workspace.tsx",
      "components/admin-game/levels-section.tsx",
      "components/admin-game/scoring-section.tsx",
      "components/admin-game/level-up-section.tsx",
      "components/admin-game/redemptions-section.tsx"
    ]) {
      const source = readFileSync(path.join(ROOT, file), "utf8");
      expect(source, `${file} draws its own filter bar`).not.toMatch(/<div className="[^"]*filter-bar/);
      expect(source, `${file} has no filter bar from the shared one`).toContain("<AdminFilterBar");
    }
  });
  it("turns the form rules on for every admin screen except the builder", () => {
    const css = readFileSync(path.join(ROOT, "app/styles/14-alphire-admin.css"), "utf8");
    const forms = css.slice(css.indexOf("/* Forms (Alphire UX 6)"));
    expect(forms).not.toMatch(/\.alphire-admin-screen:not\(\.alphire-admin-builder\)/);
    const screen = readFileSync(path.join(ROOT, "components/admin-screen.tsx"), "utf8");
    for (const route of ["/admin/polls", "/admin/blog", "/admin/gallery", "/admin/shop", "/admin/game", "/admin/users", "/admin/team", "/admin/crypto"]) {
      expect(screen).toContain(`"${route}"`);
    }
    expect(screen).not.toContain('"/admin/builder", "');
    const login = readFileSync(path.join(ROOT, "components/admin-login-screen.tsx"), "utf8");
    expect(login).toContain("alphire-admin-screen alphire-admin-forms");
  });

  it("keeps the compact Blog Settings boxes and help lines out of the label-beside rule", () => {
    const css = readFileSync(path.join(ROOT, "app/styles/14-alphire-admin.css"), "utf8");
    const beside = css.split("\n").filter((line) => line.includes(".field:has(> select)"));
    expect(beside.length).toBeGreaterThan(0);
    for (const line of beside) {
      expect(line).toContain(":not(.admin-blog-compact-field)");
      expect(line).toContain(":not(:has(> p))");
    }
  });

  it("keeps the blue border on the Gallery lists that bulk edit will change", () => {
    const css = readFileSync(path.join(ROOT, "app/styles/14-alphire-admin.css"), "utf8");
    expect(css).toMatch(/is-bulk-target select[^{]*\{\s*border-color:/);
  });

  it("keeps the Quality list colours, and puts a label above a box when the window is narrow", () => {
    const css = readFileSync(path.join(ROOT, "app/styles/14-alphire-admin.css"), "utf8");
    expect(css).toContain("select:not(.polls-quality-select)");
    expect(css).toMatch(/\.field:has\(> select\)[^{]*\{\s*display: flex;\s*flex-wrap: wrap;/);
    expect(css).toContain("minmax(min(100%, var(--field-w-short)), 1fr)");
    const beside = css.split("\n").filter((line) => line.includes(".field:has(> select)"));
    for (const line of beside) expect(line).toContain(":not(.admin-blog-editor-sidebar .field)");
  });
});
