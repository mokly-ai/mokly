import assert from "node:assert/strict";
import { test } from "node:test";

import { examinedFiles } from "../../../tests/helpers/evidence_card_markup.js";
import { detailKey } from "../src/catalogue/detail_fences.js";
import { holdDetail } from "../src/catalogue/held_details.js";
import { createCatalogue } from "../src/shell/catalogue.js";
import { ShellMain } from "../src/shell/views.js";

import { registerDom } from "./canvas_frame_fixture.js";
import {
  detailFileFixture,
  indexFixture,
  shellModelFixture,
} from "./catalogue_reader_fixture.js";
import { componentWorkspaceFixture } from "./component_workspace_fixture.js";
import {
  BASE,
  CHANGED,
  CHANGED_REASONS,
  CHANGED_SECTION,
  changesSection,
  mountTwoPages,
  NEXT_PAGE,
  published,
  publishedDetails,
  publishedIndex,
  renderPage,
  section,
  status,
} from "./page_evidence_fixture.js";
import { movedEntry } from "./published_entries_fixture.js";
import { registerShellDocument } from "./refresh_shell_fixture.js";
import { standaloneMarkup, storeMarkup } from "./shell_markup.js";

const { model: fixture } = componentWorkspaceFixture();
const CHANGED_PAGE = {
  changes: { status: "ready", kind: "changed", included: true },
} as const;

test("a changed document shows its status and each stylesheet once in the right panel", () => {
  const markup = renderPage(
    createCatalogue(published(CHANGED_PAGE, CHANGED)),
    publishedIndex(CHANGED_PAGE),
  );
  // The entry bar, the section on the canvas and the entry's head in the right
  // panel each name the page.
  assert.deepEqual(status(markup), ["Changed", "Changed", "Changed"]);
  assert.equal(markup.split(CHANGED_SECTION).length, 2, markup);
  assert.doesNotMatch(
    markup,
    /Changed component|Shared component changes|this screen|saved view|this variant|1{64}/,
  );
  assert.doesNotMatch(
    markup,
    /data-diff-screen|data-viewport-option|mbk-stage-heading/,
  );
});

test("an unchanged document shows its status and no comparison details", () => {
  const markup = renderPage(createCatalogue(fixture));
  assert.deepEqual(status(markup), ["Unmodified", "Unmodified", "Unmodified"]);
  assert.equal(section(markup), undefined);
});

test("an unmodified document that moved keeps its evidence in the Changes tab, with its terminal line", (t) => {
  registerDom(t);
  const html = standaloneMarkup({
    index: indexFixture((index) => {
      index.pages = index.pages.map((page) => movedEntry(page, "manual/guide"));
    }),
    path: "/view/guide/",
  });
  assert.deepEqual(status(html), ["Unmodified", "Unmodified", "Unmodified"]);
  assert.match(html, /Moved from<\/span>.*?manual\/guide<\/code>/u);
  assert.equal(
    changesSection(html),
    '<section class="mbk-comparison-evidence mbk-reset" data-page-evidence="">' +
      '<h3 class="mbk-reset">Comparison details</h3>' +
      '<p class="mbk-reset">This stylesheet changed, but none of the changed styles apply to this page.</p>' +
      examinedFiles("mockups/page.css") +
      '<p class="mbk-reset">No changes to this page.</p></section>',
  );
});

test("an added document shows Added without a terminal line", () => {
  const added = {
    changes: { status: "ready", kind: "added", included: true },
  } as const;
  const markup = renderPage(
    createCatalogue(published(added)),
    publishedIndex(added),
  );
  assert.deepEqual(status(markup), ["Added", "Added", "Added"]);
  assert.equal(
    section(markup),
    '<section class="mbk-comparison-evidence mbk-reset" data-page-evidence="">' +
      '<h3 class="mbk-reset">Comparison details</h3></section>',
  );
});

test("Changes that are not ready show no page status or comparison details", () => {
  const guide = detailFileFixture({ path: "guide" });
  delete guide.entries[0]!.resourceEvidence;
  for (const changesStatus of ["pending", "unavailable", "disabled"] as const) {
    const index = indexFixture((model) => {
      delete model.baseCommit;
      Object.assign(model, {
        changesStatus,
        comparisonUrl: null,
        screens: [],
        components: [],
        useCases: [],
        removedEntries: [],
        tree: [{ kind: "entry", path: "guide" }],
        documents: [],
      });
      model.pages = model.pages.map((page) => ({
        ...page,
        changes: { status: changesStatus },
      }));
    });
    const markup = renderPage(
      createCatalogue(
        shellModelFixture(
          index,
          new Map([
            [
              detailKey({ path: "guide" }),
              holdDetail({ path: "guide" }, guide),
            ],
          ]),
        ),
      ),
    );
    assert.deepEqual(status(markup), [], changesStatus);
    assert.equal(section(markup), undefined, changesStatus);
  }
});

test("a removed document keeps its Removed badge and no comparison details", () => {
  const catalogue = createCatalogue(fixture);
  const removed = catalogue.removedEntries.find(
    ({ entry }) => entry.path === "product/removed-page",
  );
  assert.ok(removed?.entry.kind === "page");
  const markup = storeMarkup(
    <ShellMain
      catalogue={catalogue}
      context={{ base: BASE }}
      view={{ kind: "target", target: { entry: removed.entry, kind: "entry" } }}
    />,
  );
  assert.deepEqual(status(markup), ["Removed", "Removed"]);
  assert.equal(section(markup), undefined);
});

test("the standalone shell renders the page evidence of the held detail in the Changes tab", (t) => {
  registerDom(t);
  const html = standaloneMarkup({
    index: publishedIndex(CHANGED_PAGE),
    details: publishedDetails(CHANGED, CHANGED_REASONS),
    path: "/view/guide/",
  });
  assert.deepEqual(status(html), ["Changed", "Changed", "Changed"]);
  assert.equal(html.split(CHANGED_SECTION).length, 2);
  assert.equal(changesSection(html), CHANGED_SECTION);
});

test("each page starts the card of a stylesheet that both pages list by the open rule", async (t) => {
  registerShellDocument(t);
  const pages = await mountTwoPages();
  assert.equal(pages.card().open, true);
  pages.card().open = false;
  // The same page renders again, and keeps the reader's choice.
  await pages.open("guide");
  assert.equal(pages.card().open, false);
  await pages.open(NEXT_PAGE);
  assert.equal(pages.card().open, true);
});
