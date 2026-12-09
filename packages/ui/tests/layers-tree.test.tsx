import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render, screen } from "@testing-library/react";

import {
  LayersTree,
  type LayersTreeHead,
} from "../src/layers-tree/layers-tree.js";

import { markedAt, READY, renderTree, ROWS } from "./layers-tree-fixture.js";

/** The text and the status role of each line below the head's title. */
function headLines(container: HTMLElement) {
  return [...container.querySelectorAll(".mbk-layers-line")].map((line) => [
    line.textContent,
    line.getAttribute("role"),
  ]);
}

function renderHead(head: LayersTreeHead) {
  return render(<LayersTree frame="Mobile · Light" head={head} rows={ROWS} />);
}

test("the head names the tree's frame and counts the frame's instances", () => {
  const { container, rerender } = renderHead(READY);
  assert.equal(
    screen.getByRole("heading", { level: 3 }).textContent,
    "Layers Mobile · Light",
  );
  assert.deepEqual(headLines(container), [
    ["2 instances · 2 components", null],
  ]);
  rerender(
    <LayersTree
      frame="Desktop · Dark"
      head={{ usage: { kind: "count", instances: 1, components: 1 } }}
      rows={ROWS}
    />,
  );
  assert.deepEqual(headLines(container), [["1 instance · 1 component", null]]);
});

test("a pending or unavailable usage shows its line and no rows, and an empty one lists them", () => {
  const loading = ["Loading element details…", "status"];
  const cases: [LayersTreeHead["usage"], (string | null)[][], number][] = [
    [
      { kind: "waiting" },
      [["Waiting for the component preview.", "status"]],
      0,
    ],
    [
      { kind: "unavailable" },
      [["Component inspection is unavailable for this view.", null]],
      0,
    ],
    [
      { kind: "empty" },
      [["No registered components are used in this view.", null], loading],
      ROWS.length,
    ],
  ];
  for (const [usage, lines, rows] of cases) {
    const { container, unmount } = renderHead({
      usage,
      elementDetails: "loading",
    });
    assert.deepEqual(headLines(container), lines, usage.kind);
    assert.equal(screen.queryAllByRole("treeitem").length, rows, usage.kind);
    unmount();
  }
});

test("a ready usage shows the element-details line below the usage line", () => {
  const { container, rerender } = renderHead({
    ...READY,
    elementDetails: "loading",
  });
  assert.deepEqual(headLines(container), [
    ["2 instances · 2 components", null],
    ["Loading element details…", "status"],
  ]);
  rerender(
    <LayersTree
      frame="Mobile · Light"
      head={{ ...READY, elementDetails: "unavailable" }}
      rows={ROWS}
    />,
  );
  assert.deepEqual(headLines(container), [
    ["2 instances · 2 components", null],
    ["Element details aren’t available for this frame.", null],
  ]);
});

test("rows indent 12px a level from an 8px inset, with one guide for each ancestor level", () => {
  renderTree(ROWS);
  const rows = screen.getAllByRole("treeitem");
  assert.deepEqual(
    rows.map((row) => [
      row.textContent,
      row.style.paddingLeft,
      row.style.backgroundSize,
    ]),
    [
      ["main.welcome", "8px", "0px 100%"],
      ["Toolbar · toolbar", "20px", "12px 100%"],
      ["section.actions", "20px", "12px 100%"],
      ["children · from Welcome", "32px", "24px 100%"],
      ["Action · primary", "32px", "24px 100%"],
      ["footer", "8px", "0px 100%"],
    ],
  );
});

test("the rows form one tree with levels, open states, selection, and one tab stop", () => {
  const { update } = renderTree(ROWS);
  const tree = screen.getByRole("tree", { name: "Layers" });
  const attributes = (name: string) =>
    screen.getAllByRole("treeitem").map((row) => row.getAttribute(name));
  assert.equal(tree.getAttribute("tabindex"), null);
  assert.deepEqual(attributes("aria-level"), ["1", "2", "2", "3", "3", "1"]);
  assert.deepEqual(attributes("aria-posinset"), ["1", "1", "2", "1", "2", "2"]);
  assert.deepEqual(attributes("aria-setsize"), ["2", "2", "2", "2", "2", "2"]);
  assert.deepEqual(attributes("aria-expanded"), [
    "true",
    "false",
    "true",
    "false",
    null,
    null,
  ]);
  // With nothing selected, the first row holds the tab stop.
  assert.deepEqual(attributes("tabindex"), ["0", "-1", "-1", "-1", "-1", "-1"]);
  update(markedAt("action"));
  assert.deepEqual(attributes("aria-selected"), [
    "false",
    "false",
    "false",
    null,
    "true",
    "false",
  ]);
  assert.deepEqual(attributes("tabindex"), ["-1", "-1", "-1", "-1", "0", "-1"]);
});

test("a static tree draws links and pictures, the current page, the selection, and the hover", () => {
  const rows = ROWS.map((row) => ({ ...row }));
  rows[1] = { ...rows[1]!, href: "toolbar.html", hovered: true };
  rows[4] = { ...rows[4]!, href: "action.html", marked: true };
  rows[5] = { ...rows[5]!, href: "footer.html", current: true };
  const { container } = render(
    <LayersTree
      frame="Mobile · Light"
      head={READY}
      interactive={false}
      rows={rows}
      separator={{}}
    />,
  );
  assert.equal(screen.queryAllByRole("tree").length, 0);
  assert.equal(screen.queryAllByRole("separator").length, 0);
  assert.deepEqual(
    screen
      .getAllByRole("link")
      .map((link) => [
        link.getAttribute("href"),
        link.getAttribute("aria-current"),
        link.hasAttribute("data-layer-hovered"),
      ]),
    [
      ["toolbar.html", null, true],
      ["action.html", "true", false],
      ["footer.html", "page", false],
    ],
  );
  const picture = container.querySelector("[data-layers-separator]");
  assert.equal(picture?.getAttribute("aria-hidden"), "true");
  assert.equal(container.querySelectorAll("span.mbk-layer").length, 3);
});

test("a tree without a separator draws none", () => {
  const { container } = render(
    <LayersTree frame="Mobile · Light" head={READY} rows={ROWS} />,
  );
  assert.equal(container.querySelectorAll("[data-layers-separator]").length, 0);
});
