import assert from "node:assert/strict";

import { act, render } from "@testing-library/react";

import type {
  CataloguePage,
  CatalogueReadModel,
  EntryChangeReason,
  EntryDetailV6,
  ViewEvidence,
} from "@mokly/model";

import {
  changedFileList,
  evidenceCard,
} from "../../../tests/helpers/evidence_card_markup.js";
import type { DetailRequest } from "../src/catalogue/detail_fences.js";
import type { ShellCatalogueReadModel } from "../src/catalogue/scoped_types.js";
import { createCatalogue, type Catalogue } from "../src/shell/catalogue.js";
import { ShellMain } from "../src/shell/views.js";

import {
  detailPairs,
  heldFiles,
  indexFixture,
  rawDetailFixtures,
  shellModelFixture,
} from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import { ShellStoreFixture, storeMarkup } from "./shell_markup.js";

export const BASE = "origin/main";

/** The detail id of the second page of {@link mountTwoPages}. */
const NEXT_ID = "2".repeat(64);

/**
 * The approved story as review v8 records: one rule also changes Action; the
 * page's own sheet has two.
 */
export const CHANGED: ViewEvidence = {
  rules: [
    {
      stylesheet: "mockups/actions.css",
      selector: ".action",
      status: "matched",
      owner: { kind: "component", path: "components/action" },
    },
    {
      stylesheet: "mockups/actions.css",
      selector: ".action",
      status: "matched",
      owner: { kind: "entry" },
    },
    {
      stylesheet: "mockups/handbook.css",
      selector: "article h2",
      status: "matched",
      owner: { kind: "entry" },
    },
    {
      stylesheet: "mockups/handbook.css",
      selector: ":root",
      status: "unresolved",
      owner: { kind: "entry" },
    },
  ],
  resources: [],
};

/** The direct reasons of a page whose own rules in {@link CHANGED} changed. */
export const CHANGED_REASONS: EntryChangeReason[] = [
  { kind: "dependency", path: "mockups/actions.css" },
  { kind: "dependency", path: "mockups/handbook.css" },
];

/** The exact comparison details the shell renders for {@link CHANGED}. */
export const CHANGED_SECTION =
  '<section class="mbk-comparison-evidence mbk-reset" data-page-evidence="">' +
  '<h3 class="mbk-reset">Comparison details</h3>' +
  '<p class="mbk-reset">Changes to these files may affect this page:</p>' +
  changedFileList(
    evidenceCard("mockups/actions.css", {
      open: false,
      count: 1,
      outcomes: [
        [
          "These changed styles also apply outside the changed components on this page:",
          [".action"],
        ],
      ],
    }),
    evidenceCard("mockups/handbook.css", {
      open: false,
      count: 2,
      outcomes: [
        ["Changed styles that apply to this page:", [["article", " ", "h2"]]],
        [
          "This change can apply anywhere on the page, so the page stays in Changes:",
          [":root"],
        ],
      ],
    }),
  ) +
  "</section>";

/** The published index with its one page record edited. */
export function publishedIndex(
  page: Partial<CataloguePage>,
): CatalogueReadModel {
  return indexFixture((index) => {
    index.base = BASE;
    index.pages = index.pages.map((guide) => ({ ...guide, ...page }));
  });
}

/**
 * Every fixture detail, with the page's detail carrying `evidence` or none,
 * and the `reasons` of a page that Changes includes.
 */
export function publishedDetails(
  evidence?: ViewEvidence,
  reasons?: EntryChangeReason[],
): (readonly [DetailRequest, EntryDetailV6])[] {
  const fixtures = rawDetailFixtures();
  const guide = fixtures.current["guide"]?.entries[0];
  assert.ok(guide);
  delete guide.resourceEvidence;
  if (evidence) guide.resourceEvidence = evidence;
  if (reasons) guide.reasons = reasons;
  return detailPairs(undefined, fixtures);
}

/** The shell model of the published index and its held details. */
export function published(
  page: Partial<CataloguePage>,
  evidence?: ViewEvidence,
): ShellCatalogueReadModel {
  return shellModelFixture(
    publishedIndex(page),
    heldFiles(publishedDetails(evidence)),
  );
}

/**
 * Render the routed `guide` page through the shell's main region, in the
 * store of `index`, whose Changes filter decides whether the page has a
 * Changes tab. The fixture's index does not list the page.
 */
export function renderPage(
  catalogue: Catalogue,
  index?: CatalogueReadModel,
): string {
  const entry = catalogue.byPath.get("guide");
  assert.ok(entry?.kind === "page");
  return storeMarkup(
    <ShellMain
      catalogue={catalogue}
      context={{ base: BASE }}
      view={{ kind: "target", target: { entry, kind: "entry" } }}
    />,
    index ? { index } : {},
  );
}

/** A second page that a move from `guide` opens. */
export const NEXT_PAGE = "next";

/**
 * A mounted main region whose Changes tab lists `guide` and a second page.
 * Both pages list the same changed stylesheet, and both details are held.
 * `open` moves to a page, and `card` finds the stylesheet's card.
 */
export async function mountTwoPages() {
  const changes = { status: "ready", kind: "changed", included: true } as const;
  const index = indexFixture((model) => {
    const [guide] = model.pages;
    assert.ok(guide);
    model.pages = [
      { ...guide, changes },
      { ...guide, changes, path: NEXT_PAGE, title: "Next", detailId: NEXT_ID },
    ];
    model.tree.push({ kind: "entry", path: NEXT_PAGE });
  });
  const rule = CHANGED.rules[2]!;
  const fixtures = rawDetailFixtures();
  const guide = fixtures.current["guide"];
  assert.ok(guide?.entries[0]);
  guide.entries[0].resourceEvidence = { rules: [rule], resources: [] };
  const next = structuredClone(guide);
  Object.assign(next, { detailId: NEXT_ID, path: NEXT_PAGE });
  next.entries[0]!.path = NEXT_PAGE;
  fixtures.current[NEXT_PAGE] = next;
  const catalogue = createCatalogue(
    shellModelFixture(index, heldFiles(detailPairs(undefined, fixtures))),
  );
  const page = (path: string) => {
    const entry = catalogue.byPath.get(path);
    assert.ok(entry?.kind === "page", path);
    return (
      <ShellStoreFixture index={index}>
        <ShellMain
          catalogue={catalogue}
          context={{ base: BASE }}
          view={{ kind: "target", target: { entry, kind: "entry" } }}
        />
      </ShellStoreFixture>
    );
  };
  // Each render opens a preview frame, whose load settles before the next step.
  const settled = (step: () => void) =>
    act(async () => {
      step();
      await flush();
    });
  const view = render(page("guide"));
  await act(flush);
  return {
    card(): HTMLDetailsElement {
      const cards = view.container.querySelectorAll<HTMLDetailsElement>(
        "[data-page-evidence] details",
      );
      assert.equal(cards.length, 1);
      return cards[0]!;
    },
    open: (path: string) => settled(() => view.rerender(page(path))),
  };
}

/**
 * Every status badge beside the routed title: the head band's, then, in the
 * wide layout, the one in the section head on the canvas.
 */
export const status = (markup: string) =>
  [
    ...markup.matchAll(
      /<span class="mbk-entry-status mbk-reset" data-status="(\w+)">\1<\/span>/g,
    ),
  ].map((match) => match[1]);

/** The page's comparison details, or undefined when none render. */
export const section = (markup: string) =>
  /<section class="mbk-comparison-evidence mbk-reset" data-page-evidence="">.*?<\/section>/.exec(
    markup,
  )?.[0];

/** The page's comparison details in its Changes tab; it needs a registered DOM. */
export function changesSection(markup: string): string | undefined {
  document.body.innerHTML = markup;
  const tab = document.querySelector(
    '[role="tabpanel"][id$="mb-panel-body-changes"]',
  );
  assert.ok(tab, "the page has a Changes tab");
  return tab.querySelector("[data-page-evidence]")?.outerHTML;
}
