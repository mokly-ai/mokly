import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { control, drawn, partOf } from "./pill-render";
import type { Pill } from "./pill-render";

const branch: Pill = {
  label: "calummoore/sydney-v1",
  kind: "branch",
  status: { state: "ready", detail: "Ready", sha: "72d6047" },
};

/** The full pill's state mark: the mark inside the pill's one state part. */
function fullMark(inside: string): string {
  return partOf(partOf(inside, "fo-top-state"), "fo-state-mark");
}

/** The compact pill's state mark: the mark inside its one mark slot. */
function compactMark(inside: string): string {
  return partOf(partOf(inside, "fo-canvas-pill-mark"), "fo-state-mark");
}

/** A glyph's shape: its markup with its colour taken out. */
function shape(markup: string): string {
  return markup.replaceAll(/(stroke|color)="[^"]*"/g, "");
}

/** The shape of one glyph of the product's icon set, as a mark draws it. */
async function glyph(name: "ready" | "pending" | "problem" | "absent") {
  const { icons } = await import("../../components/icons");
  return shape(
    renderToStaticMarkup(
      createElement(icons[name], {
        size: 12,
        strokeWidth: 2,
        "aria-hidden": true,
      }),
    ),
  );
}

test("a ready pill shows its mark and SHA with no words, and its name says Ready", async () => {
  // The mark alone stands for Ready, for a publication with its short SHA and
  // for a published build, which has none.
  for (const [sha, name] of [
    ["72d6047", "calummoore/sydney-v1, Ready, 72d6047"],
    [undefined, "calummoore/sydney-v1, Ready"],
  ] as const) {
    const ready: Pill = {
      ...branch,
      status: { state: "ready", detail: "Ready", sha },
    };
    const { name: drawnName, inside } = control(await drawn(ready, false));
    assert.equal(drawnName, name);
    assert.ok(shape(fullMark(inside)).includes(await glyph("ready")), name);
    assert.doesNotMatch(inside, /fo-top-state-detail/, name);
    assert.match(inside, /data-mkc-publication-state="ready"/);
    assert.equal(inside.includes("mono-value"), sha !== undefined);
  }
});

test("each state draws its own glyph, the same in the full and the compact pill", async () => {
  // A check for ready, a clock for publishing, an alert for failed and a dash
  // for none: the shape tells the state, not only its colour.
  for (const [state, name] of [
    ["ready", "ready"],
    ["publishing", "pending"],
    ["failed", "problem"],
    ["none", "absent"],
  ] as const) {
    const status = { state, detail: state, sha: "72d6047" };
    const full = control(await drawn({ ...branch, status }, false));
    const compact = control(await drawn({ ...branch, status }, true));
    const expected = await glyph(name);
    assert.ok(shape(fullMark(full.inside)).includes(expected), state);
    assert.ok(shape(compactMark(compact.inside)).includes(expected), state);
    // The compact pill draws no state words, so its mark is its only state.
    assert.doesNotMatch(compact.inside, /fo-top-state/, state);
  }
});

test("while a read decides the state, both pills draw the mark's placeholder", async () => {
  const loading: Pill = { ...branch, status: { detail: "Loading" } };
  const full = control(await drawn(loading, false));
  const compact = control(await drawn(loading, true));
  for (const mark of [fullMark(full.inside), compactMark(compact.inside)]) {
    assert.doesNotMatch(mark, /<svg/);
    assert.match(mark, /width:12px/);
  }
  assert.doesNotMatch(full.inside, /data-mkc-publication-state/);
  assert.equal(full.name, "calummoore/sydney-v1, Loading");
});
