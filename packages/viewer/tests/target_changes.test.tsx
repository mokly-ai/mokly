import assert from "node:assert/strict";
import test from "node:test";

import type { EntryChangeReason } from "@mokly/model";

import { viewHref } from "../src/navigation/routes.js";

import { registerDom } from "./canvas_frame_fixture.js";
import {
  detailPairs,
  rawDetailFixtures,
  rawIndexFixture,
} from "./catalogue_reader_fixture.js";
import {
  heldEmbeddedMarkup,
  type HeldEmbeddedMarkupOptions,
} from "./presentation_v7_helpers.js";

/** The status in the panel and the Changes section, once the details arrived. */
function browse(options: HeldEmbeddedMarkupOptions) {
  document.body.innerHTML = heldEmbeddedMarkup(options);
  const body = document.querySelector(
    '[role="tabpanel"][id$="mb-panel-body-browse"]',
  );
  assert.ok(body);
  const section = body.querySelector('[data-inspect-section="changes"]');
  return {
    changes: section && {
      folds: section.querySelectorAll("details").length,
      lines: [...section.querySelectorAll("p")].map((line) => line.textContent),
      links: [...section.querySelectorAll("a")].map((link) =>
        link.getAttribute("href"),
      ),
      modes: section.querySelectorAll("[data-diff-mode]").length,
    },
    status: body.querySelector("[data-status]")?.getAttribute("data-status"),
  };
}

/** The fixture's use case as Changes lists it, with the reasons of its detail. */
function tour(reasons: EntryChangeReason[]): HeldEmbeddedMarkupOptions {
  const index = rawIndexFixture();
  const entry = index.useCases.find(({ path }) => path === "tour");
  assert.ok(entry);
  entry.changes = { status: "ready", kind: "changed", included: true };
  const details = rawDetailFixtures();
  const held = details.current["tour"]?.entries[0];
  assert.ok(held);
  held.reasons = reasons;
  return {
    details: detailPairs(undefined, details),
    index,
    selection: { screenPath: "tour" },
  };
}

test("a use case with changed steps names each by its own title, or else its screen's, linked to the step's screen, open and without compare modes", (t) => {
  registerDom(t);
  assert.deepEqual(
    browse(
      tour([
        { kind: "material" },
        { kind: "screen", screenPath: "product/browse/home" },
        { kind: "screen", screenPath: "product/browse/details" },
      ]),
    ),
    {
      changes: {
        folds: 0,
        lines: ["Changed step: Start", "Changed step: Details"],
        links: [
          viewHref("product/browse/home"),
          viewHref("product/browse/details"),
        ],
        modes: 0,
      },
      status: "Changed",
    },
  );
});

test("an entry whose reasons only repeat its status has the status and no Changes section", (t) => {
  registerDom(t);
  assert.deepEqual(browse(tour([{ kind: "material" }])), {
    changes: null,
    status: "Changed",
  });
  const index = rawIndexFixture();
  const product = index.documents.find(({ path }) => path === "product");
  assert.ok(product);
  product.changes = { status: "ready", kind: "changed", included: true };
  assert.deepEqual(browse({ index, selection: { screenPath: "product" } }), {
    changes: null,
    status: "Changed",
  });
  const removed = index.removedEntries.find(
    ({ entry }) => entry.path === "product/removed-page",
  );
  assert.ok(removed);
  assert.deepEqual(
    browse({
      selection: {
        screenPath: "product/removed-page",
        snapshotId: removed.snapshotId,
      },
    }),
    { changes: null, status: "Removed" },
  );
});
