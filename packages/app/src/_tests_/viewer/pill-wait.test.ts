import assert from "node:assert/strict";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { drawn, theme } from "./pill-render";

/** The pill's parts, in their order. */
function partsOf(html: string): string[] {
  const parts =
    /class="(fo-canvas-pill-glyph|fo-top-reference|fo-canvas-pill-rule|mono-value|fo-canvas-pill-chevron)"/g;
  return [...html.matchAll(parts)].map((part) => part[1] ?? "");
}

test("the waiting pill holds the loaded pill's parts on each bar, and no control", async () => {
  const { PublicationPillWait } = await import("../../viewer/chrome-wait");
  const { CompactBarProvider } = await import("../../viewer/bar-width");
  for (const compact of [true, false]) {
    const waiting = renderToStaticMarkup(
      createElement(SharedUiThemeProvider, {
        theme,
        children: createElement(CompactBarProvider, {
          compact,
          children: createElement(PublicationPillWait),
        }),
      }),
    );
    const loaded = await drawn(
      { label: "main", kind: "branch", status: { sha: "72d6047" } },
      compact,
    );
    assert.deepEqual(partsOf(waiting), partsOf(loaded));
    assert.equal(partsOf(waiting).length, compact ? 3 : 5);
    assert.doesNotMatch(waiting, /<button/);
  }
});
