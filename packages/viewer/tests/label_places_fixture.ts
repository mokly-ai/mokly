/**
 * Hand-worked frames for the tests of the label rule: a phone frame of 390
 * by 844 pixels that stands at a place of the viewport and at a scale that
 * the test sets, and a page like Welcome's, whose Toolbar renders two
 * Actions stacked 6px apart. Each instance has one box, in the CSS pixels of
 * the frame's document.
 */

import type { TestContext } from "node:test";

import type { Box, InstanceBoundary, MountedFrame } from "@mokly/frame";

import type { ShellFrameSession } from "../src/shell/frame_registry.js";

import {
  inst,
  instance,
  ranges,
  readyUsage,
  type ReadyUsage,
} from "./layers_fixture.js";

export const [TOOLBAR, PRIMARY, SECONDARY, NAVIGATION] = [
  "1",
  "2",
  "3",
  "4",
].map((digit) => digit.repeat(64)) as [string, string, string, string];

/**
 * Welcome's page: the entry writes the Navigation and the Toolbar, and the
 * Toolbar writes and holds its two Actions.
 */
export const PAGE: ReadyUsage = readyUsage({
  instances: [
    instance(NAVIGATION, "components/navigation", "main"),
    instance(TOOLBAR, "components/toolbar", "toolbar"),
    instance(PRIMARY, "components/action", "primary", TOOLBAR),
    instance(SECONDARY, "components/action", "secondary", TOOLBAR),
  ],
  ranges: ranges(
    [inst(NAVIGATION)],
    [inst(TOOLBAR)],
    [inst(PRIMARY), 1],
    [inst(SECONDARY), 1],
  ),
});

/** Each instance's box: the second Action stands 6px below the first. */
export const BOXES: Readonly<Record<string, Box>> = {
  [NAVIGATION]: { x: 16, y: 40, width: 358, height: 48 },
  [TOOLBAR]: { x: 16, y: 120, width: 358, height: 140 },
  [PRIMARY]: { x: 32, y: 180, width: 107, height: 26 },
  [SECONDARY]: { x: 32, y: 212, width: 107, height: 26 },
};

/** The boundary list of the page, each key in its range of `PAGE`. */
export function pageBoundaries(): InstanceBoundary[] {
  return PAGE.ranges.flatMap(({ id, target }) =>
    target.kind === "instance"
      ? [
          {
            key: target.instanceKey,
            ranges: [{ id, boxes: [BOXES[target.instanceKey]!] }],
          },
        ]
      : [],
  );
}

/**
 * A phone frame whose border box stands at `left` and `top` of the viewport,
 * drawn at `scale`. The happy-dom window is 1024 by 768 pixels. The page
 * shows, so the frame's shown part is its box inside the window.
 */
export function drawnFrame(
  t: TestContext,
  { left, scale, top }: { left: number; scale: number; top: number },
): HTMLIFrameElement {
  document.documentElement.style.visibility = "visible";
  const frame = document.createElement("iframe");
  document.body.append(frame);
  t.mock.method(
    frame,
    "getBoundingClientRect",
    () => new DOMRect(left, top, 390 * scale, 844 * scale),
  );
  t.mock.method(frame, "getClientRects", () => ({
    length: 1,
    item: () => null,
  }));
  Object.defineProperty(frame, "offsetWidth", { value: 390 });
  Object.defineProperty(frame, "offsetHeight", { value: 844 });
  return frame;
}

const MOUNTED: MountedFrame = {
  dispose() {},
  async highlight() {},
  async listInstanceBoundaries() {
    return [];
  },
  async scrollTo() {},
  subscribe: () => () => {},
};

/** A ready session of a phone frame of Welcome with the usage. */
export function frameSession(
  element: HTMLIFrameElement,
  usage: ReadyUsage = PAGE,
  generation = 1,
): ShellFrameSession {
  return {
    controller: new AbortController(),
    element,
    generation,
    identity: {
      colorScheme: "light",
      entryPath: "screens/welcome",
      viewport: "mobile",
    },
    mounted: MOUNTED,
    ready: Promise.resolve(MOUNTED),
    source: "/welcome.html",
    status: "ready",
    usage,
    usageRevision: 0,
  };
}
