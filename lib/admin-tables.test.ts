import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { planRowScroll } from "../components/admin-game/use-keep-row-in-view";

const ROOT = path.resolve(__dirname, "..");
const read = (file: string): string => readFileSync(path.join(ROOT, file), "utf8");

const SMALL_WORDS = new Set(["a", "an", "the", "and", "but", "or", "for", "nor", "on", "at", "to", "from", "by", "of", "in", "with", "as"]);

/** Short words with no sentence marks: a label, button, column heading or icon name, not running text. */
function looksLikeALabel(text: string): boolean {
  const trimmed = text.trim();
  return (
    trimmed.length > 0 &&
    trimmed.length <= 48 &&
    trimmed.split(/\s+/).length <= 6 &&
    /^[A-Za-z][A-Za-z0-9 '&\-–/+()]*$/.test(trimmed) &&
    !/[.:;!?]$/.test(trimmed)
  );
}

/** Every word but a short article, conjunction or preposition starts with a capital; the first and last always do. */
function titleCaseProblems(text: string): string[] {
  const words = text.trim().split(/\s+/);
  const problems: string[] = [];
  words.forEach((word, index) => {
    if (/^\((px|rem)\)$/.test(word)) {
      return;
    }
    const edge = index === 0 || index === words.length - 1;
    const bare = word.replace(/^[^A-Za-z0-9]+/, "");
    for (const part of bare.split("-")) {
      if (!/^[a-z]/.test(part)) {
        continue;
      }
      if (SMALL_WORDS.has(part) && !edge) {
        continue;
      }
      problems.push(`"${part}" should start with a capital`);
    }
  });
  return problems;
}

/** Every admin table that sorts, and the file that draws it (Alphire UX 8.7). */
const SORTING_TABLES: Record<string, number> = {
  "components/admin-polls-manager.tsx": 1,
  "components/admin-blog-workspace.tsx": 1,
  "components/admin-shop-workspace.tsx": 1,
  "components/admin-users-workspace.tsx": 1,
  "components/admin-crypto-holders-workspace.tsx": 1,
  "components/admin-game/interstitials-section.tsx": 1,
  "components/admin-game/level-up-section.tsx": 3,
  "components/admin-game/levels-section.tsx": 1,
  "components/admin-game/redemptions-section.tsx": 1,
  "components/admin-game/scoring-section.tsx": 1
};

function tablesCss(): string {
  const css = read("app/styles/14-alphire-admin.css");
  return css.slice(css.indexOf("/* Tables (Alphire UX 8)"));
}

describe("admin tables", () => {
  it("sorts from a heading button, with aria-sort on the cell, on every list that can grow", () => {
    for (const [file, tables] of Object.entries(SORTING_TABLES)) {
      const source = read(file);
      expect(source, `${file} has no shared sort heading`).toContain("<AdminSortableHeading");
      expect(source.match(/<table\b/g)?.length, `${file} table count`).toBe(tables);
      expect(source, `${file} draws its own sort button`).not.toMatch(/function \w*TableSortButton/);
    }

    const heading = read("components/admin-game/table-sort-button.tsx");
    expect(heading).toContain("aria-sort={ariaSort}");
    expect(heading).toContain('<button');
    expect(heading).toContain('type="button"');
  });

  it("never leaves a plain text heading on a table that sorts", () => {
    for (const file of Object.keys(SORTING_TABLES)) {
      const heads = [...read(file).matchAll(/<th(?:\s[^>]*)?>\s*([A-Z][A-Za-z ]+)\s*<\/th>/g)].map((match) => match[1]);
      const allowed = ["Actions", "Image", "Check All"];
      const plain = heads.filter((text) => !allowed.includes(text));
      expect(plain, `${file} has headings that cannot sort: ${plain.join(", ")}`).toEqual([]);
    }
  });

  it("writes every word of every admin table heading in Title Case", () => {
    const files = ["components/admin-poll-repair-panel.tsx", ...Object.keys(SORTING_TABLES)];
    for (const file of files) {
      const heads = [...read(file).matchAll(/<th(?:\s[^>]*)?>\s*([A-Za-z][A-Za-z ]+)\s*<\/th>/g)].map((match) => match[1]);
      for (const text of heads) {
        expect(titleCaseProblems(text), `${file}: "${text}"`).toEqual([]);
      }
    }
  });

  it("writes every label, button, filter word and icon name on the admin screens in Title Case (Alphire UX 1.1)", () => {
    const files = [
      ...readdirSync(path.join(ROOT, "components")).filter((name) => /^(admin-.+|gallery-.+)\.tsx$/.test(name)).map((name) => `components/${name}`),
      ...readdirSync(path.join(ROOT, "components/admin-game")).filter((name) => name.endsWith(".tsx")).map((name) => `components/admin-game/${name}`)
    ];
    // Names of things that are data or file names, not words of the screen.
    const literal = new Set(["gallery", "home", "summary", "topic", "category", "tag"]);
    const found: string[] = [];
    for (const file of files) {
      const source = read(file);
      const texts = [
        ...[...source.matchAll(/\b(?:aria-label|title|label)="([^"{}]+)"/g)].map((match) => match[1]),
        ...[...source.matchAll(/>\s*([A-Za-z][^<>{}\n]*?)\s*<\//g)].map((match) => match[1]),
        ...[...source.matchAll(/>\s*\n\s*([A-Z][A-Za-z\- &()]+?)\s*\n\s*<\//g)].map((match) => match[1])
      ];
      for (const text of texts) {
        if (!looksLikeALabel(text) || literal.has(text)) {
          continue;
        }
        for (const problem of titleCaseProblems(text)) {
          found.push(`${file}: "${text}" (${problem})`);
        }
      }
    }
    expect(found).toEqual([]);
  });

  // Placeholder hints and one status sentence: running text, not a label or button.
  const HINTS_AND_STATUS_LINES = new Set([
    "No holder data loaded",
    "Explain how voting works",
    "Promotion or announcement copy",
    "Leave blank to keep current password",
    "At least 8 characters"
  ]);

  it("also catches the words the first Title Case check skips: arrows, percent signs, long labels, either side of a choice, backtick names and confirm buttons", () => {
    const files = [
      ...readdirSync(path.join(ROOT, "components")).filter((name) => /^(admin-.+|gallery-.+)\.tsx$/.test(name)).map((name) => `components/${name}`),
      ...readdirSync(path.join(ROOT, "components/admin-game")).filter((name) => name.endsWith(".tsx")).map((name) => `components/admin-game/${name}`)
    ];
    const found: string[] = [];
    for (const file of files) {
      const source = read(file);
      const texts = [
        ...[...source.matchAll(/\b(?:aria-label|title|label|confirmLabel)="([^"{}]+)"/g)].map((match) => match[1]),
        ...[...source.matchAll(/confirmLabel:\s*"([^"]+)"/g)].map((match) => match[1]),
        ...[...source.matchAll(/\?\s*"([^"]+)"\s*:\s*"([^"]+)"/g)].flatMap((match) => [match[1], match[2]]),
        ...[...source.matchAll(/\b(?:aria-label|title|label|confirmLabel)[=:]\s*\{?\s*`([^`]+)`/g)].map((match) =>
          match[1].replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, "Name")
        ),
        ...[...source.matchAll(/>\s*([A-Za-z][^<>{}\n]*?)\s*<\//g)].map((match) => match[1]),
        ...[...source.matchAll(/>\s*\n\s*([A-Z][^<>{}\n]*?)\s*\n\s*<\//g)].map((match) => match[1])
      ].map((text) => text.replace(/&gt;/g, ">"));
      for (const text of texts) {
        const trimmed = text.trim();
        if (
          HINTS_AND_STATUS_LINES.has(trimmed) ||
          trimmed.length === 0 ||
          trimmed.length > 80 ||
          !/^[A-Z][A-Za-z0-9 '&\-–/+()%>]*$/.test(trimmed) ||
          /[.:;!?]$/.test(trimmed) ||
          !trimmed.includes(" ")
        ) {
          continue;
        }
        for (const problem of titleCaseProblems(trimmed)) {
          found.push(`${file}: "${trimmed}" (${problem})`);
        }
      }
    }
    expect(found).toEqual([]);
  });

  it("draws one table look: fixed heading, left-aligned, in a scrolling wrap", () => {
    const css = tablesCss();
    expect(css).toContain("var(--table-head-bg)");
    expect(css).toContain("var(--table-head-ink)");
    expect(css).toContain("position: sticky");
    expect(css).toContain("max-height: max(20rem, calc(100vh - 10rem))");
    expect(css).toMatch(/\.table-shell \{[^}]*overflow: auto/);
    expect(css).toMatch(/\.polls-table th,\n[^{]*\.polls-table td \{[^}]*text-align: left/s);
    expect(css).toMatch(/\.polls-table \{[^}]*min-width: 0/s);
    expect(css).not.toMatch(/min-width:\s*\d+px/);
  });

  it("keeps the edited row tinted, the Check All label readable and an open editor unboxed", () => {
    const css = tablesCss();
    expect(css).toMatch(/\.polls-table tbody tr\.is-selected-row td \{[^}]*background/s);
    expect(css).toMatch(/\.polls-table tbody tr\.is-selected-row:hover td \{[^}]*background/s);
    expect(css).toMatch(/\.polls-table th label span \{[^}]*color: var\(--table-head-ink\)/s);
    expect(css).toMatch(/\.table-shell:has\(\.admin-game-inline-editor-row\) \{[^}]*max-height: none/s);
  });

  it("brings the edited row back on screen when its editor opens and when it closes", () => {
    expect(planRowScroll("", "reward-30")).toEqual({ rowId: "reward-30", block: "start", nextPreviousId: "reward-30" });
    expect(planRowScroll("reward-30", "")).toEqual({ rowId: "reward-30", block: "nearest", nextPreviousId: "" });
    expect(planRowScroll("reward-30", "reward-31")?.rowId).toBe("reward-31");
    expect(planRowScroll("", "new")).toBeNull();
    expect(planRowScroll("reward-30", "new")).toBeNull();
    expect(planRowScroll("", "")).toBeNull();
    for (const file of ["components/admin-game/redemptions-section.tsx", "components/admin-game/level-up-section.tsx"]) {
      expect(read(file)).toContain("useKeepEditedRowInView(");
      expect(read(file)).toContain("editorRowAttributes(");
    }
    expect(tablesCss()).toMatch(/tr\[data-editor-row-id\] \{[^}]*scroll-margin-top/s);
  });

  it("keeps the builder out of the table look", () => {
    expect(tablesCss()).not.toContain("alphire-admin-builder");
    expect(tablesCss()).toContain(".alphire-admin .alphire-admin-forms");
    expect(read("components/admin-screen.tsx")).toMatch(/isBuilder \? "alphire-admin-builder" : ""/);
  });

  it("gives the sort button no hover colour and a visible focus ring", () => {
    const css = tablesCss();
    expect(css).not.toMatch(/admin-table-sort-button:hover/);
    expect(css).toMatch(/admin-table-sort-button:focus-visible \{[^}]*outline/s);
  });

  it("writes no style attribute on a table (8.9)", () => {
    const files = [...Object.keys(SORTING_TABLES), "components/admin-poll-repair-panel.tsx"];
    for (const file of files) {
      for (const block of read(file).matchAll(/<(?:table|thead|tbody|tr|th)\b[^>]*>/g)) {
        expect(block[0], `${file} has a style attribute on a table tag`).not.toContain("style=");
      }
    }
  });

  it("has an admin component for no stray table outside the known list", () => {
    const own = readdirSync(path.join(ROOT, "components")).filter((name) => /^admin-.*\.tsx$/.test(name));
    const withTables = own.map((name) => `components/${name}`).filter((file) => read(file).includes("<table"));
    const known = new Set([...Object.keys(SORTING_TABLES), "components/admin-poll-repair-panel.tsx", "components/admin-builder-editor.tsx"]);
    expect(withTables.filter((file) => !known.has(file))).toEqual([]);
  });
});
