/**
 * The chosen copy from each input that gives one, in a viewer with a map
 * read: a frame click, the host's `scrollToInstance`, and a press on a
 * highlight label. Each test reads the outline that the canvas draws for the
 * chosen copy. The Badge renders in a Panel's slot as copy `r-3` and in a
 * Frame's slot as copy `r-6`.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import type { Box, InstanceBoundary } from "@mokly/frame";

import {
  BADGE,
  CARD,
  checkedCopiesPage,
  FRAME,
  PANEL,
} from "./copies_fixture.js";
import { flush } from "./data_fakes.js";
import { elementHost } from "./frame_element_host_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

const FIRST: Box = { x: 10, y: 20, width: 30, height: 10 };
const LATER: Box = { x: 40, y: 120, width: 50, height: 20 };
const WHOLE: Box = { x: 0, y: 0, width: 300, height: 200 };

/** The page's boundary list, where each copy of the Badge shows or not. */
function boundaries(first: boolean, later: boolean): InstanceBoundary[] {
  return [
    ...[
      [CARD, "r-0"],
      [PANEL, "r-1"],
      [FRAME, "r-4"],
    ].map(([key, id]) => ({
      key: key!,
      ranges: [{ id: id!, boxes: [WHOLE] }],
    })),
    {
      key: BADGE,
      ranges: [
        { id: "r-3", boxes: first ? [FIRST] : [] },
        { id: "r-6", boxes: later ? [LATER] : [] },
      ],
    },
  ];
}

/** A viewer of the page in Inspect, whose desktop frame lists `list()`. */
async function copiesHost(
  t: Parameters<typeof elementHost>[0],
  list: () => readonly InstanceBoundary[],
  check: () => Promise<void> = async () => undefined,
) {
  const scrolls: string[] = [];
  const mounted = elementMount(check);
  mounted.listInstanceBoundaries = async () => list();
  mounted.scrollTo = async (key) => {
    scrolls.push(key);
  };
  const page = checkedCopiesPage();
  const host = await elementHost(t, { mounted, page, tab: "Inspect" });
  /** The box of the instance outline that the canvas draws. */
  const outline = (): Box | undefined => {
    const drawn = host.rendered.container.querySelector<HTMLElement>(
      '[data-canvas-selection="instance"]',
    );
    const value = (name: string) =>
      Number(drawn?.style.getPropertyValue(`--mbk-selection-${name}`));
    return drawn
      ? {
          x: value("x"),
          y: value("y"),
          width: value("width"),
          height: value("height"),
        }
      : undefined;
  };
  const click = async (element: number) => {
    host.emit({ type: "click", key: BADGE, boxes: [], element });
    await act(flush);
  };
  return { ...host, click, outline, scrolls };
}

test("a frame click gives the first copy before the runtime check passes, and the copy that holds the clicked element after it", async (t) => {
  const check = deferred<void>();
  const host = await copiesHost(
    t,
    () => boundaries(true, true),
    () => check.promise,
  );
  await host.click(4);
  assert.deepEqual(host.outline(), FIRST);
  check.resolve();
  await act(flush);
  await host.click(4);
  assert.deepEqual(host.outline(), LATER);
});

test("the host's scrollToInstance on the selected instance moves the chosen copy to the copy that shows after the scroll", async (t) => {
  let later = false;
  const host = await copiesHost(t, () => boundaries(!later, true));
  await host.click(2);
  assert.deepEqual(host.outline(), FIRST);
  later = true;
  await act(() =>
    host.handle().scrollToInstance({ ...host.instance, key: BADGE }),
  );
  await act(flush);
  assert.deepEqual(host.outline(), LATER);
  // A scroll to another instance leaves the selection and its copy.
  later = false;
  await act(() =>
    host.handle().scrollToInstance({ ...host.instance, key: CARD }),
  );
  await act(flush);
  assert.deepEqual(host.outline(), LATER);
  assert.deepEqual(host.scrolls, [BADGE, CARD]);
});

test("a press on the highlight label of a key whose first copy shows no box selects the later copy at whose box the label stands", async (t) => {
  const host = await copiesHost(t, () => boundaries(false, true));
  const toggle = host.rendered.getByRole("switch", {
    name: "Highlight components",
  });
  await act(async () => {
    fireEvent.click(toggle);
    await flush();
  });
  const label = host.rendered.baseElement.querySelector<HTMLElement>(
    `[data-mokly-label-layer] [data-instance-key="${BADGE}"]`,
  );
  assert.ok(label);
  await act(async () => {
    fireEvent.click(label);
    await flush();
  });
  assert.deepEqual(host.outline(), LATER);
});
