/**
 * A finished turn's changed files in the agents panel: a chip for each file
 * at the turn's foot, a toggle named by the file and the counts of its diff,
 * and the diff that the pressed chip opens inline, under the turn, with the
 * file's path and its lines.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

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

/** The canonical drawing, whose chips are at rest. */
const canonical = "product/viewer/standalone/agent";

/** The same branch with the first file's diff open. */
const opened = canonical + "/diff";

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
