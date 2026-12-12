import assert from "node:assert/strict";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { control, drawn, partOf, textOf, theme } from "./pill-render";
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

test("a sandbox's state draws the mark of the publication state that has its meaning, beside its word", async () => {
  const { StateDot } = await import("../../components/controls");
  const { sandboxTones } = await import("../../viewer/agent/pill-state");
  for (const [state, word, name] of [
    ["live", "Live", "ready"],
    ["starting", "Starting", "pending"],
    ["paused", "Paused", "absent"],
  ] as const) {
    const status = { state, detail: word };
    const full = control(await drawn({ ...branch, status }, false));
    const compact = control(await drawn({ ...branch, status }, true));
    const expected = await glyph(name);
    assert.ok(shape(fullMark(full.inside)).includes(expected), state);
    assert.ok(shape(compactMark(compact.inside)).includes(expected), state);
    // Only a ready publication's mark stands for its word.
    assert.equal(textOf(full.inside, "fo-top-state-detail"), word);
    const fill = /background-color:(#[0-9a-f]{6})/i.exec(
      renderToStaticMarkup(
        createElement(SharedUiThemeProvider, {
          theme,
          children: createElement(StateDot, { tone: sandboxTones[state] }),
        }),
      ),
    )?.[1];
    assert.ok(fill, state + " dot");
    const stroke = /<svg[^>]* stroke="([^"]*)"/.exec(fullMark(full.inside));
    assert.equal(stroke?.[1], fill, state);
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

/**
 * The fill of the status dot that History's row draws for a state: the
 * colour that the state's mark must take.
 */
async function dotFill(
  state: "ready" | "publishing" | "failed" | "none",
): Promise<string | undefined> {
  const { StateDot } = await import("../../components/controls");
  const { publicationTones } = await import("../../viewer/resolution");
  const html = renderToStaticMarkup(
    createElement(SharedUiThemeProvider, {
      theme,
      children: createElement(StateDot, { tone: publicationTones[state] }),
    }),
  );
  return /background-color:(#[0-9a-f]{6})/i.exec(html)?.[1];
}

test("each state's mark takes the colour of that state's status dot", async () => {
  for (const state of ["ready", "publishing", "failed", "none"] as const) {
    const status = { state, detail: state, sha: "72d6047" };
    const fill = await dotFill(state);
    assert.ok(fill, state + " dot");
    for (const compact of [false, true]) {
      const { inside } = control(await drawn({ ...branch, status }, compact));
      const mark = compact ? compactMark(inside) : fullMark(inside);
      assert.equal(/<svg[^>]* stroke="([^"]*)"/.exec(mark)?.[1], fill, state);
    }
  }
});
