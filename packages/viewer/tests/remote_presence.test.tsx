import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import type { RemoteCursor, StagePointer, ViewerPerson } from "../src/index.js";

import { DESKTOP, HOME, stageViewer } from "./stage_presence_fixture.js";

const maya: ViewerPerson = {
  color: 1,
  id: "maya",
  kind: "person",
  name: "Maya Chen",
};
const sam: ViewerPerson = { color: 2, id: "sam", kind: "person", name: "Sam" };

function cursor(
  id: string,
  person: ViewerPerson,
  pointer: Omit<StagePointer, "frame">,
): RemoteCursor {
  return { id, person, pointer: { frame: DESKTOP, ...pointer } };
}

/**
 * HOME at zoom 1 on the 1800 × 1100 stage, whose section's origin is
 * (21, 85), so Desktop · Light's area starts at (43, 149) on the stage, and
 * whose desktop document reports the reader's scroll of 100px down.
 */
async function scrolledHome(t: TestContext) {
  const viewer = await stageViewer(t, HOME);
  const desktop = viewer.mounts.find(({ url }) =>
    url.pathname.endsWith(".desktop.html"),
  );
  assert.ok(desktop?.onEvent);
  const report = desktop.onEvent;
  return {
    ...viewer,
    scroll: () =>
      act(() =>
        report({
          type: "canvas-pointer",
          x: null,
          y: null,
          scrollX: 0,
          scrollY: 100,
        }),
      ),
  };
}

/** Each pointer that the stage draws: its tag and the place of its tip. */
function drawnCursors(canvas: HTMLElement) {
  return [
    ...canvas.querySelectorAll<HTMLElement>(".mbk-canvas-cursor-place"),
  ].map((place) => [place.textContent, place.style.left, place.style.top]);
}

test("a pointer over a frame stands at its document point less the reader's own scroll, at the reader's zoom", async (t) => {
  const { canvas, handle, nextFrame, present, scroll } = await scrolledHome(t);
  present({
    remoteCursors: [cursor("maya-tab", maya, { x: 200, y: 300, dx: 0, dy: 0 })],
  });
  // A frame whose document has not reported its pointer takes no part.
  assert.deepEqual(drawnCursors(canvas), []);
  scroll();
  // 43 + 200, and 149 + 300 - 100.
  assert.deepEqual(drawnCursors(canvas), [["Maya Chen", "243px", "349px"]]);
  act(() =>
    handle.current!.setStageView({ frame: DESKTOP, zoom: 0.5, x: 640, y: 400 }),
  );
  nextFrame();
  // The frame's point (640, 400) stands at the stage's centre (900, 550), so
  // the area starts at (580, 350): 580 + 200 / 2, and 350 + 200 / 2.
  assert.deepEqual(drawnCursors(canvas), [["Maya Chen", "680px", "450px"]]);
});

test("a pointer beside its frame keeps its offset in screen pixels, shortened to the gap before the next frame", async (t) => {
  const { canvas, present, scroll } = await scrolledHome(t);
  scroll();
  present({
    remoteCursors: [
      cursor("maya-tab", maya, { x: 1280, y: 300, dx: 30, dy: 0 }),
      cursor("sam-tab", sam, { x: 1280, y: 300, dx: 80, dy: -40 }),
    ],
  });
  // Mobile · Light stands 44px right of Desktop · Light's edge at 1323, and
  // no frame stands above it.
  assert.deepEqual(drawnCursors(canvas), [
    ["Maya Chen", "1353px", "349px"],
    ["Sam", "1367px", "309px"],
  ]);
});

test("a pointer hides outside the part of the document that its frame shows and outside the stage", async (t) => {
  const { canvas, handle, nextFrame, present, scroll } = await scrolledHome(t);
  scroll();
  present({
    remoteCursors: [
      cursor("maya-tab", maya, { x: 200, y: 50, dx: 0, dy: 0 }),
      cursor("sam-tab", sam, { x: 1200, y: 700, dx: 0, dy: 0 }),
      {
        id: "maya-phone",
        person: maya,
        pointer: {
          frame: { ...DESKTOP, viewport: "mobile" },
          x: 10,
          y: 10,
          dx: 0,
          dy: 0,
        },
      },
    ],
  });
  // Maya's point lies above the reader's scroll, and the mobile frame takes
  // no part.
  assert.deepEqual(drawnCursors(canvas), [["Sam", "1243px", "749px"]]);
  act(() =>
    handle.current!.setStageView({ frame: DESKTOP, zoom: 2, x: 100, y: 200 }),
  );
  nextFrame();
  // Sam's point now stands at 678 + 22 + 1200 × 2 = 3100, past the stage.
  assert.deepEqual(drawnCursors(canvas), []);
});

test("a reader stands once on the row of their entry, and the reader of a variant on its parent's row", async (t) => {
  const { present, viewer } = await stageViewer(t, HOME);
  present({
    readers: [
      { person: maya, screenPath: HOME },
      { person: sam, screenPath: `${HOME}/empty` },
      { person: maya, screenPath: `${HOME}/empty` },
      { person: sam, screenPath: "product/browse/details" },
    ],
  });
  const readersOf = (path: string) =>
    [
      ...(viewer.container.querySelector(
        `[data-entry-id="${path}"] .mbk-row-readers`,
      )?.children ?? []),
    ].map((avatar) => avatar.textContent);
  assert.deepEqual(readersOf(HOME), ["MC", "S"]);
  assert.deepEqual(readersOf("product/browse/details"), ["S"]);
  assert.deepEqual(readersOf("components/action"), []);
});

test("other readers' selections of one frame stand together, each person once", async (t) => {
  const { present, viewer } = await stageViewer(t, HOME);
  // Inspect draws the selections of other readers, and an entry opens on
  // Browse.
  fireEvent.click(viewer.getByRole("tab", { name: "Inspect" }));
  present({
    remoteSelections: [
      { id: "maya-tab", person: maya, selection: { frame: DESKTOP } },
      { id: "sam-tab", person: sam, selection: { frame: DESKTOP } },
      { id: "maya-tab-2", person: maya, selection: { frame: DESKTOP } },
    ],
  });
  const selected = viewer
    .getAllByRole("img")
    .map((image) => image.getAttribute("aria-label") ?? "")
    .filter((name) => name.includes(" selected "));
  const [name] = selected;
  assert.equal(selected.length, 1);
  assert.ok(name !== undefined);
  assert.match(name, /^Maya Chen and Sam selected \S/u);
  const selection = viewer.getByRole("img", { name });
  assert.equal(selection.getAttribute("data-canvas-selection"), "frame");
  assert.equal(
    selection.querySelectorAll(".mbk-canvas-selection-ring").length,
    2,
  );
  assert.equal(selection.textContent, "Maya ChenSam");
  // The selection stands on the desktop frame alone.
  const frame = selection.closest(".mbk-canvas-frame");
  assert.equal(
    frame
      ?.querySelector("iframe[data-workspace-frame]")
      ?.getAttribute("data-workspace-frame"),
    "desktop",
  );
});
