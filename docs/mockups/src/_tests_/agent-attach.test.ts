/**
 * The attachments of a message in the composer of the agents panel and of
 * the New thread box. The clip of the canonical drawing and of the box
 * leads to the drawing of the files that the device's file picker gave. A
 * chip for each file stands over the field, with its size, or after a
 * failure its cause with Try again where a new upload can pass, and Remove.
 * Send, or the box's Create thread, waits disabled while a chip holds the send or
 * the field is blank. The drop zone covers the composer only while files are
 * dragged over it. The chips of a sent message are checked in
 * `agent-attached.test.ts`.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { attachedFiles, attachmentCopy } from "../fixtures/agent-attachments";
import { agentCopy } from "../fixtures/agent-copy";
import { threadCopy } from "../fixtures/threads";

import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  elements,
  label,
  textContent,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import {
  controlStates,
  destination,
  drawnLayer,
  drawnPage,
  only,
} from "./drawn-page";
import type { DrawnPage } from "./drawn-page";
import { situationStatePaths } from "./product-situations";
import {
  agentBarSituations,
  agentPanelSituations,
} from "./situations/agent-panel";
import { viewerThreadsSituations } from "./situations/viewer-threads";

const agent = "app/viewer/branch/agent";
const tab = agent + "/attachments";
const box = "app/viewer/threads/new";
const boxFiles = box + "/attachments";

/** Every drawing of the agents panel and of the threads. */
const agentPages = [
  ...agentPanelSituations,
  ...agentBarSituations,
  ...viewerThreadsSituations,
].flatMap((situation) => situationStatePaths(situation));

const viewports = ["desktop", "mobile"] as const satisfies Viewport[];

/**
 * Each clip that leads to another drawing, and where it leads: the
 * canonical drawing's, and the box's in each drawing whose composer is at
 * rest and holds no file.
 */
const clipLinks = [
  [agent, tab],
  ...[
    "",
    "/title",
    "/message",
    "/start-from",
    "/blank",
    "/failed",
    "/failed/no-start-branch",
    "/failed/limit",
    "/paused",
    "/branches",
    "/branches/failed",
  ].map((name) => [box + name, boxFiles]),
];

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

test("only the canonical drawing's clip and the box's clip lead to the drawing of the picked files", () => {
  for (const viewport of viewports)
    assert.deepEqual(
      agentPages.flatMap((from) =>
        clipDestinations(drawnLayer(from, viewport)).map((to) => [from, to]),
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

/** What Create thread reads on each viewport. */
const createLabels = {
  desktop: threadCopy.box.create,
  mobile: threadCopy.box.createShort,
} as const;

/** Whether the send control of a composer's foot waits disabled. */
function sendWaits(foot: Element, send: string): boolean[] {
  return controlStates(foot)
    .filter(([name]) => name === send)
    .map(([, disabled]) => disabled);
}

// Catches a chip that loses its controls, a Send drawn enabled beside an
// upload that runs or failed, and a Create thread that does not wait as Send does.
test("each state of the attachments draws its chips, and the send waits while a chip holds it or the field is blank", () => {
  for (const viewport of viewports)
    for (const [folder, send] of [
      [tab, agentCopy.composer.send],
      [boxFiles, createLabels[viewport]],
    ] as const)
      for (const [name, drawn, blank, waits] of states) {
        const path = folder + name;
        const at = viewport + " " + path;
        const page = drawnLayer(path, viewport);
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

/** Where the box's Create thread leads in a drawing, when it leads anywhere. */
function createDestinations(page: DrawnPage, name: string): string[] {
  return elements(
    page.main,
    (element) =>
      element.tagName === "a" &&
      label(element) === name &&
      destination(element) !== undefined,
  ).map((create) => destination(create) ?? "");
}

// Catches a Create thread that leads to the start drawing, which draws the
// first message without the files and the context that the box holds.
test("the box's Create thread leads to the start only while the box holds no attachment", () => {
  for (const viewport of viewports) {
    const leads = (path: string) =>
      createDestinations(drawnPage(path, viewport), createLabels[viewport]);
    assert.deepEqual(leads(box), ["app/viewer/threads/starting"], viewport);
    for (const path of [
      ...states.map(([name]) => boxFiles + name),
      box + "/context",
    ])
      assert.deepEqual(leads(path), [], viewport + " " + path);
  }
});

test("the drop zone covers the composer only while files are dragged over it", () => {
  const drops = [tab + "/drop", boxFiles + "/drop"];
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
