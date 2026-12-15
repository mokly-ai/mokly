/**
 * A turn's work in the agents panel's log: one group whose line counts the
 * tool calls and the messages that its list holds, so a reader who opens a
 * closed group finds every step that its line counts. A finished turn's
 * foot draws registered controls, which need Mokly's render, so the
 * finished turn's group is drawn alone, with the steps that the finished
 * turn passes it.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { parse } from "parse5";
import { createElement } from "react";
import type { ReactNode } from "react";

import { turn } from "../fixtures/agent-session";
import { TurnWork } from "../screens/product/viewer/agent-log";
import { StoppedTurn } from "../screens/product/viewer/agent-turns";

import {
  attribute,
  byClass,
  childElements,
  elements,
  label,
} from "./design-site-test-helpers";
import { wrapperMarkup } from "./wrapper-markup";

const context = { viewport: "desktop", colorScheme: "light" } as const;

/** The classes that tell a tool call of the list from a message. */
const stepKinds = ["mbk-agent-call", "mbk-agent-message"] as const;

/** One turn's work group, drawn alone, with its line and its list's lines. */
function work(turn: ReactNode) {
  const [group, ...more] = elements(
    parse(wrapperMarkup(turn, context)),
    (element) => element.tagName === "details",
  );
  assert.ok(group);
  assert.equal(more.length, 0);
  const [line] = byClass(group, "mbk-agent-work-line");
  const [list] = byClass(group, "mbk-agent-steps");
  assert.ok(line && list);
  return {
    open: attribute(group, "open") !== undefined,
    line: label(line),
    steps: childElements(list).map((step) =>
      stepKinds.find((kind) =>
        (attribute(step, "class") ?? "").split(/\s+/).includes(kind),
      ),
    ),
  };
}

test("a finished turn's closed group lists every call and message that its line counts", () => {
  const group = work(
    createElement(TurnWork, { steps: turn.steps, open: false }),
  );
  assert.equal(group.open, false);
  assert.equal(group.line, "7 tool calls, 2 messages");
  assert.equal(
    group.steps.filter((step) => step === "mbk-agent-call").length,
    7,
  );
  assert.equal(
    group.steps.filter((step) => step === "mbk-agent-message").length,
    2,
  );
  assert.equal(group.steps.length, 9);
});

test("a stopped turn's group counts only the steps that it lists", () => {
  const group = work(createElement(StoppedTurn, { by: "member" }));
  assert.equal(group.open, false);
  assert.equal(group.line, "3 tool calls");
  assert.deepEqual(group.steps, [
    "mbk-agent-call",
    "mbk-agent-call",
    "mbk-agent-call",
  ]);
});
