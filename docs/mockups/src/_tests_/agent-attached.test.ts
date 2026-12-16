/**
 * The attachments of a sent message in the log of the agents panel. A chip
 * for each file stands directly under its message, with the file's name and
 * size, for every reader. The starter's screenshot chip leads to the larger
 * view of the picture, a dialog named by the file whose Close leads back,
 * and every other chip opens nothing in a drawing: the log's, a picture
 * whose thumbnail could not load, and the chips that a reviewer reads.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  attachedFiles,
  attachedPrompt,
  attachmentCopy,
  droppedPrompt,
} from "../fixtures/agent-attachments";

import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  childElements,
  elements,
  label,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { destination, drawnPage, only } from "./drawn-page";
import type { DrawnPage } from "./drawn-page";

const attached = "product/viewer/standalone/agent/attached";
const preview = attached + "/preview";

const viewports = ["desktop", "mobile"] as const satisfies Viewport[];

/**
 * One sent chip as the test reads it: its element, its name, its size, the
 * drawing it leads to, and whether it shows a thumbnail.
 */
type SentChip = readonly [string, string, string, string | undefined, boolean];

const { shot, log } = attachedFiles;

/**
 * Each drawing with sent chips: the message that they stand under, and the
 * chips in order.
 */
const drawings = [
  [
    attached,
    attachedPrompt,
    [
      ["a", shot.name, shot.size, preview, true],
      ["span", log.name, log.size, undefined, false],
    ],
  ],
  [
    attached + "/reader",
    attachedPrompt,
    [
      ["button", shot.name, shot.size, undefined, true],
      ["span", log.name, log.size, undefined, false],
    ],
  ],
  [
    attached + "/unloaded",
    attachedPrompt,
    [
      ["span", shot.name, shot.size, undefined, false],
      ["span", log.name, log.size, undefined, false],
    ],
  ],
  [
    attached + "/dropped",
    droppedPrompt,
    [["button", shot.name, shot.size, undefined, true]],
  ],
] as const satisfies readonly (readonly [
  string,
  string,
  readonly SentChip[],
])[];

/** The one list of sent chips in a drawing. */
function sentList(page: DrawnPage): Element {
  return only(page.main, "mbk-agent-sent-attachments");
}

/** The message bubble directly before an element, as its words. */
function messageBefore(list: Element): string {
  const siblings = childElements(list.parentNode as Element);
  const before = siblings[siblings.indexOf(list) - 1];
  assert.ok(before, "nothing before the chips");
  assert.equal(attribute(before, "class")?.split(/\s+/)[0], "mbk-agent-prompt");
  return label(before).replace(/^[^:]+: /, "");
}

/** Each chip of a list of sent chips. */
function sentChips(list: Element): SentChip[] {
  return byClass(list, "mbk-agent-attachment").map((chip) => [
    chip.tagName,
    label(only(chip, "mbk-agent-attachment-name")),
    label(only(chip, "mbk-agent-attachment-detail")),
    destination(chip),
    byClass(chip, "fo-sample-picture").length === 1,
  ]);
}

// Catches chips drawn away from their message, a chip that loses its size,
// and a chip that opens something without a picture to show.
test("the chips of a sent message stand under it, and only a picture's chip opens its larger view", () => {
  for (const viewport of viewports)
    for (const [path, message, chips] of drawings) {
      const at = viewport + " " + path;
      const list = sentList(drawnPage(path, viewport));
      assert.equal(attribute(list, "aria-label"), attachmentCopy.list, at);
      assert.equal(messageBefore(list), message, at);
      assert.deepEqual(sentChips(list), chips, at);
    }
});

test("the larger view is a dialog named by the picture's file, with its size, the picture and Close back to the log", () => {
  for (const viewport of viewports) {
    const page = drawnPage(preview, viewport);
    const dialog = only(page.main, "fo-viewer-panel");
    assert.equal(attribute(dialog, "role"), "dialog", viewport);
    assert.equal(attribute(dialog, "aria-label"), shot.name, viewport);
    assert.equal(
      label(only(dialog, "fo-viewer-panel-subtitle")),
      shot.size,
      viewport,
    );
    assert.deepEqual(
      elements(dialog, (element) => attribute(element, "role") === "img").map(
        (picture) => attribute(picture, "aria-label"),
      ),
      [shot.name],
      viewport,
    );
    assert.deepEqual(
      elements(dialog, (element) => element.tagName === "a").map((link) => [
        label(link),
        destination(link),
      ]),
      [[attachmentCopy.close, attached]],
      viewport,
    );
  }
});
