import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

import { contrast } from "../../../tests/helpers/design_palette.js";
import { styleRules } from "../../../tests/helpers/design_styles.js";

/** The stylesheet of the Layers tree and Inspect's split. */
const LAYERS_CSS = styleRules(
  "layers-tree.css",
  fs.readFileSync(
    new URL("../src/layers-tree/layers-tree.css", import.meta.url),
    "utf8",
  ),
);

/** The generated theme, whose Light and Dark halves declare the tokens. */
const THEME_CSS = styleRules(
  "theme.css",
  fs.readFileSync(new URL("../src/theme/theme.css", import.meta.url), "utf8"),
);

/** The tokens of the theme rule with the selector, by name. */
function tokens(selector: string): Map<string, string> {
  const rule = THEME_CSS.find((candidate) => candidate.selector === selector);
  assert.ok(rule, `the theme has no rule ${selector}`);
  return new Map(
    [...rule.body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/gu)].map(
      ([, name, value]) => [name!, value!.trim()],
    ),
  );
}

const SCHEMES = {
  light: tokens(".mbk, .mbk-document"),
  dark: tokens(
    '.mbk[data-mokly-theme="dark"], .mbk-document[data-mokly-theme="dark"]',
  ),
};

/** The token that a rule of the tree's stylesheet names in a property. */
function tokenOf(selector: string, property: string): string {
  const rule = LAYERS_CSS.find((candidate) => candidate.selector === selector);
  assert.ok(rule, `the tree's stylesheet has no rule ${selector}`);
  const value = new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`, "u").exec(
    rule.body,
  )?.[1];
  const token = value && /var\(\s*(--[\w-]+)/u.exec(value)?.[1];
  assert.ok(token, `${selector} names no token in ${property}`);
  return token;
}

test("the scroll thumbs of the rows and the details and the separator's resting grip reach 3:1 on the panel's surface in both schemes", () => {
  const graphics = [
    ["rows thumb", tokenOf(".mbk-layers-scroll", "scrollbar-color")],
    ["details thumb", tokenOf(".mbk-inspect-details", "scrollbar-color")],
    ["resting grip", tokenOf(".mbk-layers-separator::after", "background")],
  ] as const;
  const failures = Object.entries(SCHEMES).flatMap(([scheme, values]) =>
    graphics.flatMap(([label, token]) => {
      const color = values.get(token);
      const surface = values.get("--cv-surface");
      assert.ok(color && surface, `${scheme} lacks ${token} or --cv-surface`);
      const reached = contrast(color, surface);
      return reached < 3
        ? [`${label} (${token}, ${scheme}) reaches only ${reached}:1`]
        : [];
    }),
  );
  assert.deepEqual(failures, []);
});
