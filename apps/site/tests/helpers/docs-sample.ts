import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { DOCS_PAGES } from "../../src/docs/pages.js";

export function firstScreenGuide() {
  const guide = DOCS_PAGES.find(
    (page) => page.id === "start/your-first-screen",
  );
  assert.ok(guide, "the first-screen guide is published");
  return guide;
}

export function guideSample(): string {
  const guide = readFileSync(firstScreenGuide().source, "utf8");
  const match = /^```html(?: sample=[^\n]+)?\n([\s\S]*?)\n```/mu.exec(guide);
  assert.ok(match?.[1], "the installed guide has an HTML fence");
  return match[1];
}
