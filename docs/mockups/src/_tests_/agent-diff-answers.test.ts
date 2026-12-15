/**
 * What a changed file's diff shows in the agents panel beside its lines,
 * each under its pressed chip, as the open diff is: the read's wait names
 * the read in the place of the counts, with one line waiting; an answer that
 * shows no lines says why in their place, with no counts and no control;
 * and a failed read is an alert in their place, whose Try again reads the
 * diff again.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { agentCopy } from "../fixtures/agent-copy";
import { footerFiles } from "../fixtures/agent-footer-turn";
import { imageFiles } from "../fixtures/agent-image-turn";
import { turn } from "../fixtures/agent-session";
import { failureReference } from "../fixtures/product-states";

import { alerts, pathOf } from "./agent-waits-page";
import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  childElements,
  label,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import {
  buttonsIn,
  destination,
  drawnPage,
  only,
  pendingLabels,
} from "./drawn-page";
import type { DrawnPage } from "./drawn-page";
import { agentPanelSituations } from "./situations/agent-panel";

const viewports = ["desktop", "mobile"] as const satisfies Viewport[];

const diff = "product/viewer/standalone/agent/diff";
const reading = pathOf(agentPanelSituations, "reading", diff);
const notFound = pathOf(agentPanelSituations, "not-found", diff);
const paused = pathOf(agentPanelSituations, "paused", diff);
const failed = pathOf(agentPanelSituations, "failed", paused);

/** A file whose chip a drawing presses. */
type File = { name: string; path: string };

const [home] = turn.files;
const [image, largeImage] = imageFiles;
const [, script] = footerFiles;

/** Each answer that shows no lines: its drawing, its file and its line. */
const noLines: readonly [string, File, string][] = [
  [pathOf(agentPanelSituations, "binary", diff), image, agentCopy.diff.binary],
  [
    pathOf(agentPanelSituations, "no-lines", diff),
    script,
    agentCopy.diff.noLines,
  ],
  [notFound, home, agentCopy.diff.notFound],
  [
    pathOf(agentPanelSituations, "unavailable", notFound),
    home,
    agentCopy.diff.unavailable,
  ],
  [
    pathOf(agentPanelSituations, "too-large", notFound),
    largeImage,
    agentCopy.diff.tooLarge,
  ],
  [paused, home, agentCopy.diff.paused],
  [pathOf(agentPanelSituations, "lost", paused), home, agentCopy.diff.lost],
];

/** The first class of an element. */
function kind(element: Element): string {
  return (attribute(element, "class") ?? "").split(/\s+/)[0] ?? "";
}

/**
 * The drawing's one diff, a region named by the pressed chip's path, which
 * stands under the foot of that chip, in a waiting region or not.
 */
function pressedDiff(page: DrawnPage, file: File, where: string): Element {
  const pressed = byClass(page.main, "mbk-agent-file").filter(
    (chip) => attribute(chip, "aria-pressed") === "true",
  );
  assert.deepEqual(
    pressed.map((chip) => attribute(chip, "aria-label")?.split(",")[0]),
    [file.name],
    where,
  );
  const region = only(page.main, "mbk-agent-diff");
  assert.equal(attribute(region, "aria-label"), file.path, where);
  // The log's entry is the diff, or the waiting region that holds it.
  const holder = region.parentNode as Element;
  const entry = kind(holder) === "fo-wait" ? holder : region;
  const entries = childElements(entry.parentNode as Element);
  const before = entries[entries.indexOf(entry) - 1];
  assert.ok(before && kind(before) === "mbk-agent-turn-foot", where);
  assert.deepEqual(
    byClass(before, "mbk-agent-file").filter((chip) => pressed.includes(chip)),
    pressed,
    where,
  );
  return region;
}

// Catches a line drawn outside the diff, counts or a control beside it, and
// the line of another answer.
test("an answer that shows no lines says why in their place, under its pressed chip, with no counts and no control", () => {
  for (const [id, file, line] of noLines)
    for (const viewport of viewports) {
      const where = id + " " + viewport;
      const region = pressedDiff(drawnPage(id, viewport), file, where);
      const [head, body, ...more] = childElements(region);
      assert.ok(head && body, where);
      assert.equal(label(head), file.path, where);
      assert.equal(more.length, 0, where);
      assert.equal(kind(body), "mbk-agent-diff-note", where);
      assert.equal(label(body), line, where);
      assert.deepEqual(buttonsIn(region), [], where);
      assert.deepEqual(alerts(region), [], where);
    }
});

// Catches a wait that guesses the counts or the lines, or names the read
// twice or nowhere.
test("the read's wait names the read in the place of the counts, with one line waiting", () => {
  for (const viewport of viewports) {
    const where = reading + " " + viewport;
    const page = drawnPage(reading, viewport);
    const region = pressedDiff(page, home, where);
    assert.equal(
      attribute(region.parentNode as Element, "aria-busy"),
      "true",
      where,
    );
    assert.deepEqual(
      pendingLabels(page),
      [[agentCopy.diff.reading + "…", "visible"]],
      where,
    );
    const [head, body] = childElements(region);
    assert.ok(head && body, where);
    assert.equal(
      label(only(head, "mbk-agent-diff-counts")),
      agentCopy.diff.reading + "…",
      where,
    );
    const lines = byClass(body, "mbk-agent-diff-line");
    assert.equal(lines.length, 1, where);
    assert.equal(label(body), "", where);
  }
});

// Catches a failure drawn outside the diff, a Try again that leads nowhere,
// and a failure that drops its reference.
test("a failed read is an alert in place of the lines, whose Try again reads the diff again", () => {
  for (const viewport of viewports) {
    const where = failed + " " + viewport;
    const region = pressedDiff(drawnPage(failed, viewport), home, where);
    const [head, failure, ...more] = childElements(region);
    assert.ok(head && failure, where);
    assert.equal(label(head), home.path, where);
    assert.equal(more.length, 0, where);
    assert.deepEqual(alerts(region), [failure], where);
    assert.equal(
      label(only(failure, "mbk-agent-failure-title")),
      agentCopy.diff.failed,
      where,
    );
    assert.deepEqual(
      buttonsIn(failure).map((button) => [label(button), destination(button)]),
      [[agentCopy.diff.retry, reading]],
      where,
    );
    assert.ok(
      label(only(failure, "fo-error-details")).includes(failureReference),
      where,
    );
  }
});
