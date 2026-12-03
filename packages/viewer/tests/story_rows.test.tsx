/**
 * The Story and Storybook rows of a stories entry's Details (Storybook links
 * contract): the story that the page renders, directly below Source, then a
 * link that opens the same story in the published Storybook in a new tab.
 */

import assert from "node:assert/strict";
import test from "node:test";

import type { ShellCatalogueReadModel } from "../src/catalogue/scoped_types.js";
import { createCatalogue } from "../src/shell/catalogue.js";
import { EntryInspectHead } from "../src/shell/inspect_head.js";

import { storeMarkup } from "./shell_markup.js";
import { menuModel, storyUrl } from "./story_entries_fixture.js";

/** One Details row: its label and the markup of its value. */
interface DetailRow {
  label: string;
  value: string;
}

/** The Details rows of an entry's Inspect head, in their order. */
function detailRows(
  path: string,
  model: ShellCatalogueReadModel = menuModel(),
) {
  const catalogue = createCatalogue(model);
  const entry = catalogue.byPath.get(path);
  assert.ok(entry, path);
  const html = storeMarkup(
    <EntryInspectHead catalogue={catalogue} entry={entry} />,
  );
  return [
    ...html.matchAll(
      /<div class="mbk-meta-row mbk-reset"[^>]*><span class="mbk-meta-k mbk-reset">([^<]*)<\/span><span class="mbk-meta-v mbk-reset"[^>]*>(.*?)<\/span><\/div>/gu,
    ),
  ].map(([, label = "", value = ""]): DetailRow => ({ label, value }));
}

/** The labels of the rows from Source to the row after the Story rows. */
function storyLabels(rows: readonly DetailRow[]): string[] {
  const source = rows.findIndex((row) => row.label === "Source");
  assert.notEqual(source, -1);
  return rows.slice(source, source + 4).map((row) => row.label);
}

/** The value of the one row with this label. */
function value(rows: readonly DetailRow[], label: string): string {
  const found = rows.filter((row) => row.label === label);
  assert.equal(found.length, 1, label);
  return found[0]!.value;
}

/** A link's opening tag and the text that a reader hears. */
function link(markup: string) {
  const open = /^<a [^>]*>/u.exec(markup)?.[0];
  return { open, text: markup.replace(/<[^>]*>/gu, "") };
}

/** The opening tag of the link to a story in the published Storybook. */
function storybookLink(id: string): string {
  return `<a class="mbk-external-link mbk-reset" href="${storyUrl(id)}" rel="noreferrer" target="_blank">`;
}

test("Details name the shown story below Source, and link it in a new tab only when it has a story URL", () => {
  const menu = detailRows("menu");
  assert.deepEqual(storyLabels(menu), [
    "Source",
    "Story",
    "Storybook",
    "Changed views",
  ]);
  assert.equal(value(menu, "Story"), "Collapsed");
  assert.deepEqual(link(value(menu, "Storybook")), {
    open: storybookLink("example-menu--collapsed"),
    text: "Open in Storybook (opens in a new tab)",
  });
  const plain = detailRows("plain");
  assert.deepEqual(storyLabels(plain), ["Source", "Story", "Changed views"]);
  assert.equal(value(plain, "Story"), "First Item");
});

test("an added story keeps its Story row without a link while a changed story keeps its link", () => {
  const added = detailRows("menu/disabled");
  assert.equal(value(added, "Story"), "Disabled");
  assert.deepEqual(
    added.filter((row) => row.label === "Storybook"),
    [],
  );
  assert.equal(
    link(value(detailRows("menu/expanded"), "Storybook")).open,
    storybookLink("example-menu--expanded"),
  );
});

test("while Changes is not ready, and without Changes, an added story keeps its link", () => {
  for (const status of ["pending", "disabled"] as const)
    assert.equal(
      link(value(detailRows("menu/disabled", menuModel(status)), "Storybook"))
        .open,
      storybookLink("example-menu--disabled"),
      status,
    );
});

test("a story URL that is not an absolute web address gives the page no Storybook row", () => {
  // A published index can carry any address, as an upload that no build
  // checked does.
  const model = menuModel();
  const mailto = detailRows("menu", {
    ...model,
    components: model.components.map((component) =>
      component.path === "menu"
        ? {
            ...component,
            story: { name: "Collapsed", url: "mailto:design@example.com" },
          }
        : component,
    ),
  });
  assert.deepEqual(storyLabels(mailto), ["Source", "Story", "Changed views"]);
  assert.equal(value(mailto, "Story"), "Collapsed");
});

test("a removed entry shows neither the Story row nor the Storybook row", () => {
  const labels = detailRows("old").map((row) => row.label);
  assert.ok(labels.includes("Source"), labels.join());
  assert.deepEqual(
    labels.filter((label) => label.startsWith("Story")),
    [],
  );
});
