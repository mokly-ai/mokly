/**
 * The attachments of a message in the composer of the agents panel and of
 * the New branch dialog. The clip of the canonical drawing and of the dialog
 * leads to the drawing of the files that the device's file picker gave. A
 * chip for each file stands over the field, with its size, or after a
 * failure its cause with Try again where a new upload can pass, and Remove.
 * Send, or the dialog's Create, waits disabled while a chip holds the send or
 * the field is blank. The drop zone covers the composer only while files are
 * dragged over it. The chips of a sent message are checked in
 * `agent-attached.test.ts`.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { attachedFiles, attachmentCopy } from "../fixtures/agent-attachments";
import { agentCopy, newBranchCopy } from "../fixtures/agent-copy";

import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  elements,
  label,
  textContent,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { controlStates, destination, drawnPage, only } from "./drawn-page";
import type { DrawnPage } from "./drawn-page";
import { situationStatePaths } from "./product-situations";
import {
  agentBarSituations,
  agentPanelSituations,
} from "./situations/agent-panel";

const agent = "app/viewer/branch/agent";
const tab = agent + "/attachments";
const dialog = agent + "/new-branch/attachments";

/** Every drawing of the agents panel and of the bar's way into it. */
const agentPages = [...agentPanelSituations, ...agentBarSituations].flatMap(
  (situation) => situationStatePaths(situation),
);

const viewports = ["desktop", "mobile"] as const satisfies Viewport[];

/** Each clip that leads to another drawing, and where it leads. */
const clipLinks = [
  [agent, tab],
  [agent + "/new-branch", dialog],
  [agent + "/new-branch/start-from", dialog],
] as const;

/** Where each clip of a drawing leads, for the clips that lead anywhere. */
function clipDestinations(page: DrawnPage): string[] {
  return elements(
    page.main,
    (element) =>
      element.tagName === "a" &&
      attribute(element, "aria-label") === agentCopy.composer.attach &&
      destination(element) !== undefined,
  ).map((clip) => destination(clip) ?? "");
}

test("only the canonical drawing's clip and the dialog's clip lead to the drawing of the picked files", () => {
  for (const viewport of viewports)
    assert.deepEqual(
      agentPages.flatMap((from) =>
        clipDestinations(drawnPage(from, viewport)).map((to) => [from, to]),
      ),
      clipLinks,
      viewport,
    );
});

/** One chip as the test reads it: its name, its detail and its controls. */
type Chip = readonly [string, string, readonly string[]];

const { shot, log, recording, pastedText, pastedImage } = attachedFiles;
const ready = (file: { name: string; size: string }): Chip => [
  file.name,
  file.size,
  [attachmentCopy.remove(file.name)],
];
const failedLog: Chip = [
  log.name,
  attachmentCopy.failed,
  [attachmentCopy.retry(log.name), attachmentCopy.remove(log.name)],
];
const refused: Chip = [
  recording.name,
  attachmentCopy.tooLarge,
  [attachmentCopy.remove(recording.name)],
];

/**
 * Each state of the composer's attachments: its drawing's name in the
 * folder, its chips, whether the field is blank, and whether the send waits
 * disabled.
 */
const states = [
  ["", [ready(shot), ready(log)], false, false],
  ["/uploading", [ready(shot), ready(log)], false, true],
  ["/failed", [ready(shot), failedLog], false, true],
  ["/too-large", [ready(shot), ready(log), refused], false, true],
  ["/no-text", [ready(shot), ready(log)], true, true],
  ["/paste", [ready(pastedText), ready(pastedImage)], false, false],
  ["/drop", [], false, false],
] as const;

/** The chips of a drawing's composer. */
function chips(page: DrawnPage): Chip[] {
  return byClass(page.main, "mbk-agent-attachment").map((chip) => [
    label(only(chip, "mbk-agent-attachment-name")),
    label(only(chip, "mbk-agent-attachment-detail")),
    byClass(chip, "mbk-agent-attachment-control").map(
      (control) => attribute(control, "aria-label") ?? "",
    ),
  ]);
}

/** The share of each upload that a ring reads. */
function progress(page: DrawnPage): (string | undefined)[] {
  return elements(
    page.main,
    (element) => attribute(element, "role") === "progressbar",
  ).map((ring) => attribute(ring, "aria-valuenow"));
}

/** The text of each message field of a drawing. */
function fields(page: DrawnPage): string[] {
  return elements(page.main, (element) => element.tagName === "textarea").map(
    textContent,
  );
}

/** Whether the send control of a composer's foot waits disabled. */
function sendWaits(foot: Element, send: string): boolean[] {
  return controlStates(foot)
    .filter(([name]) => name === send)
    .map(([, disabled]) => disabled);
}

// Catches a chip that loses its controls, a Send drawn enabled beside an
// upload that runs or failed, and a Create that does not wait as Send does.
test("each state of the attachments draws its chips, and the send waits while a chip holds it or the field is blank", () => {
  const composers = [
    [tab, agentCopy.composer.send],
    [dialog, newBranchCopy.create],
  ] as const;
  for (const viewport of viewports)
    for (const [folder, send] of composers)
      for (const [name, drawn, blank, waits] of states) {
        const path = folder + name;
        const at = viewport + " " + path;
        const page = drawnPage(path, viewport);
        assert.deepEqual(chips(page), drawn, at);
        assert.deepEqual(
          progress(page),
          name === "/uploading" ? ["42"] : [],
          at,
        );
        assert.equal(fields(page)[0]?.trim() === "", blank, at);
        const foot = only(page.main, "mbk-agent-composer-foot");
        assert.deepEqual(sendWaits(foot, send), [waits], at);
      }
});

/** Where the dialog's Create leads in a drawing, when it leads anywhere. */
function createDestinations(page: DrawnPage): string[] {
  return elements(
    page.main,
    (element) =>
      element.tagName === "a" &&
      label(element) === newBranchCopy.create &&
      destination(element) !== undefined,
  ).map((create) => destination(create) ?? "");
}

// Catches a Create that leads to the start drawing, which draws the first
// message without the chips of the files that the dialog attached.
test("the dialog's Create leads to the start only while no file is attached", () => {
  for (const viewport of viewports)
    for (const [name, drawn] of states) {
      const path = dialog + name;
      assert.deepEqual(
        createDestinations(drawnPage(path, viewport)),
        drawn.length === 0 ? [agent + "/loading"] : [],
        viewport + " " + path,
      );
    }
});

test("the drop zone covers the composer only while files are dragged over it", () => {
  const drops = [tab + "/drop", dialog + "/drop"];
  for (const viewport of viewports)
    assert.deepEqual(
      agentPages.filter(
        (path) =>
          byClass(drawnPage(path, viewport).main, "mbk-agent-composer-drop")
            .length > 0,
      ),
      drops,
      viewport,
    );
  for (const path of drops)
    assert.equal(
      label(only(drawnPage(path).main, "mbk-agent-composer-drop")),
      attachmentCopy.drop,
      path,
    );
});
