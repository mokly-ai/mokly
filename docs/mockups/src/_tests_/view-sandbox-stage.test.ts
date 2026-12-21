/**
 * The stage of a reference with no ready publication: a member's view
 * sandbox while it starts and when its start is refused or fails, and the
 * one line that a reader without member access reads. Its live screens are
 * checked with the agent stage's Live in `agent-stage-tag.test.ts`.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { viewBranch, viewSandboxCopy } from "../fixtures/view-sandbox";

import {
  attribute,
  byClass,
  elements,
  label,
} from "./design-site-test-helpers";
import { buttons, views } from "./stage-card-pages";

const branch = "product/viewer/standalone/live";
const pull = "product/viewer/pull-request/live";
const starting = branch + "/starting";

/** Each refused or failed start: its title, its line and its one action. */
const refusals = [
  {
    path: branch + "/minutes",
    title: viewSandboxCopy.minutes.title,
    line: viewSandboxCopy.minutes.detail,
    action: [
      viewSandboxCopy.minutes.action,
      "firna-button-primary",
      "product/settings/billing/empty",
    ],
  },
  {
    path: branch + "/repository",
    title: viewSandboxCopy.repository.title,
    line: viewSandboxCopy.repository.detail,
    action: ["Try again", "firna-button-primary", starting],
  },
  {
    path: branch + "/failed",
    title: viewSandboxCopy.failed,
    action: ["Try again", "firna-button-primary", starting],
  },
] as const;

test("a starting view sandbox shows its setup steps and no action", () => {
  for (const path of [starting, pull + "/starting"])
    for (const { where, page } of views(path)) {
      const canvas = byClass(page, "fo-stage-canvas")[0];
      assert.ok(canvas, where);
      assert.deepEqual(
        byClass(canvas, "mbk-agent-start-title").map(label),
        [viewSandboxCopy.starting],
        where,
      );
      assert.deepEqual(
        byClass(canvas, "mbk-agent-start-step").map((step) => [
          label(step),
          attribute(step, "data-step"),
        ]),
        [
          [viewSandboxCopy.steps[0], "done"],
          [viewSandboxCopy.steps[1], "running"],
          [viewSandboxCopy.steps[2], "waiting"],
        ],
        where,
      );
      assert.deepEqual(buttons(canvas), [], where);
    }
});

test("a refused or failed start names why, with its one way on", () => {
  for (const refusal of refusals)
    for (const { where, page } of views(refusal.path)) {
      const canvas = byClass(page, "fo-stage-canvas")[0];
      assert.ok(canvas, where);
      assert.deepEqual(
        byClass(canvas, "fo-state-title").map(label),
        [refusal.title],
        where,
      );
      assert.deepEqual(
        byClass(canvas, "fo-state-detail").map(label),
        "line" in refusal ? [refusal.line] : [],
        where,
      );
      assert.deepEqual(buttons(canvas), [refusal.action], where);
    }
});

test("the pill names the branch and the head that the sandbox checked out, and no state", () => {
  for (const [path, name] of [
    [starting, viewBranch.name + ", " + viewBranch.sha],
    [branch + "/minutes", viewBranch.name],
  ] as const)
    for (const { where, page } of views(path)) {
      const bar = byClass(page, "fo-top-bar")[0];
      assert.ok(bar, where);
      const pills = elements(
        bar,
        (node) =>
          (attribute(node, "data-testid") ?? "").startsWith("firna-button-") &&
          (attribute(node, "aria-label") ?? "").startsWith(viewBranch.name),
      ).map((node) => attribute(node, "aria-label"));
      assert.ok(pills.length > 0, where);
      for (const pill of pills) assert.equal(pill, name, where);
    }
});

test("a reader without member access reads one line, with no action", () => {
  for (const path of [
    "product/viewer/standalone/empty",
    "product/viewer/pull-request/empty",
  ])
    for (const { where, page } of views(path)) {
      const canvas = byClass(page, "fo-stage-canvas")[0];
      assert.ok(canvas, where);
      assert.deepEqual(
        byClass(canvas, "fo-state-title").map(label),
        [viewSandboxCopy.nothing],
        where,
      );
      assert.deepEqual(byClass(canvas, "fo-state-detail").map(label), []);
      assert.deepEqual(buttons(canvas), [], where);
    }
});
