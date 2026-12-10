/**
 * A subagent's thread in the agents panel: a fold of its own in its turn's
 * work, under the step that started it, whose line names the subagent by
 * its description, or Subagent where it has none, with the count of its
 * steps, and which, open, lists its steps and then its reply. The thread is
 * read-only, so it holds no control. It stays open while it runs, and it is
 * folded after it ended until the reader opens it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { agentCopy } from "../fixtures/agent-copy";
import { agentName } from "../fixtures/agent-session";
import { screenCheck } from "../fixtures/agent-subagent";

import { pathOf } from "./agent-waits-page";
import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  childElements,
  elements,
  label,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { drawnPage, only } from "./drawn-page";
import { agentPanelSituations } from "./situations/agent-panel";

const viewports = ["desktop", "mobile"] as const satisfies Viewport[];

const agentPath = "product/viewer/standalone/agent";
const folded = pathOf(agentPanelSituations, "subagent", agentPath);
const opened = pathOf(agentPanelSituations, "open", folded);
const untitled = pathOf(agentPanelSituations, "untitled", folded);
const running = pathOf(agentPanelSituations, "running", folded);

/** The count of the subagent's steps, which its line gives. */
const count = agentCopy.work(screenCheck.steps.length, 0);

/** The subagent's reply, as a screen reader hears it after the agent's name. */
const reply =
  agentName +
  ": " +
  screenCheck.reply
    .map((part) => (typeof part === "string" ? part : part.code))
    .join("");

/** The elements that a reader operates. */
const controls = new Set(["a", "button", "input", "select", "textarea"]);

/** The first class of an element. */
function kind(element: Element): string {
  return (attribute(element, "class") ?? "").split(/\s+/)[0] ?? "";
}

/**
 * A drawing's one thread: the verb and the target of the step before it in
 * its turn's work, its line, whether it is open, and the kinds of its list's
 * items.
 */
function thread(id: string, viewport: Viewport) {
  const where = id + " " + viewport;
  const page = drawnPage(id, viewport);
  const fold = only(page.main, "mbk-agent-thread");
  const [work, ...more] = byClass(page.main, "mbk-agent-work");
  assert.ok(work, where);
  assert.equal(more.length, 0, where);
  const [steps] = byClass(work, "mbk-agent-steps");
  assert.ok(steps, where);
  const items = childElements(steps);
  const at = items.indexOf(fold.parentNode as Element);
  const before = items[at - 1];
  assert.ok(at > 0 && before, where);
  const [line, list] = childElements(fold);
  assert.ok(line && list, where);
  return {
    where,
    fold,
    started: [
      label(only(before, "mbk-agent-call-verb")),
      label(only(before, "mbk-agent-call-target")),
    ],
    line: label(line),
    open: attribute(fold, "open") !== undefined,
    items: childElements(list).map(kind),
  };
}

// Catches a thread drawn as an entry of its own, away from its step, a line
// that drops the description, the fallback or the count, and a control in
// the thread.
test("a subagent's thread stands under the step that started it, named by its description or Subagent, with the count of its steps", () => {
  for (const [id, line] of [
    [
      folded,
      agentCopy.subagent + ": " + screenCheck.description + ", " + count,
    ],
    [untitled, agentCopy.subagent + ", " + count],
  ] as const)
    for (const viewport of viewports) {
      const drawn = thread(id, viewport);
      assert.deepEqual(drawn.started, ["Ran", "Agent"], drawn.where);
      assert.equal(drawn.line, line, drawn.where);
      assert.deepEqual(
        elements(drawn.fold, (element) => controls.has(element.tagName)),
        [],
        drawn.where,
      );
    }
});

// Catches an ended thread drawn open, a running one drawn folded, and an
// open thread that drops its reply or puts it before its steps.
test("a thread folds after it ended until the reader opens it, and stays open while it runs, its steps before its reply", () => {
  const steps = screenCheck.steps.map(() => "mbk-agent-step");
  for (const viewport of viewports) {
    const closed = thread(folded, viewport);
    assert.equal(closed.open, false, closed.where);
    const open = thread(opened, viewport);
    assert.equal(open.open, true, open.where);
    assert.deepEqual(
      open.items,
      [...steps, "mbk-agent-thread-reply"],
      open.where,
    );
    assert.equal(
      label(only(open.fold, "mbk-agent-thread-reply")),
      reply,
      open.where,
    );
    const live = thread(running, viewport);
    assert.equal(live.open, true, live.where);
    assert.deepEqual(live.started, ["Running", "Agent"], live.where);
    assert.deepEqual(
      live.items,
      ["mbk-agent-step", "mbk-agent-step"],
      live.where,
    );
  }
});
