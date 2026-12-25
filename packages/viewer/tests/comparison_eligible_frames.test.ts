/**
 * The shown frames whose rows compare, under the screen controls of the
 * Changes controls contract: a row compares when its shown views are
 * eligible, or when a shown Unmodified view uses a changed component that
 * the row's own detail names. A variant set offers its compare while one of
 * those rows shows.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type {
  CatalogueComponent,
  CatalogueReadModel,
  ChangeKind,
  ComparisonSelection,
} from "@mokly/model";

import {
  EVERY_FRAME,
  workspaceFrames,
  type CanvasShown,
} from "../src/shell/canvas_frames.js";
import { createCatalogue } from "../src/shell/catalogue.js";
import {
  comparisonFrames,
  comparisonOffered,
  rowUsingChanged,
} from "../src/shell/comparison_eligible_frames.js";
import type { ComparisonFrameDemand } from "../src/shell/comparison_presentation.js";
import { publicWorkspace } from "../src/shell/public_workspace.js";

import {
  heldFiles,
  decodedDetailFixtures,
  rawIndexFixture,
  shellModelFixture,
} from "./catalogue_reader_fixture.js";
import {
  fixtureDetailFiles,
  type DecodedDetailFixtures,
} from "./detail_file_fixture.js";

const PARENT = "components/action";
/** The fixture's saved variant, which changed Card affects. */
const AFFECTED = "components/action/default";
const ADDED = "components/action/added";
const CHANGED = "components/action/changed";
/** A saved variant whose Dark view alone changed. */
const DUSK = "components/action/dusk";
/** A saved variant whose Mobile view alone changed, which its set does not show. */
const NARROW = "components/action/narrow";
const HOME = "product/browse/home";
const CARD = "components/card";
const BADGE = "components/badge";

function ready(
  kind: ChangeKind,
): Extract<ComparisonSelection, { status: "ready" }> {
  return { status: "ready", kind, eligible: kind === "changed" };
}

/**
 * A saved variant of the parent, after the fixture's, with the state of its
 * Mobile and Desktop Light views, and of its Desktop Dark view if it has one.
 */
function variant(
  template: CatalogueComponent,
  path: string,
  [mobile, light, dark]: [ChangeKind, ChangeKind, ChangeKind?],
): CatalogueComponent {
  const views = template.views.map((view) => ({
    ...view,
    comparison: ready(view.viewport === "mobile" ? mobile : light),
  }));
  const desktop = views.find((view) => view.viewport === "desktop")!;
  const kind = [mobile, light, dark].includes("changed") ? "changed" : light;
  return {
    ...structuredClone(template),
    changes: { status: "ready", kind, included: kind !== "unmodified" },
    colorSchemes: dark ? ["light", "dark"] : ["light"],
    comparison: ready(kind),
    path,
    title: path.split("/").at(-1)!,
    views: dark
      ? [...views, { ...desktop, colorScheme: "dark", comparison: ready(dark) }]
      : views,
  };
}

/**
 * The entry's own detail names a changed component and lets it compare, and
 * the usage of the entry's views holds `used`.
 */
function names(
  fixtures: DecodedDetailFixtures,
  path: string,
  component: string,
  used?: string,
) {
  const detail = fixtures.current[path]!;
  detail.workspace!.comparisonEligible = true;
  detail.workspace!.relatedComponents = [{ path: component, title: component }];
  for (const view of detail.views)
    view.usage = {
      status: "ready",
      instances: used
        ? [
            {
              key: "a1".repeat(32),
              id: "instance",
              componentId: used,
              owner: { kind: "entry" },
              order: 0,
              props: {},
              propsKey: "b2".repeat(32),
            },
          ]
        : [],
      slots: [],
      ranges: [],
    };
}

type EditFixture = (
  raw: CatalogueReadModel,
  fixtures: DecodedDetailFixtures,
) => void;

/** One routed entry's workspace and the catalogue's held details. */
function routed(path: string, edit: EditFixture) {
  const raw = rawIndexFixture();
  const fixtures = decodedDetailFixtures();
  edit(raw, fixtures);
  const model = shellModelFixture(
    raw,
    heldFiles(fixtureDetailFiles(raw, fixtures)),
  );
  const catalogue = createCatalogue(model);
  const entry = catalogue.byPath.get(path);
  assert.ok(entry?.kind === "screen" || entry?.kind === "component");
  return {
    data: publicWorkspace(catalogue, model, entry, true),
    details: model.details,
  };
}

/** The frames that compare among the frames of one routed entry's canvas. */
function shown(
  path: string,
  viewport: "both" | "desktop",
  edit: EditFixture = () => {},
) {
  const { data, details } = routed(path, edit);
  // The Frames filter shows every frame, or the Desktop column alone.
  const filter: CanvasShown =
    viewport === "both"
      ? EVERY_FRAME
      : { schemes: EVERY_FRAME.schemes, viewports: ["desktop"] };
  return comparisonFrames(data, details, workspaceFrames(data, filter));
}

test("a variant set compares its Changed rows and the rows that changed components affect, and keeps the others current", () => {
  const frames = shown(PARENT, "both", (raw, fixtures) => {
    const template = raw.components.find(({ path }) => path === AFFECTED)!;
    raw.components.push(
      variant(template, ADDED, ["added", "added"]),
      variant(template, CHANGED, ["changed", "changed"]),
      variant(template, DUSK, ["unmodified", "unmodified", "changed"]),
      variant(template, NARROW, ["changed", "unmodified"]),
    );
    for (const path of [ADDED, CHANGED, DUSK, NARROW])
      fixtures.current[path] = {
        ...structuredClone(fixtures.current[AFFECTED]!),
        entry: { kind: "component", path },
      };
    // The routed parent's detail names Badge, which none of its views uses.
    names(fixtures, PARENT, BADGE, CARD);
    names(fixtures, AFFECTED, CARD, CARD);
  });
  const desktop = (path: string, scheme: "dark" | "light") => ({
    entry: { path },
    key: `${path}:${scheme}`,
    scheme,
    viewport: "desktop",
  });
  assert.deepEqual(frames, [
    desktop(AFFECTED, "light"),
    desktop(CHANGED, "light"),
    desktop(DUSK, "light"),
    desktop(DUSK, "dark"),
  ]);
});

test("a set's row that the route does not name still reads the changed components of its own detail", () => {
  const { data, details } = routed(PARENT, (_, fixtures) =>
    names(fixtures, AFFECTED, CARD, CARD),
  );
  assert.ok(rowUsingChanged(data, details, AFFECTED).has("desktop/light"));
  assert.equal(rowUsingChanged(data, details, PARENT).size, 0);
});

test("a screen compares its shown frames and leaves out the frames that the viewport hides", () => {
  assert.deepEqual(shown(HOME, "desktop"), [
    {
      entry: { path: HOME },
      key: "desktop-light",
      scheme: "light",
      viewport: "desktop",
    },
  ]);
});

test("a variant set offers its compare while any shown row compares, and a screen or a removed entry while its routed views are eligible", () => {
  const compared = (path: string): ComparisonFrameDemand[] => [
    {
      entry: { path },
      key: `${path}:light`,
      scheme: "light",
      viewport: "desktop",
    },
  ];
  const cases = [
    {
      name: "a set whose only compared row is not the routed row",
      input: { frames: compared(CHANGED), routedEligible: false, set: true },
      offered: true,
    },
    {
      name: "a set whose routed row reads eligible for a view that the set does not show",
      input: { frames: [], routedEligible: true, set: true },
      offered: false,
    },
    {
      name: "a screen whose routed views are eligible",
      input: { frames: [], routedEligible: true, set: false },
      offered: true,
    },
    {
      name: "a screen whose routed views are not eligible",
      input: { frames: compared(HOME), routedEligible: false, set: false },
      offered: false,
    },
    {
      name: "a removed variant whose views are eligible, without live frames",
      input: { frames: undefined, routedEligible: true, set: true },
      offered: true,
    },
  ];
  for (const { input, name, offered } of cases) {
    assert.equal(
      comparisonOffered({ comparisons: true, ...input }),
      offered,
      name,
    );
    assert.equal(
      comparisonOffered({ comparisons: false, ...input }),
      false,
      `${name}, in a catalogue without comparisons`,
    );
  }
});
