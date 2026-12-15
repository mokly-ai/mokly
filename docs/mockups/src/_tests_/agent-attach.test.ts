/**
 * The attach clip of the agents panel, which attaches nothing. A press on
 * the clip of the draft tab's composer or of the New branch dialog opens a
 * small popover that says "Coming soon", and a press on the clip of that
 * popover's drawing closes it again. The press changes nothing else, so the
 * message in the field is the same at both ends of the clip's link. The
 * dialog's other controls are checked in `agent-new-branch.test.ts`.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { agentCopy } from "../fixtures/agent-copy";
import { turn } from "../fixtures/agent-session";

import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  elements,
  label,
  textContent,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { destination, drawnPage } from "./drawn-page";
import type { DrawnPage } from "./drawn-page";
import { situationStatePaths } from "./product-situations";
import {
  agentBarSituations,
  agentPanelSituations,
} from "./situations/agent-panel";

const copy = agentCopy.composer;

const agent = "product/viewer/standalone/agent";

/** Every drawing of the agents panel and of the bar's way into it. */
const agentPages = [...agentPanelSituations, ...agentBarSituations].flatMap(
  (situation) => situationStatePaths(situation),
);

/**
 * Each clip that leads to another drawing: where it is, where it leads,
 * whether that press opens the popover, and the message at both ends. The
 * draft tab's field is empty, and the dialog's holds Cal's first message.
 */
const clipLinks = [
  [agent + "/draft", agent + "/draft/attach", "opens", ""],
  [agent + "/draft/attach", agent + "/draft", "closes", ""],
  [agent + "/new-branch", agent + "/new-branch/attach", "opens", turn.prompt],
  [
    agent + "/new-branch/start-from",
    agent + "/new-branch/attach",
    "opens",
    turn.prompt,
  ],
  [agent + "/new-branch/attach", agent + "/new-branch", "closes", turn.prompt],
] as const;

const viewports = ["desktop", "mobile"] as const satisfies Viewport[];

/** Whether an element sits inside the wrapper that holds the clip. */
function atClip(element: Element): boolean {
  let node: Element | undefined = element;
  while (node) {
    const classes = (attribute(node, "class") ?? "").split(/\s+/);
    if (classes.includes("mbk-agent-attach")) return true;
    const parent: Element["parentNode"] = node.parentNode;
    node = parent && "tagName" in parent ? parent : undefined;
  }
  return false;
}

/** Where each clip of a drawing leads, for the clips that lead anywhere. */
function clipDestinations(page: DrawnPage): string[] {
  return elements(
    page.main,
    (element) =>
      element.tagName === "a" &&
      attribute(element, "aria-label") === copy.attach &&
      destination(element) !== undefined,
  ).map((clip) => destination(clip) ?? "");
}

/** Each popover notice: its words, its role, and whether it is at the clip. */
function notices(page: DrawnPage): [string, string | undefined, boolean][] {
  return byClass(page.main, "mbk-agent-popover-status").map((notice) => [
    label(notice),
    attribute(notice, "role"),
    atClip(notice),
  ]);
}

/** The text that each message field of a drawing holds. */
function messages(page: DrawnPage): string[] {
  return elements(page.main, (element) => element.tagName === "textarea").map(
    textContent,
  );
}

test("only the listed clips lead to another drawing", () => {
  for (const viewport of viewports)
    assert.deepEqual(
      agentPages.flatMap((from) =>
        clipDestinations(drawnPage(from, viewport)).map((to) => [from, to]),
      ),
      clipLinks.map(([from, to]) => [from, to]),
      viewport,
    );
});

test("a press on the attach clip opens or closes its Coming soon popover and keeps the message", () => {
  const notice = [[copy.attachSoon, "status", true]];
  for (const viewport of viewports)
    for (const [from, to, press, message] of clipLinks) {
      const where = viewport + " " + from + " -> " + to;
      const page = drawnPage(from, viewport);
      const target = drawnPage(to, viewport);
      const [open, closed] =
        press === "opens" ? [target, page] : [page, target];
      assert.deepEqual(clipDestinations(page), [to], where);
      assert.deepEqual(notices(open), notice, where);
      assert.deepEqual(notices(closed), [], where);
      assert.deepEqual(messages(page), [message], where);
      assert.deepEqual(messages(target), [message], where);
    }
});
