import assert from "node:assert/strict";
import { test } from "node:test";

import { members, sample } from "../fixtures/product";
import { billing } from "../fixtures/product-states";
import { pullRequest } from "../fixtures/publications";

import {
  attribute,
  byClass,
  elements,
  label,
} from "./design-site-test-helpers";
import { destination, drawnPage, links, only } from "./drawn-page";
import { buttons, stageMarkup, views } from "./stage-card-pages";

/**
 * The Team card a pull request alias shows while the plan refuses
 * publishing, for an owner and for everyone else, beside the branch drawing
 * of the same card for the same reader.
 */
const planCards = [
  {
    path: "product/viewer/pull-request/plan",
    branch: "product/viewer/standalone/plan",
    reader: sample.viewer.name,
    buttons: [
      [
        "Open billing",
        "firna-button-primary",
        "product/settings/billing/viewer/pull-request",
      ],
      [
        "Choose another branch",
        "firna-button-secondary",
        "product/viewer/switcher",
      ],
    ],
  },
  {
    path: "product/viewer/pull-request/plan/reader",
    branch: "product/viewer/standalone/plan-reader",
    reader: members[2].name,
    line: billing.copy.askOwner,
    buttons: [
      [
        "Choose another branch",
        "firna-button-primary",
        "product/viewer/switcher",
      ],
    ],
  },
] as const;

test("a plan-refused pull request shows the branch's Team card by the reader's role", () => {
  for (const card of planCards) {
    const branch = new Map(
      views(card.branch).map(({ view, page }) => [view, stageMarkup(page)]),
    );
    for (const { where, view, page } of views(card.path)) {
      // The chrome names the open pull request, its author and that nothing
      // is published, and on desktop the reader the card is drawn for.
      const bar = byClass(page, "fo-top-bar")[0];
      assert.ok(bar, where);
      const named = (text: string) =>
        elements(bar, (node) => label(node) === text).length > 0;
      // Each composition's pill is one control, named by the whole reference
      // and the state's phrase: the full pill shows both, and the compact
      // pill the number alone.
      const fullReference = pullRequest.number + " " + pullRequest.title;
      const phrase = pullRequest.author + " · Not published";
      const references = elements(
        bar,
        (node) =>
          (node.tagName === "a" || node.tagName === "button") &&
          attribute(node, "aria-label") === fullReference + ", " + phrase,
      );
      assert.equal(
        references.length,
        view.startsWith("desktop") ? 2 : 1,
        where + " names the pull request",
      );
      assert.deepEqual(
        references
          .map((node) => label(byClass(node, "fo-canvas-pill-name")[0]))
          .sort(),
        (view.startsWith("desktop")
          ? [fullReference, pullRequest.number]
          : [pullRequest.number]
        ).sort(),
        where + " keeps the full and compact reference labels",
      );
      assert.deepEqual(
        byClass(bar, "fo-top-state-detail").map(label),
        view.startsWith("desktop") ? [phrase] : [],
        where,
      );
      if (view.startsWith("desktop"))
        assert.ok(named(card.reader), where + " names " + card.reader);
      // An owner is offered Billing beside the switcher; everyone else is
      // told who can upgrade and offered the switcher. Nothing says that a
      // check will publish it, and nothing is announced as a failure.
      const canvas = byClass(page, "fo-stage-canvas")[0];
      assert.deepEqual(byClass(canvas, "fo-state-title").map(label), [
        "Publishing to private projects is on Team",
      ]);
      assert.deepEqual(
        byClass(canvas, "fo-state-detail").map(label),
        "line" in card ? [card.line] : [],
        where,
      );
      assert.deepEqual(buttons(canvas), card.buttons, where);
      assert.equal(
        elements(canvas, (node) => attribute(node, "role") === "alert").length,
        0,
        where,
      );
      assert.equal(byClass(canvas, "fo-site-link").length, 0, where);
      assert.ok(!label(canvas).includes("Publishing starts"), where);
      // It is the same card the branch drawing shows for the same reader. An
      // owner's Open billing opens Billing over the page that the card is on,
      // so it leads to the drawing over the pull request, not over the branch.
      assert.equal(
        stageMarkup(page),
        branch
          .get(view)
          ?.replace(
            'data-mokly-link="product/settings/billing/viewer"',
            'data-mokly-link="product/settings/billing/viewer/pull-request"',
          ),
        where,
      );
    }
  }
});

/**
 * Each owner's card that offers Open billing, and the Billing drawing that
 * it opens over its page.
 */
const billingOpeners = [
  ["product/viewer/standalone/plan", "product/settings/billing/viewer"],
  [
    "product/viewer/pull-request/plan",
    "product/settings/billing/viewer/pull-request",
  ],
  [
    "product/viewer/standalone/build/failed/plan",
    "product/settings/billing/viewer/build",
  ],
] as const;

test("Open billing opens Billing over the card's own page, and Billing's ways out return to that page", () => {
  for (const [card, pane] of billingOpeners) {
    for (const viewport of ["desktop", "mobile"] as const)
      assert.deepEqual(
        links(drawnPage(card, viewport), "Open billing").map(destination),
        [pane],
        card + " " + viewport,
      );
    // On a wide surface the dialog opens over the viewer, and Close returns
    // to the card's page.
    assert.deepEqual(
      links(drawnPage(pane, "desktop"), "Close").map(destination),
      [card],
      pane,
    );
    // On a compact surface the bar goes back to that page, in place of the
    // settings index, named by the project's name.
    const back = only(drawnPage(pane, "mobile").main, "fo-layer-back");
    assert.deepEqual(
      [label(back), destination(back)],
      [sample.project, card],
      pane,
    );
  }
});
