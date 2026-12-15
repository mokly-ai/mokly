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
import {
  actions,
  destination,
  drawnPage,
  links,
  only,
  pendingLabels,
} from "./drawn-page";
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
        "Upgrade",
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
      // An owner is offered Upgrade beside the switcher; everyone else is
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
      // owner's Upgrade leads to the Checkout landing over the page that the
      // card is on, so it leads to the landing over the pull request, not
      // over the branch.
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
 * Each plan line beside the setup forms', which offers an owner Upgrade and
 * everyone else the sentence that asks an owner: the owner's drawing, the
 * reader's, the Checkout landing that Upgrade leads to, where the landing's
 * Close returns on a wide surface, and the compact bar's way back, with its
 * name. A viewer page's landing returns to that page, named by the project's
 * name. A settings pane lies in the dialog over the viewer, so its landing
 * closes to the viewer, and on a compact surface goes back to the pane, named
 * by the pane's title, as the owner finds it again.
 */
const planLines = [
  {
    owner: "product/viewer/standalone/plan",
    reader: "product/viewer/standalone/plan-reader",
    landing: "product/settings/billing/viewer",
    close: "product/viewer/standalone/plan",
    back: [sample.project, "product/viewer/standalone/plan"],
  },
  {
    owner: "product/viewer/pull-request/plan",
    reader: "product/viewer/pull-request/plan/reader",
    landing: "product/settings/billing/viewer/pull-request",
    close: "product/viewer/pull-request/plan",
    back: [sample.project, "product/viewer/pull-request/plan"],
  },
  {
    owner: "product/viewer/standalone/build/failed/plan",
    reader: "product/viewer/standalone/build/reader/plan",
    landing: "product/settings/billing/viewer/build",
    close: "product/viewer/standalone/build/failed/plan",
    back: [sample.project, "product/viewer/standalone/build/failed/plan"],
  },
  {
    owner: "product/viewer/standalone/agent/plan",
    reader: "product/viewer/standalone/agent/plan/reader",
    landing: "product/settings/billing/viewer/agent",
    close: "product/viewer/standalone/agent/plan",
    back: [sample.project, "product/viewer/standalone/agent/plan"],
  },
  {
    owner: "product/settings/project/visibility/plan",
    reader: "product/settings/project/visibility/plan-admin",
    landing: "product/settings/billing/confirming/project",
    close: "product/viewer/standalone",
    back: ["Project", "product/settings/project/public"],
  },
  {
    owner: "product/settings/workspace/plan",
    reader: "product/settings/workspace/plan-member",
    landing: "product/settings/billing/confirming/workspace",
    close: "product/viewer/standalone",
    back: ["Workspace", "product/settings/workspace/plan"],
  },
] as const;

test("each plan line's Upgrade lands on Billing confirming the plan over the line's page, and every other reader is told to ask an owner", () => {
  for (const { owner, reader, landing, close, back } of planLines) {
    for (const viewport of ["desktop", "mobile"] as const) {
      // One press starts Checkout, so the owner's way on is Upgrade, which
      // leads to what the owner sees next, and nothing opens Billing first.
      const at = owner + " " + viewport;
      const line = drawnPage(owner, viewport);
      assert.deepEqual(links(line, "Upgrade").map(destination), [landing], at);
      assert.deepEqual(links(line, "Open billing"), [], at);
      // Everyone else reads the sentence that asks an owner, with no Upgrade.
      const there = reader + " " + viewport;
      const asks = drawnPage(reader, viewport);
      assert.ok(asks.html.includes(billing.copy.askOwner), there);
      assert.deepEqual(
        actions(asks).filter(
          ([, name]) => name === "Upgrade" || name === "Open billing",
        ),
        [],
        there,
      );
      // Checkout returned, so the pane confirms the plan and offers nothing
      // to press until a read reports Team.
      const landed = drawnPage(landing, viewport);
      assert.deepEqual(
        pendingLabels(landed),
        [[billing.copy.confirming + "…", "visible"]],
        landing + " " + viewport,
      );
      assert.ok(
        !landed.html.includes("Upgrade to Team"),
        landing + " " + viewport,
      );
    }
    // On a wide surface the dialog lies over the viewer, and Close returns
    // to the page beneath it.
    assert.deepEqual(
      links(drawnPage(landing, "desktop"), "Close").map(destination),
      [close],
      landing,
    );
    // On a compact surface the bar goes back to the page where the owner
    // pressed Upgrade, in place of the settings index, named by its title.
    const way = only(drawnPage(landing, "mobile").main, "fo-layer-back");
    assert.deepEqual([label(way), destination(way)], back, landing);
  }
});
