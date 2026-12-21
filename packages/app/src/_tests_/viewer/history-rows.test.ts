import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";

import type { Build, HistoryEntry } from "../../api/types";
import { answers } from "../resource-doubles";
import { draw } from "../server-render";

import { build } from "./build-fixtures";
import { publication } from "./fixtures";

/** A page of entries that does not hold the build the stage shows. */
const page: HistoryEntry[] = [
  { kind: "publication", publication: publication({ id: "p-new" }) },
  { kind: "build", build: build({ id: "b-failed", state: "failed" }) },
  {
    kind: "publication",
    publication: publication({ id: "p-expired", state: "expired" }),
  },
];

/**
 * History over the build route of `shown`, which the page does not hold, as
 * static markup: the rows' state lines, in order, and the markup.
 */
async function history(shown: Build, items = page) {
  const { HistoryPanel } = await import("../../viewer/panels/history");
  const { useHistoryRead } = await import("../../viewer/panels/history-read");
  answers.clear();
  answers.set("viewer-history:", {
    items,
    pinned: { kind: "build", build: shown },
  });
  // The palette reads the history and hands its read to the tab.
  function Palette() {
    const read = useHistoryRead({
      projectId: "proj",
      workspaceSlug: "w",
      projectSlug: "p",
      currentBuildId: shown.id,
      refLabel: "main",
      publicationRef: { kind: "branch", name: "main" },
      onFollow: () => undefined,
    });
    return createElement(HistoryPanel, {
      refLabel: "main",
      query: "",
      onQuery: () => undefined,
      field: { label: "Search" },
      history: read,
      onChoose: () => undefined,
    });
  }
  const { html } = draw({}, createElement(Palette));
  return html;
}

/** The state line of each row, in order. */
function lines(html: string): string[] {
  return [...html.matchAll(/<li[\s\S]*?<\/li>/g)].map((row) =>
    [
      "Publishing now",
      "Unable to publish",
      "Not published",
      "Ready",
      "No longer kept",
      "Current publication",
    ]
      .filter((line) => row[0].includes(">" + line + "<"))
      .join(),
  );
}

test("a pinned build reads what the pill says of it, first, above the page", async () => {
  // The pill names a cancelled or superseded build Not published, so its
  // pinned row does too, never Unable to publish. A publication that is no
  // longer kept was published once, so it reads No longer kept.
  for (const state of ["cancelled", "superseded"] as const) {
    const html = await history(build({ id: "b-" + state, state }));
    assert.deepEqual(
      lines(html),
      ["Not published", "Ready", "Unable to publish", "No longer kept"],
      state,
    );
    assert.match(html, /fo-canvas-row-current fo-canvas-row-pinned/, state);
  }
  // A build that still runs is pinned as Publishing now.
  const running = await history(build({ id: "b-running", state: "running" }));
  assert.equal(lines(running)[0], "Publishing now");
});

test("a pinned build that is History's only entry is its one row", async () => {
  const html = await history(build({ id: "b-alone", state: "cancelled" }), []);
  assert.deepEqual(lines(html), ["Not published"]);
  assert.doesNotMatch(html, /No earlier publications/);
});
