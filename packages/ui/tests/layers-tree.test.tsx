import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen } from "@testing-library/react";

import {
  LayersTree,
  type LayersTreeHead,
} from "../src/layers-tree/layers-tree.js";

import {
  FRAME_ROWS,
  markedAt,
  READY,
  renderTree,
  ROWS,
} from "./layers-tree-fixture.js";

/** The text and the status role of each line below the head's title. */
function headLines(container: HTMLElement) {
  return [...container.querySelectorAll(".mbk-layers-line")].map((line) => [
    line.textContent,
    line.getAttribute("role"),
  ]);
}

function renderHead(head: LayersTreeHead) {
  return render(<LayersTree count="4 frames" head={head} rows={ROWS} />);
}

test("the head counts the frames, and a ready frame with element details needs no line", () => {
  const { container } = renderHead(READY);
  assert.equal(
    screen.getByRole("heading", { level: 3 }).textContent,
    "Layers 4 frames",
  );
  assert.deepEqual(headLines(container), []);
});

test("each state of the current frame has its line, and the rows stay under it", () => {
  const cases: [LayersTreeHead, (string | null)[][]][] = [
    [
      { usage: "waiting", elementDetails: "loading" },
      [["Waiting for the component preview.", "status"]],
    ],
    [
      { usage: "unavailable" },
      [["Component inspection is unavailable for this view.", null]],
    ],
    [{ elementDetails: "loading" }, [["Loading element details…", "status"]]],
    [
      { elementDetails: "unavailable" },
      [["Element details aren’t available for this frame.", null]],
    ],
  ];
  for (const [head, lines] of cases) {
    const { container, unmount } = renderHead(head);
    assert.deepEqual(headLines(container), lines);
    assert.equal(screen.queryAllByRole("treeitem").length, ROWS.length);
    unmount();
  }
});

test("a frame row names its frame after the glyph of its viewport, and a press on it selects the frame", () => {
  const calls: unknown[][] = [];
  const { container } = renderTree(FRAME_ROWS, calls);
  const rows = screen.getAllByRole("treeitem");
  assert.deepEqual(
    rows.map((row) => [
      row.textContent,
      row.getAttribute("aria-level"),
      row.getAttribute("aria-expanded"),
      row.getAttribute("aria-selected"),
    ]),
    [
      ["Desktop · Light", "1", "true", "false"],
      ["main.welcome", "2", null, "false"],
      ["Mobile · Light", "1", "false", "false"],
    ],
  );
  const glyphs = [
    ...container.querySelectorAll('[data-layer-kind="frame"] > svg'),
  ].map((glyph) => glyph.innerHTML);
  assert.equal(new Set(glyphs).size, 2);
  fireEvent.click(rows[2]!);
  fireEvent.click(rows[2]!.querySelector("[data-layer-disclosure]")!);
  assert.deepEqual(calls, [
    ["select", "mobile-light"],
    ["disclosure", "mobile-light", true],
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
      count="4 frames"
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
    <LayersTree count="4 frames" head={READY} rows={ROWS} />,
  );
  assert.equal(container.querySelectorAll("[data-layers-separator]").length, 0);
});

test("a row whose props the reader edited has the Edited dot, and no other row has one", () => {
  render(
    <LayersTree
      count="1 frame"
      head={READY}
      rows={ROWS.map((row) => ({ ...row, edited: row.id === "action" }))}
    />,
  );
  const dot = screen.getByRole("img", { name: "Edited" });
  assert.equal(
    dot.closest('[role="treeitem"]')?.textContent,
    "Action · primary",
  );
});
