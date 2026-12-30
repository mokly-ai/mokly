import assert from "node:assert/strict";
import { test } from "node:test";

import { closedPullRequest, forkPullRequest } from "../fixtures/publications";

import {
  attribute,
  byClass,
  elements,
  label,
} from "./design-site-test-helpers";
import { buttons, views } from "./stage-card-pages";

/**
 * The cards a pull request alias with nothing published shows when no build
 * runs and nothing can publish it: how it closed, or that it is from a fork,
 * which builds never run for.
 */
const pullRequestCards = [
  {
    path: "app/viewer/pull-request/closed",
    pull: closedPullRequest,
    title: "This pull request is closed",
  },
  {
    path: "app/viewer/pull-request/closed/merged",
    pull: forkPullRequest,
    title: "This pull request was merged",
  },
  {
    path: "app/viewer/pull-request/fork",
    pull: forkPullRequest,
    title: "This pull request is from a fork",
    line: "Review this pull request’s screens locally.",
  },
] as const;

test("a closed, merged or fork pull request names why and offers only another thread", () => {
  for (const card of pullRequestCards) {
    for (const { where, view, page } of views(card.path)) {
      // The chrome names the pull request and no state, as every pull
      // request alias with nothing ready does: no commit is on the stage.
      const bar = byClass(page, "fo-top-bar")[0];
      assert.ok(bar, where);
      // Each composition's pill is one control, named by the whole reference.
      const fullReference = card.pull.number + " " + card.pull.title;
      const references = elements(
        bar,
        (node) =>
          (node.tagName === "a" || node.tagName === "button") &&
          attribute(node, "aria-label") === fullReference,
      );
      assert.equal(
        references.length,
        view.startsWith("desktop") ? 2 : 1,
        where + " names the pull request",
      );
      // The stage names why, with a line only where the reader can do
      // something else, no alert and no way to publish: its one action is the
      // list of threads, with no one to ask and no CI guide.
      const canvas = byClass(page, "fo-stage-canvas")[0];
      assert.deepEqual(byClass(canvas, "fo-state-title").map(label), [
        card.title,
      ]);
      assert.deepEqual(
        byClass(canvas, "fo-state-detail").map(label),
        "line" in card ? [card.line] : [],
        where,
      );
      assert.equal(
        elements(canvas, (node) => attribute(node, "role") === "alert").length,
        0,
        where,
      );
      assert.deepEqual(
        buttons(canvas),
        [
          [
            "Choose another thread",
            "firna-button-primary",
            "app/viewer/menus/command-palette/threads",
          ],
        ],
        where,
      );
      assert.equal(byClass(canvas, "fo-site-link").length, 0, where);
      for (const absent of ["Publishing starts", "Ask a member", "from CI"])
        assert.ok(!label(canvas).includes(absent), where + " " + absent);
    }
  }
});
