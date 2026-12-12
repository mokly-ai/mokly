/**
 * The New branch dialog that the bar's + opens over the viewer. Each of its
 * drawings holds Cal's first message in its field, and each control leads
 * to the drawing that it opens: the branch control to the Start from list or
 * back, the clip to its popover or back, Create to the Agent tab where the
 * branch starts, and on a phone the sheet's Close back to the viewer. The
 * clip's popover is checked in `agent-attach.test.ts`.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { agentCopy, newBranchCopy } from "../fixtures/agent-copy";
import { agentBranch, turn } from "../fixtures/agent-session";

import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  elements,
  label,
  textContent,
} from "./design-site-test-helpers";
import { destination, drawnPage } from "./drawn-page";

const viewer = "product/viewer/standalone";
const dialog = viewer + "/agent/new-branch";
const loading = viewer + "/agent/loading";

const branchControl = newBranchCopy.control(agentBranch.from);
const clip = agentCopy.composer.attach;

/**
 * Each drawing of the dialog, and each link that it draws on desktop, in
 * document order, as the control's name and the drawing it leads to. A
 * phone draws the same links with the sheet's Close after the branch
 * control.
 */
const drawings = [
  [
    dialog,
    [
      [branchControl, dialog + "/start-from"],
      [clip, dialog + "/attach"],
      [newBranchCopy.create, loading],
    ],
  ],
  [
    dialog + "/start-from",
    [
      [branchControl, dialog],
      [clip, dialog + "/attach"],
      [newBranchCopy.create, loading],
    ],
  ],
  [
    dialog + "/attach",
    [
      [branchControl, dialog + "/start-from"],
      [clip, dialog],
      [newBranchCopy.create, loading],
    ],
  ],
] as const;

const viewports = ["desktop", "mobile"] as const satisfies Viewport[];

/** Each link of a drawing, as its name and the drawing it leads to. */
function links(id: string, viewport: Viewport): [string, string][] {
  const { main } = drawnPage(id, viewport);
  return elements(
    main,
    (element) => element.tagName === "a" && destination(element) !== undefined,
  ).map((link) => [
    attribute(link, "aria-label") ?? label(link),
    destination(link) ?? "",
  ]);
}

test("each drawing of the New branch dialog holds Cal's first message", () => {
  for (const viewport of viewports)
    for (const [id] of drawings)
      assert.deepEqual(
        elements(
          drawnPage(id, viewport).main,
          (element) => element.tagName === "textarea",
        ).map(textContent),
        [turn.prompt],
        viewport + " " + id,
      );
});

test("each control of the New branch dialog leads to the drawing that it opens", () => {
  for (const [id, desktop] of drawings) {
    const [first, ...rest] = desktop;
    assert.deepEqual(links(id, "desktop"), desktop, "desktop " + id);
    assert.deepEqual(
      links(id, "mobile"),
      [first, [newBranchCopy.close, viewer], ...rest],
      "mobile " + id,
    );
  }
});

test("Create sends the dialog's message as the first message of the new branch", () => {
  for (const viewport of viewports) {
    const [first] = byClass(
      drawnPage(loading, viewport).main,
      "mbk-agent-prompt",
    );
    assert.ok(first, viewport + " " + loading + " shows no message");
    assert.equal(textContent(first), "You: " + turn.prompt, viewport);
  }
});
