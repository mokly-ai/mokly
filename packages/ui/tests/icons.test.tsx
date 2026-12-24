import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render } from "@testing-library/react";
import type { ComponentType } from "react";

import { CanvasIcon } from "../src/icons/canvas-icons.js";
import {
  BrandIcon,
  ChevronDownIcon,
  ChevronIcon,
  CollapseAllIcon,
  ComponentVariantIcon,
  DocumentIcon,
  FlowIcon,
  FolderIcon,
  FolderOpenIcon,
  IconSvg,
  PageIcon,
  ScreenIcon,
  SearchIcon,
  TagIcon,
  VariantIcon,
  WorkspaceIcon,
  type WorkspaceIconName,
} from "../src/icons/icons.js";

/** Each glyph with the size it draws when the caller names none. */
const GLYPHS: readonly [string, ComponentType<{ size?: number }>, number][] = [
  ["BrandIcon", BrandIcon, 22],
  ["ChevronDownIcon", ChevronDownIcon, 13],
  ["ChevronIcon", ChevronIcon, 13],
  ["CollapseAllIcon", CollapseAllIcon, 15],
  ["ComponentVariantIcon", ComponentVariantIcon, 15],
  ["DocumentIcon", DocumentIcon, 13],
  ["FlowIcon", FlowIcon, 13],
  ["FolderIcon", FolderIcon, 13],
  ["FolderOpenIcon", FolderOpenIcon, 13],
  ["PageIcon", PageIcon, 13],
  ["ScreenIcon", ScreenIcon, 13],
  ["SearchIcon", SearchIcon, 15],
  ["TagIcon", TagIcon, 13],
  ["VariantIcon", VariantIcon, 13],
];

const WORKSPACE_ICONS: readonly WorkspaceIconName[] = [
  "components",
  "highlight",
  "scheme",
];

/**
 * The approved drawing of the external-link glyph, as the Canvas design of
 * the Storybook link drew it on the 16-unit grid: the arrow, whose head
 * points out of the top-right corner, then the box that it leaves, open at
 * that corner.
 */
const EXTERNAL_GLYPH = {
  arrow: "M9.5 2.5h4v4M13.5 2.5 7.8 8.2",
  box: "M12 9.5v3a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 2 12.5v-7A1.5 1.5 0 0 1 3.5 4h3",
};

/** The one svg a render draws. */
function drawn(container: HTMLElement): SVGSVGElement {
  const svgs = container.querySelectorAll("svg");
  assert.equal(svgs.length, 1);
  const svg = svgs[0];
  assert.ok(svg);
  return svg;
}

/** A point of a glyph on its 24-unit grid, x then y. */
type Point = readonly [number, number];

/** The start, the tip, and the end of the one polyline a chevron draws. */
function chevronCorners(container: HTMLElement): [Point, Point, Point] {
  const points = drawn(container)
    .querySelector("polyline")
    ?.getAttribute("points");
  assert.ok(points);
  const numbers = points
    .trim()
    .split(/[\s,]+/u)
    .map(Number);
  assert.equal(numbers.length, 6, points);
  const corner = (at: number): Point => {
    const x = numbers[at];
    const y = numbers[at + 1];
    assert.ok(
      x !== undefined && y !== undefined && Number.isFinite(x + y),
      points,
    );
    return [x, y];
  };
  return [corner(0), corner(2), corner(4)];
}

test("the icon frame is a decorative 24-unit stroke in the current colour", () => {
  const { container } = render(
    <IconSvg size={16}>
      <path d="M4 6h16" />
    </IconSvg>,
  );
  const svg = drawn(container);
  assert.deepEqual(
    Object.fromEntries(
      [
        "aria-hidden",
        "fill",
        "height",
        "stroke",
        "stroke-width",
        "viewBox",
        "width",
      ].map((name) => [name, svg.getAttribute(name)]),
    ),
    {
      "aria-hidden": "true",
      fill: "none",
      height: "16",
      stroke: "currentColor",
      "stroke-width": "2",
      viewBox: "0 0 24 24",
      width: "16",
    },
  );
  assert.equal(svg.querySelector("path")?.getAttribute("d"), "M4 6h16");
});

test("every glyph is decorative, has its default size, and takes a size", () => {
  for (const [name, Glyph, size] of GLYPHS) {
    const { container, unmount } = render(<Glyph />);
    const svg = drawn(container);
    assert.equal(svg.getAttribute("aria-hidden"), "true", name);
    assert.equal(svg.getAttribute("width"), String(size), name);
    assert.equal(svg.getAttribute("height"), String(size), name);
    assert.ok(svg.childElementCount > 0, name);
    unmount();
    const sized = render(<Glyph size={40} />);
    assert.equal(drawn(sized.container).getAttribute("width"), "40", name);
    sized.unmount();
  }
});

test("each workspace icon draws its own shape in the 18px frame", () => {
  const shapes = new Set<string>();
  for (const name of WORKSPACE_ICONS) {
    const { container, unmount } = render(<WorkspaceIcon name={name} />);
    const svg = drawn(container);
    assert.equal(svg.getAttribute("width"), "18", name);
    assert.equal(svg.getAttribute("aria-hidden"), "true", name);
    shapes.add(svg.innerHTML);
    unmount();
  }
  assert.equal(shapes.size, WORKSPACE_ICONS.length);
  const { container } = render(<WorkspaceIcon name="scheme" size={12} />);
  assert.equal(drawn(container).getAttribute("width"), "12");
});

test("the external-link glyph draws an arrow out of the corner of an open box", () => {
  const svg = drawn(render(<CanvasIcon name="external" size={12} />).container);
  assert.deepEqual(
    Object.fromEntries(
      [
        "aria-hidden",
        "fill",
        "height",
        "stroke",
        "stroke-width",
        "viewBox",
        "width",
      ].map((name) => [name, svg.getAttribute(name)]),
    ),
    {
      "aria-hidden": "true",
      fill: "none",
      height: "12",
      stroke: "currentColor",
      "stroke-width": "1.5",
      viewBox: "0 0 16 16",
      width: "12",
    },
  );
  assert.deepEqual(
    [...svg.children].map((stroke) => [
      stroke.tagName.toLowerCase(),
      stroke.getAttribute("d"),
    ]),
    [
      ["path", EXTERNAL_GLYPH.arrow],
      ["path", EXTERNAL_GLYPH.box],
    ],
  );
});

test("the down chevron points down and the disclosure chevron points right", () => {
  // A chevron's middle corner is its tip, centred past the line of its ends.
  const [downStart, downTip, downEnd] = chevronCorners(
    render(<ChevronDownIcon />).container,
  );
  assert.equal(downStart[1], downEnd[1]);
  assert.ok(downTip[1] > downStart[1]);
  assert.equal(downTip[0], (downStart[0] + downEnd[0]) / 2);

  const [rightStart, rightTip, rightEnd] = chevronCorners(
    render(<ChevronIcon />).container,
  );
  assert.equal(rightStart[0], rightEnd[0]);
  assert.ok(rightTip[0] > rightStart[0]);
  assert.equal(rightTip[1], (rightStart[1] + rightEnd[1]) / 2);
});
