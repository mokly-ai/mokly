/**
 * A finished turn's changed files in the agents panel: a chip for each file
 * at the turn's foot, a toggle named by the file and the counts of its diff,
 * or by the file alone where it shows no counts, and the diff that the
 * pressed chip opens inline, under the turn, with the file's path and its
 * lines, each hunk after the first led by its head.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { footerFiles } from "../fixtures/agent-footer-turn";
import { imageFiles } from "../fixtures/agent-image-turn";
import { turn } from "../fixtures/agent-session";

import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  childElements,
  label,
  textContent,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { drawnPage, only } from "./drawn-page";
import type { DrawnPage } from "./drawn-page";

/** The canonical drawing, whose chips are at rest. */
const canonical = "product/viewer/standalone/agent";

/** The same branch with the first file's diff open. */
const opened = canonical + "/diff";

/** The drawings of a later turn's diffs, whose turn is the log's last. */
const binary = opened + "/binary";
const tooLarge = opened + "/not-found/too-large";
const hunks = opened + "/hunks";

const viewports = ["desktop", "mobile"] as const satisfies Viewport[];

/** A chip's name: the file, and the added and removed lines of its diff. */
function counted(file: (typeof turn.files)[number]): string {
  const added = file.lines.filter(([kind]) => kind === "add").length;
  const removed = file.lines.filter(([kind]) => kind === "del").length;
  return file.name + ", " + added + " added, " + removed + " removed";
}

/** The chips at the turn's foot. */
function chipsIn(foot: Element): Element[] {
  return byClass(foot, "mbk-agent-file");
}

/** Each chip at the turn's foot: its name, and whether it is pressed. */
function chips(foot: Element): [string, string | undefined][] {
  return chipsIn(foot).map((chip) => [
    attribute(chip, "aria-label") ?? "",
    attribute(chip, "aria-pressed"),
  ]);
}

/** The foot of the log's last turn. */
function lastFoot(page: DrawnPage): Element {
  const foot = byClass(page.main, "mbk-agent-turn-foot").at(-1);
  assert.ok(foot, "no turn foot");
  return foot;
}

/** The first class of each part that follows the turn's foot in the log. */
function afterFoot(foot: Element): string[] {
  const siblings = childElements(foot.parentNode as Element);
  return siblings
    .slice(siblings.indexOf(foot) + 1)
    .map(
      (element) => (attribute(element, "class") ?? "").split(/\s+/)[0] ?? "",
    );
}

test("a changed file's chip names the file and its counts, and says whether its diff shows", () => {
  const [first, second] = turn.files;
  for (const viewport of viewports) {
    const rest = drawnPage(canonical, viewport);
    const foot = only(rest.main, "mbk-agent-turn-foot");
    assert.deepEqual(chips(foot), [
      [counted(first), "false"],
      [counted(second), "false"],
    ]);
    // A chip is a toggle, which a catalogue link would turn into a link.
    for (const chip of chipsIn(foot))
      assert.equal(chip.tagName, "button", viewport);
    assert.equal(byClass(rest.main, "mbk-agent-diff").length, 0, viewport);
    const open = only(drawnPage(opened, viewport).main, "mbk-agent-turn-foot");
    assert.deepEqual(chips(open), [
      [counted(first), "true"],
      [counted(second), "false"],
    ]);
  }
});

test("the pressed chip's diff shows inline, under the turn, with its path and its lines", () => {
  const [file] = turn.files;
  for (const viewport of viewports) {
    const page = drawnPage(opened, viewport);
    const foot = only(page.main, "mbk-agent-turn-foot");
    assert.deepEqual(afterFoot(foot), ["mbk-agent-diff"], viewport);
    const diff = only(page.main, "mbk-agent-diff");
    assert.equal(attribute(diff, "aria-label"), file.path, viewport);
    assert.equal(label(only(diff, "mbk-agent-diff-path")), file.path);
    assert.deepEqual(
      byClass(diff, "mbk-agent-diff-line").map((line) => [
        attribute(line, "data-line"),
        textContent(line),
      ]),
      file.lines.map(([kind, text]) => [kind, text]),
      viewport,
    );
  }
});

// Catches "0 added, 0 removed" in the name of a chip that shows no counts,
// which a screen reader would hear while the chip shows none.
test("the chip of a file with no added and no removed line is named by the file's name alone", () => {
  const [image, larger] = imageFiles;
  for (const viewport of viewports) {
    assert.deepEqual(
      chips(lastFoot(drawnPage(binary, viewport))),
      [
        [image.name, "true"],
        [larger.name, "false"],
      ],
      viewport,
    );
    assert.deepEqual(
      chips(lastFoot(drawnPage(tooLarge, viewport))),
      [
        [image.name, "false"],
        [larger.name, "true"],
      ],
      viewport,
    );
  }
});

// Catches a later hunk that runs on from the one before with no head, the
// first hunk's head drawn over the lines, and counts that take a head for a
// line of the file.
test("each hunk of the diff after the first starts with its head, as a line of its own kind that the counts leave out", () => {
  const [footer] = footerFiles;
  for (const viewport of viewports) {
    const page = drawnPage(hunks, viewport);
    const diff = only(page.main, "mbk-agent-diff");
    assert.equal(attribute(diff, "aria-label"), footer.path, viewport);
    const lines = byClass(diff, "mbk-agent-diff-line").map((line) => [
      attribute(line, "data-line"),
      textContent(line),
    ]);
    assert.deepEqual(
      lines,
      footer.lines.map(([kind, text]) => [kind, text]),
      viewport,
    );
    const heads = lines.filter(([kind]) => kind === "hunk");
    assert.equal(heads.length, 1, viewport);
    assert.ok(heads[0]?.[1]?.startsWith("@@ "), viewport);
    assert.notEqual(lines[0]?.[0], "hunk", viewport);
    assert.equal(
      label(only(diff, "mbk-agent-diff-counts")),
      "+2−2, 2 added, 2 removed",
      viewport,
    );
  }
});
