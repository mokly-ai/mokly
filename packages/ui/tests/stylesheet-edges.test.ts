import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { parse, type Rule } from "postcss";

import { repositoryRoot } from "../../../tests/helpers/fixture.js";
import { contrast } from "../../../tests/helpers/stylesheet_checks.js";

const COMPONENTS = [
  "appearance-selector",
  "catalogue-navigation",
  "catalogue-tree",
  "change-mark",
  "change-status",
  "comparison-evidence",
  "comparison-pane",
  "comparison-stage",
  "controls-panel",
  "edit-status",
  "empty-state",
  "external-link",
  "highlight-label",
  "highlight-mask",
  "layers-tree",
  "metadata-row",
  "preview-state",
  "prop-field",
  "props-panel",
  "reset",
  "shell-layout",
  "tag-chip",
  "tag-picker",
  "text-button",
  "top-bar",
  "usage-list",
] as const;
const CONTROL =
  /\bbutton\b|\binput\b|\bselect\b|\bsummary\b|\btextarea\b|\.mbk-icon-button|\.mbk-appearance|\.mbk-chip:is\(\.flow, \.screen\)/u;
const EDGES = [
  ["border", ["border", "border-color"]],
  ["outline", ["outline", "outline-color"]],
] as const;
const HAIRLINES = new Set([
  "--chrome-border",
  "--chrome-border-strong",
  "--mbk-guide",
]);
const DECORATIVE = ["controls-panel .mbk-control-alert", "tag-chip .mbk-chip"];
const MARKED = [
  "appearance-selector .mbk-appearance:hover",
  DECORATIVE[0],
  "tag-chip .mbk-chip.tag.active",
];

type Palette = ReadonlyMap<string, string>;

async function sheet(component: string) {
  return parse(
    await fs.readFile(
      path.join(
        repositoryRoot,
        `packages/ui/src/${component}/${component}.css`,
      ),
      "utf8",
    ),
  );
}

function palettes(theme: Awaited<ReturnType<typeof sheet>>) {
  const colors = {
    light: new Map<string, string>(),
    dark: new Map<string, string>(),
  };
  for (const rule of theme.nodes) {
    if (rule.type !== "rule" || !rule.selector.includes(".mbk-document"))
      continue;
    const appearance = rule.selector.includes('data-mokly-theme="dark"')
      ? "dark"
      : "light";
    rule.walkDecls(/^--/u, ({ prop, value }) => {
      colors[appearance].set(prop, value);
    });
  }
  return { ...colors, dark: new Map([...colors.light, ...colors.dark]) };
}

function lastValue(rule: Rule, names: readonly string[]): string {
  const node = rule.nodes.findLast(
    (node) => node.type === "decl" && names.includes(node.prop),
  );
  return node?.type === "decl" ? node.value : "";
}

function colorReferences(value: string) {
  return [
    ...value.matchAll(/var\(\s*(--[\w-]+)|#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/giu),
  ].map((match) => match[1] ?? match[0]);
}

function opaque(references: string[], tokens: Palette): string | undefined {
  for (const reference of references) {
    if (reference.startsWith("#")) return reference;
    const value = tokens.get(reference);
    if (!value) continue;
    return opaque(colorReferences(value), tokens);
  }
  return undefined;
}

test("package controls keep readable boundaries and palette roles in both appearances", async () => {
  const colors = palettes(await sheet("theme"));
  const found = new Set<string>();
  const failures: string[] = [];
  for (const component of COMPONENTS) {
    (await sheet(component)).walkRules((rule) => {
      const name = `${component} ${rule.selector.replace(/\s+/gu, " ")}`;
      rule.walkDecls(({ value }) => {
        if (/(#[0-9a-f]{3,8}\b|rgba?\([^)]*\))/iu.test(value))
          failures.push(`${name}: name a palette role for ${value}`);
      });
      const edges = EDGES.map(([edge, properties]) => ({
        edge,
        references: colorReferences(lastValue(rule, properties)),
      })).filter(({ references }) => references.length > 0);
      if (!edges.length) return;
      if (DECORATIVE.includes(name) || MARKED.includes(name)) found.add(name);
      if (DECORATIVE.includes(name)) return;
      if (
        !MARKED.includes(name) &&
        !CONTROL.test(rule.selector) &&
        component !== "tag-chip"
      )
        return;
      const fill = colorReferences(
        lastValue(rule, ["background", "background-color"]),
      );
      for (const { edge, references } of edges) {
        if (references.some((reference) => HAIRLINES.has(reference))) {
          failures.push(`${name}: ${edge} uses a decorative hairline`);
          continue;
        }
        for (const [appearance, tokens] of Object.entries(colors)) {
          const boundary = opaque(references, tokens);
          const inside = opaque(fill, tokens);
          const outside = opaque(["--chrome-surface"], tokens);
          assert.ok(
            boundary && outside,
            `${name}: missing ${appearance} ${edge} or surface`,
          );
          const reached = Math.max(
            contrast(boundary, outside),
            inside ? contrast(boundary, inside) : 0,
          );
          if (reached < 3)
            failures.push(
              `${name}: ${edge} reaches only ${reached.toFixed(2)}:1 in ${appearance}`,
            );
        }
      }
    });
  }
  assert.deepEqual(
    [...found].sort(),
    [...new Set([...MARKED, ...DECORATIVE])].sort(),
  );
  assert.deepEqual(failures, []);
});
