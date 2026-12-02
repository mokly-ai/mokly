/**
 * The frames that a compare draws for a removed component or variant, which
 * has no live frames: one for each desktop view of its comparison, of the
 * schemes that the Frames filter shows, as a variant set's row draws them.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { heldEntryDetail } from "../src/catalogue/held_details.js";
import type { ComparedEntry, ReviewView } from "../src/review/types.js";
import { createCatalogue } from "../src/shell/catalogue.js";
import {
  comparedRows,
  removedComparisonPlans,
} from "../src/shell/comparison_rows.js";
import { comparedFrames } from "../src/shell/comparison_selection.js";
import type { FramesChoice } from "../src/shell/frames_filter.js";
import { publicWorkspace } from "../src/shell/public_workspace.js";

import { heldDetails, shellModelFixture } from "./catalogue_reader_fixture.js";

const ENTRY = { path: "components/card/archived", title: "Archived" };

/** Every frame shown, as a full page load starts. */
const EVERY: FramesChoice = {
  dark: true,
  desktop: true,
  light: true,
  mobile: true,
};

function view(
  viewport: "desktop" | "mobile",
  colorScheme: "dark" | "light",
): ReviewView {
  return { viewport, colorScheme, state: "removed", ignoredIds: [] };
}

function compared(views: readonly ReviewView[]): ComparedEntry {
  return { path: ENTRY.path, basePath: ENTRY.path, reasons: [], views };
}

/** The place, the key and the name of each frame that the compare draws. */
function frames(entry: ComparedEntry, choice: FramesChoice) {
  return removedComparisonPlans(entry, ENTRY, choice).map(
    ({ column, key, name }) => ({ column, key, name }),
  );
}

const LIGHT = {
  key: "components/card/archived:light",
  name: "Archived · Light",
};
const DARK = { key: "components/card/archived:dark", name: "Archived · Dark" };

test("a removed variant's compare draws the desktop views of the schemes that the Frames filter shows", () => {
  const both = compared([
    view("desktop", "light"),
    view("desktop", "dark"),
    view("mobile", "light"),
    view("mobile", "dark"),
  ]);
  assert.deepEqual(frames(both, EVERY), [
    { column: 0, ...LIGHT },
    { column: 1, ...DARK },
  ]);
  assert.deepEqual(frames(both, { ...EVERY, light: false }), [
    { column: 0, ...DARK },
  ]);
  assert.deepEqual(frames(both, { ...EVERY, dark: false }), [
    { column: 0, ...LIGHT },
  ]);
});

test("a removed variant without a dark view keeps its Light frame while the filter shows Dark alone", () => {
  const light = compared([view("desktop", "light"), view("mobile", "light")]);
  assert.deepEqual(frames(light, { ...EVERY, light: false }), [
    { column: 0, ...LIGHT },
  ]);
});

const ACTION = "components/action";
const ORIGIN = "https://catalogue.test";
const GENERATION = "https://catalogue.test/generations/review/";
const BEFORE =
  "https://catalogue.test/generations/review/snapshots/before/mokly-generated/components/action/index.desktop.html";
const CURRENT =
  "https://catalogue.test/static/mokly-generated/components/action/index.desktop.html";

function siblingComparison(basePath: string | undefined, marked: boolean) {
  const details = heldDetails();
  const detail = heldEntryDetail(details, { path: ACTION });
  assert.ok(detail?.before);
  if (basePath === undefined) delete detail.before;
  else detail.before.path = basePath;
  const view = detail.views.find(
    ({ viewport, colorScheme }) =>
      viewport === "desktop" && colorScheme === "light",
  );
  assert.ok(view);
  if (marked) view.sameDocument = true;
  else delete view.sameDocument;

  const model = shellModelFixture(undefined, details);
  const catalogue = createCatalogue(model);
  const routed = catalogue.byPath.get("components/action/default");
  assert.ok(routed?.kind === "component");
  const data = publicWorkspace(catalogue, model, routed);
  const rows = comparedRows(data, routed.path);
  const [frame] = comparedFrames(
    [
      {
        entry: { path: ACTION },
        key: "action-desktop-light",
        scheme: "light",
        viewport: "desktop",
      },
    ],
    new Map([[ACTION, { url: GENERATION }]]),
    rows,
    ORIGIN,
  );
  return { documents: frame?.documents, compared: rows(ACTION)?.compared };
}

test("a marked sibling uses the current page when its held before path matches", () => {
  assert.deepEqual(siblingComparison(undefined, true).documents, {
    before: { address: BEFORE },
    after: { address: CURRENT },
  });
  const sibling = siblingComparison(ACTION, true);
  assert.deepEqual(sibling.documents, {
    before: { address: BEFORE, source: CURRENT },
    after: { address: CURRENT },
  });
  assert.equal(sibling.compared?.savedProps, undefined);
});

test("a moved sibling uses its held previous path for its before address", () => {
  const sibling = siblingComparison("components/earlier-action", false);
  assert.deepEqual(sibling.documents, {
    before: {
      address:
        "https://catalogue.test/generations/review/snapshots/before/mokly-generated/components/earlier-action/index.desktop.html",
    },
    after: { address: CURRENT },
  });
});
