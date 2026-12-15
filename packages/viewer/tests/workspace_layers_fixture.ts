/**
 * The page of the workspace tests of Inspect's Layers tree, measured, and a
 * reader of what the tree and the canvas show, with the reader's input.
 */

import assert from "node:assert/strict";

import { act, fireEvent, within } from "@testing-library/react";

import type { Box, MountedFrame } from "@mokly/frame";

import { flush } from "./data_fakes.js";
import { ACTION, TOOLBAR } from "./element_canvas_fixture.js";

/** The boxes of the Toolbar and the Action in the frame's boundary list. */
export const TOOLBAR_BOX: Box = { x: 0, y: 0, width: 300, height: 200 };
const ACTION_BOX: Box = { x: 5, y: 6, width: 70, height: 20 };

/** The box of an element in its frame's boundary list. */
const elementBox = (element: number): Box => ({
  x: element,
  y: 10,
  width: 15,
  height: 10,
});

/**
 * Measure the page, with the Toolbar's box that `toolbar` gives at each
 * measurement, and record each scroll of the page to an element.
 */
export function measured(
  scrolls: number[],
  toolbar: () => Box = () => TOOLBAR_BOX,
) {
  return (mounted: MountedFrame) => {
    mounted.listElementBoundaries = async (elements) =>
      elements.map((element) => ({ element, boxes: [elementBox(element)] }));
    mounted.listInstanceBoundaries = async () => [
      { key: TOOLBAR, ranges: [{ id: "r-0", boxes: [toolbar()] }] },
      { key: ACTION, ranges: [{ id: "r-2", boxes: [ACTION_BOX] }] },
    ];
    mounted.scrollToElement = async (element) => {
      scrolls.push(element);
    };
  };
}

/** What the tree and the canvas of a workspace show, and the reader's input. */
export function reader(container: HTMLElement) {
  const tree = () => within(container).getByRole("region", { name: "Layers" });
  const row = (name: string) => within(tree()).getByRole("treeitem", { name });
  const input = async (event: () => void) => {
    await act(async () => {
      event();
      await flush();
    });
  };
  return {
    /** The names of the shown rows, in order. */
    rows: () =>
      within(tree())
        .queryAllByRole("treeitem")
        .map((item) => item.textContent),
    marked: () =>
      within(tree()).queryByRole("treeitem", { selected: true })?.textContent,
    head: () => tree().querySelector(".mbk-layers-head")?.textContent,
    /** Whether Selection shows `text` below its head. */
    note: (text: string) =>
      within(
        within(container).getByRole("region", { name: "Selection" }),
      ).queryByText(text) !== null,
    open: (name: string) =>
      input(() => {
        const disclosure = row(name).querySelector("[data-layer-disclosure]");
        assert.ok(disclosure, name);
        fireEvent.click(disclosure);
      }),
    press: (name: string) => input(() => fireEvent.click(row(name))),
    enter: (name: string) => input(() => fireEvent.pointerEnter(row(name))),
    leave: (name: string) => input(() => fireEvent.pointerLeave(row(name))),
    /** The hover outline on the canvas: its kind, its name, and its x. */
    outline: () => {
      const outline = container.querySelector<HTMLElement>(
        "[data-canvas-hover]",
      );
      return outline
        ? [
            outline.dataset.canvasHover,
            outline.textContent,
            outline.style.getPropertyValue("--mbk-selection-x"),
          ]
        : undefined;
    },
  };
}
