/**
 * Where the links to the viewer of one commit lead. Beneath History in the
 * command palette, each drawing that lists rows draws the viewer that its
 * rows describe, and its Close returns to a drawing of that viewer or is no
 * link. View original leads to the commit, the screen and the view where its
 * thread started.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { bannerOrigin } from "../fixtures/comments";
import {
  currentUpload,
  historyBranch,
  newestCommit,
  olderCommit,
  uploadsBranch,
} from "../fixtures/commit-history";
import { sydneyThread } from "../fixtures/threads";

import {
  attribute,
  byClass,
  elements,
  label,
} from "./design-site-test-helpers";
import { drawnPage } from "./drawn-page";

const palette = "app/viewer/menus/command-palette/history";

/** The pills of a drawing, as their titles name the reference and SHA. */
function pills(html: string): string[] {
  return [...html.matchAll(/class="fo-canvas-pill[^"]*" title="([^"]*)"/g)]
    .map((match) => match[1] ?? "")
    .filter((title, index, all) => all.indexOf(title) === index);
}

/** Where the palette's Close leads, or null where it is no link. */
function closeTarget(path: string): string | null {
  const page = drawnPage(path);
  const [close, ...more] = elements(
    page.main,
    (element) =>
      (element.tagName === "a" || element.tagName === "button") &&
      label(element) === "Close",
  );
  assert.ok(close, path);
  assert.equal(more.length, 0, path);
  return close.tagName === "a"
    ? (attribute(close, "data-mokly-link") ?? null)
    : null;
}

// Catches a History drawing whose backdrop shows another commit than its
// Current row, or that leaves out the offer of the newer commit it lists.
test("History of an older commit draws that commit beneath, with the offer of the newest", () => {
  const { html } = drawnPage(palette + "/older");
  assert.deepEqual(pills(html), [
    sydneyThread.title +
      ", " +
      historyBranch.reference +
      ", " +
      olderCommit.sha,
  ]);
  assert.match(
    html,
    new RegExp(newestCommit.sha + "</span> getting ready"),
    "the offer of the newest commit",
  );
  assert.equal(closeTarget(palette + "/older"), null);
});

// Catches the uploads of an unlinked project drawn over a viewer that offers
// New thread and the Agent tab, which that project cannot use.
test("History of uploads draws the unlinked project beneath, with Comments and no agents", () => {
  const { html } = drawnPage(palette + "/uploads");
  assert.deepEqual(pills(html), [
    sydneyThread.title +
      ", " +
      uploadsBranch.reference +
      ", " +
      currentUpload.sha,
  ]);
  assert.doesNotMatch(html, /aria-label="New thread"/);
  assert.doesNotMatch(html, />Agent</);
  assert.match(html, />Comments</);
  assert.equal(closeTarget(palette + "/uploads"), null);
});

// Catches a View original that opens the commit on the stage, or the thread's
// commit at another viewport than the view where the thread started, or that
// draws the current screen in place of the screen with the banner.
test("View original opens the commit where its thread started, at the viewport of its view", () => {
  const notHerePath = "app/viewer/branch/comments/place/not-here";
  const notHere = drawnPage(notHerePath);
  const [original, ...more] = elements(
    notHere.main,
    (element) => element.tagName === "a" && label(element) === "View original",
  );
  assert.ok(original);
  assert.equal(more.length, 0);
  const to = attribute(original, "data-mokly-link") ?? "";
  assert.equal(bannerOrigin.view, "desktop-light");
  for (const viewport of ["desktop", "mobile"] as const) {
    const { html, main } = drawnPage(to, viewport);
    assert.deepEqual(
      pills(html),
      [
        sydneyThread.title +
          ", " +
          bannerOrigin.reference +
          ", " +
          bannerOrigin.commit,
      ],
      viewport,
    );
    const frames = [
      ...html.matchAll(
        /class="mbk-canvas-frame-name[^"]*">(?:home · )?(Desktop|Mobile) · (Light|Dark)</g,
      ),
    ].map((match) => match[1] + " · " + match[2]);
    assert.ok(frames.includes("Desktop · Light"), viewport);
    assert.ok(!frames.includes("Mobile · Light"), viewport);
    assert.ok(!frames.includes("Mobile · Dark"), viewport);
    const samples = byClass(main, "fo-sample-screen");
    assert.equal(samples.length, frames.length, viewport);
    for (const sample of samples) {
      assert.match(label(sample), /Launch offer/, `${viewport}: original`);
    }
    const currentSamples = byClass(
      drawnPage(notHerePath, viewport).main,
      "fo-sample-screen",
    );
    assert.notEqual(currentSamples.length, 0, `${viewport}: current`);
    for (const sample of currentSamples) {
      assert.doesNotMatch(
        label(sample),
        /Launch offer/,
        `${viewport}: current`,
      );
    }
  }
});
