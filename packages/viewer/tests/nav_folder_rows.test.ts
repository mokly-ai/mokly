import assert from "node:assert/strict";
import test from "node:test";

import {
  defaultDisclosures,
  disclosurePath,
  navLeafVisible,
} from "../src/shell/nav_model.js";

import {
  context,
  sections,
  section,
  group,
  leaf,
} from "./nav_folder_fixture.js";
import {
  treeRecord as entry,
  entryNode as e,
  folderNode as f,
} from "./tree_fixture.js";

for (const kind of ["page", "document", "use-case"] as const) {
  test(`a ${kind} index stays a browse-only folder with its page first, labelled Overview`, () => {
    const specs = section(
      sections(
        [
          entry("guide/intro", "screen", "Intro"),
          entry("guide", kind, "Guide"),
          entry("guide/appendix", "page", "Appendix"),
        ],
        [
          f(
            "guide",
            "Guide",
            [e("guide"), e("guide/appendix"), e("guide/intro")],
            { index: "guide" },
          ),
        ],
      ),
      "specs",
    );
    const guide = group(specs.children, "folder:guide");
    assert.equal(guide.label, "Guide");
    const [first, ...rest] = guide.children;
    assert.ok(first?.kind === "leaf");
    assert.deepEqual(
      [first.entryId, first.entryKind, first.index, first.label, first.title],
      ["guide", kind, true, "Overview", "Guide"],
    );
    assert.deepEqual(
      rest.map((node) => node.label),
      ["Appendix", "Intro"],
    );
  });
}

test("an index page keeps its own title when the folder record names the folder", () => {
  const specs = section(
    sections(
      [
        entry("guide", "page", "Getting started"),
        entry("guide/a", "page", "A"),
      ],
      [f("guide", "Handbook", [e("guide"), e("guide/a")], { index: "guide" })],
    ),
    "specs",
  );
  const guide = group(specs.children, "folder:guide");
  assert.equal(guide.label, "Handbook");
  const first = guide.children[0];
  assert.ok(first?.kind === "leaf");
  assert.deepEqual(
    [first.index, first.label, first.title],
    [true, "Getting started", "Getting started"],
  );
});

test("a screen index stays a folder whose first row is the screen under its own title, listing only its variants", () => {
  const all = sections(
    [
      entry("billing/invoice", "screen", "Invoice"),
      entry("billing/invoice/overdue", "screen", "Overdue", {
        variantOf: "billing/invoice",
      }),
      entry("billing/invoice/history", "screen", "History"),
      entry("billing/invoice/archive/old", "screen", "Old"),
    ],
    [
      f("billing", "Billing", [
        f(
          "billing/invoice",
          "Invoice",
          [
            e("billing/invoice", [e("billing/invoice/overdue")]),
            f("billing/invoice/archive", "Archive", [
              e("billing/invoice/archive/old"),
            ]),
            e("billing/invoice/history"),
          ],
          { index: "billing/invoice" },
        ),
      ]),
    ],
  );
  const billing = group(section(all, "specs").children, "folder:billing");
  const folder = group(billing.children, "folder:billing/invoice");
  assert.equal(folder.label, "Invoice");
  assert.deepEqual(
    folder.children.map(({ key }) => key),
    [
      "entry:billing/invoice",
      "folder:billing/invoice/archive",
      "entry:billing/invoice/history",
    ],
  );
  const invoice = leaf(folder.children, "billing/invoice");
  assert.deepEqual(
    [invoice.index, invoice.label, invoice.title],
    [true, "Invoice", "Invoice"],
  );
  assert.deepEqual(
    invoice.variants?.map(({ entryId }) => entryId),
    ["billing/invoice/overdue"],
  );
  assert.deepEqual(disclosurePath(all, "billing/invoice/archive/old"), [
    "section:specs",
    "folder:specs:billing",
    "folder:specs:billing/invoice",
    "folder:specs:billing/invoice/archive",
  ]);
  // The tree lists no variants, so a variant reveals its parent's row.
  assert.deepEqual(disclosurePath(all, "billing/invoice/overdue"), [
    "section:specs",
    "folder:specs:billing",
    "folder:specs:billing/invoice",
  ]);
  const active = defaultDisclosures(all, "billing/invoice/archive/old");
  assert.equal(active["folder:specs:billing/invoice/archive"], true);
  assert.equal(
    Object.keys(active).some((key) => key.startsWith("variants:")),
    false,
  );
});

test("a component index is the first row of its folder in Components only", () => {
  const all = sections(
    [
      entry("kit", "component", "Button"),
      entry("kit/primary", "component", "Primary", { variantOf: "kit" }),
      entry("kit/icon", "component", "Icon button"),
      entry("kit/demo", "screen", "Demo"),
    ],
    [
      f(
        "kit",
        "Kit",
        [e("kit", [e("kit/primary")]), e("kit/icon"), e("kit/demo")],
        { index: "kit" },
      ),
    ],
  );
  const components = group(section(all, "components").children, "folder:kit");
  assert.deepEqual(
    components.children.map(({ key }) => key),
    ["entry:kit", "entry:kit/icon"],
  );
  const button = leaf(components.children, "kit");
  assert.deepEqual(
    [
      button.index,
      button.label,
      button.variants?.map(({ entryId }) => entryId),
    ],
    [true, "Button", ["kit/primary"]],
  );
  const specs = group(section(all, "specs").children, "folder:kit");
  assert.deepEqual(
    specs.children.map(({ key }) => key),
    ["entry:kit/demo"],
  );
  const defaults = defaultDisclosures(all, undefined);
  assert.equal(defaults["folder:specs:kit"], false);
  assert.equal(defaults["folder:components:kit"], false);
});

test("search matches titles and path segments, not the Overview label", () => {
  const specs = section(
    sections(
      [
        entry("handbook", "document", "Handbook"),
        entry("handbook/setup", "page", "Setup"),
      ],
      [
        f("handbook", "Handbook", [e("handbook"), e("handbook/setup")], {
          index: "handbook",
        }),
      ],
    ),
    "specs",
  );
  const overview = leaf(
    group(specs.children, "folder:handbook").children,
    "handbook",
  );
  const visible = (search: string) =>
    navLeafVisible(overview, { view: "all", search, tags: [] }, context);
  assert.equal(overview.label, "Overview");
  assert.equal(visible("overview"), false);
  assert.equal(visible("handbook"), true);
  assert.equal(visible("HANDBOOK"), true);
});
