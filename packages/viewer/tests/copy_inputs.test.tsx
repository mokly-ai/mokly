/**
 * The chosen copy from each input that gives one, in a viewer whose frame
 * lists its layers: a frame click, the host's `scrollToInstance`, a press on
 * a highlight label, and a press on a row of the Layers tree. Each test reads
 * the outline that the canvas draws for the chosen copy. The Badge renders
 * in a Panel's slot as copy `r-3` and in a Frame's slot as copy `r-6`.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import type { Box, ElementLayers, InstanceBoundary } from "@mokly/frame";

import {
  BADGE,
  CARD,
  FRAME,
  listedCopiesPage,
  PANEL,
  textCopyPage,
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

/**
 * A viewer of the page in Inspect, whose desktop frame lists `list()`. The
 * frame's list of its layers answers `layers()`, and its scroll to a key
 * records the key and answers `scrollTo(key)`.
 */
async function copiesHost(
  t: Parameters<typeof elementHost>[0],
  list: () => readonly InstanceBoundary[],
  {
    page = listedCopiesPage(),
    layers = async () => page.list,
    scrollTo = async () => undefined,
  }: {
    page?: ReturnType<typeof listedCopiesPage>;
    layers?: () => Promise<ElementLayers>;
    scrollTo?: (key: string) => Promise<void>;
  } = {},
) {
  const scrolls: (string | number)[] = [];
  const mounted = elementMount(layers);
  mounted.listInstanceBoundaries = async () => list();
  mounted.scrollTo = async (key) => {
    scrolls.push(key);
    await scrollTo(key);
  };
  mounted.scrollToElement = async (element) => {
    scrolls.push(element);
  };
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

test("a frame click gives the first copy before the first list settles, and the copy that holds the clicked element after it", async (t) => {
  const page = listedCopiesPage();
  const listed = deferred<void>();
  const host = await copiesHost(t, () => boundaries(true, true), {
    page,
    layers: async () => {
      await listed.promise;
      return page.list;
    },
  });
  // The later copy's `b` has the session id 5.
  await host.click(5);
  assert.deepEqual(host.outline(), FIRST);
  listed.resolve();
  await act(flush);
  // The click names the later copy, which holds the clicked element, so the
  // selection moves to that copy.
  await host.click(5);
  assert.deepEqual(host.outline(), LATER);
});

test("the host's scrollToInstance on the selected instance moves the chosen copy, once the scroll resolves, to the copy that shows then", async (t) => {
  // The page shows only the later copy once the held scroll to the Badge
  // resolves.
  let later = false;
  const held = deferred<void>();
  const host = await copiesHost(t, () => boundaries(!later, true), {
    scrollTo: async (key) => {
      if (key !== BADGE) return;
      await held.promise;
      later = true;
    },
  });
  // The first copy's `b` has the session id 3.
  await host.click(3);
  assert.deepEqual(host.outline(), FIRST);
  const scroll = host
    .handle()
    .scrollToInstance({ ...host.instance, key: BADGE });
  await act(flush);
  assert.deepEqual(host.outline(), FIRST);
  held.resolve();
  await act(() => scroll);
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

test("a host scrollToInstance that fails rejects and leaves the chosen copy as it is", async (t) => {
  const host = await copiesHost(t, () => boundaries(true, true), {
    scrollTo: async () => {
      throw new Error("The frame is gone.");
    },
  });
  await host.click(5);
  assert.deepEqual(host.outline(), LATER);
  await act(() =>
    assert.rejects(
      host.handle().scrollToInstance({ ...host.instance, key: BADGE }),
    ),
  );
  await act(flush);
  assert.deepEqual(host.outline(), LATER);
});

test("a press on the Layers row of a later copy that holds no element selects that copy and scrolls the page to the element after its place", async (t) => {
  const host = await copiesHost(t, () => boundaries(true, true), {
    page: textCopyPage(),
  });
  const { rendered } = host;
  /** Open a row of the tree with its disclosure, as a press there does. */
  const open = async (name: RegExp) => {
    const row = rendered.getByRole("treeitem", { name });
    const disclosure = row.querySelector("[data-layer-disclosure]");
    assert.ok(disclosure);
    await act(async () => {
      fireEvent.click(disclosure);
      await flush();
    });
  };
  // The default depth closes every component row. The catalogue has no
  // entry of these components, so each row names its path.
  await open(/card · main/);
  await open(/frame · inner/);
  // The Panel stays closed, so the one Badge row is the Frame's copy.
  const badge = rendered.getByRole("treeitem", { name: /badge · new/ });
  await act(async () => {
    fireEvent.click(badge);
    await flush();
  });
  assert.equal(
    rendered.getByRole("treeitem", { selected: true }).textContent,
    "components/badge · new",
  );
  // The `i` that the Frame's slot holds after the copy, session id 5.
  assert.deepEqual(host.scrolls, [5]);
  assert.deepEqual(host.outline(), LATER);
});

test("a press on the highlight label of a key whose first copy shows no box selects the later copy at whose box the label stands", async (t) => {
  const host = await copiesHost(t, () => boundaries(false, true));
  // The switch stands in the Browse tab, and a label press selects Inspect.
  await act(async () => {
    fireEvent.click(host.rendered.getByRole("tab", { name: "Browse" }));
    await flush();
  });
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
