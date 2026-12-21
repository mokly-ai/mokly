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
  answers.clear();
  answers.set("viewer-history:", {
    items,
    pinned: { kind: "build", build: shown },
  });
  const { html } = draw(
    {},
    createElement(HistoryPanel, {
      projectId: "proj",
      workspaceSlug: "w",
      projectSlug: "p",
      currentBuildId: shown.id,
      refLabel: "main",
      publicationRef: { kind: "branch", name: "main" },
      onFollow: () => undefined,
      onChoose: () => undefined,
    }),
  );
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

test("a ready or failed publication's row opens its reference at its commit, and a build's row opens the build", async () => {
  const sha = "72d6047e8b1c5a93f0d24e6b7a1c8f35e09d4b21";
  const html = await history(build({ id: "b-shown", state: "running" }), [
    ...page,
    {
      kind: "publication",
      publication: publication({
        id: "p-failed",
        state: "failed",
        headSha: sha,
      }),
    },
  ]);
  const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((match) =>
    match[1].replaceAll("&amp;", "&"),
  );
  assert.deepEqual(hrefs, [
    "/w/p/branches?branch=main&commit=76d15b689ce73bad1e39aa6323368134c7785b1e",
    "/w/p/builds/b-failed",
    `/w/p/branches?branch=main&commit=${sha}`,
  ]);
  assert.doesNotMatch(html, /publications\//);
});
