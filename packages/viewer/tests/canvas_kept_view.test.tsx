import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { act } from "@testing-library/react";

import type { CanvasStageHandle } from "@mokly/ui/canvas-stage";

import {
  DESKTOP_FRAME_SIZE,
  MOBILE_FRAME_SIZE,
} from "../src/shell/canvas_frame_size.js";
import { CanvasEntryStage } from "../src/shell/canvas_stage.js";
import { useShownCanvas } from "../src/shell/root_context.js";

import {
  fakeAdapter,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";

/** The room of each canvas's stage box, which happy-dom does not lay out. */
function layOutStages(t: TestContext): void {
  const room = { clientHeight: 804, clientWidth: 860 } as const;
  const element = HTMLElement.prototype;
  for (const name of Object.keys(room) as (keyof typeof room)[]) {
    const original = Object.getOwnPropertyDescriptor(element, name);
    Object.defineProperty(element, name, {
      configurable: true,
      get(this: HTMLElement) {
        return this.classList.contains("mbk-canvas-stage")
          ? room[name]
          : original?.get?.call(this);
      },
    });
    t.after(() => {
      if (original) Object.defineProperty(element, name, original);
    });
  }
}

/** A screen's section: the Desktop and the Mobile frame, or Mobile alone. */
function frames(
  path: string,
  colorScheme: "dark" | "light",
  mobileOnly = false,
) {
  const desktop = {
    ...DESKTOP_FRAME_SIZE,
    column: 0,
    key: "desktop",
    viewport: "desktop",
  } as const;
  const mobile = {
    ...MOBILE_FRAME_SIZE,
    column: 1,
    key: "mobile",
    viewport: "mobile",
  } as const;
  const shown = mobileOnly ? [{ ...mobile, column: 0 }] : [desktop, mobile];
  return shown.map((frame) => ({
    ...frame,
    frame: { screenPath: path, viewport: frame.viewport, colorScheme },
    node: <i />,
    row: 0,
  }));
}

/**
 * The routed entry's canvas, or none while the next entry loads. The
 * scheme names the shown frames, as the Frames filter does, and keeps their
 * sizes. The owner names the section, such as a variant set that shows each
 * of its variants, and is the entry itself by default.
 */
function Shell({
  mobileOnly = false,
  owner,
  path,
  scheme = "light",
  seen,
}: {
  mobileOnly?: boolean;
  owner?: string;
  path: string | undefined;
  scheme?: "dark" | "light";
  seen: { handle?: CanvasStageHandle | undefined };
}) {
  seen.handle = useShownCanvas()?.handle;
  if (path === undefined) return null;
  return (
    <CanvasEntryStage
      fitKey={`${owner ?? path}:${mobileOnly ? "mobile" : "both"}:${scheme}`}
      frames={frames(path, scheme, mobileOnly)}
      kind="screen"
      path={path}
      title={path}
    />
  );
}

function shownView(container: HTMLElement) {
  const world = container.querySelector<HTMLElement>(".mbk-canvas-world");
  return {
    place: world?.style.transform,
    zoom: world?.style.getPropertyValue("--mbk-canvas-zoom"),
  };
}

test("another screen of the same frames keeps the view, and the same screen's frames refit", (t) => {
  registerDom(t);
  layOutStages(t);
  const seen: { handle?: CanvasStageHandle | undefined } = {};
  const view = renderInShell(
    fakeAdapter().adapter,
    "screens/welcome",
    <Shell path="screens/welcome" seen={seen} />,
  );
  const fitted = shownView(view.container);
  act(() => seen.handle?.zoomTo(1));
  act(() => seen.handle?.panBy(30, -20, "reader"));
  const moved = shownView(view.container);
  assert.notDeepEqual(moved, fitted);

  // The next screen loads with no canvas, then keeps the view.
  view.rerender(<Shell path={undefined} seen={seen} />);
  view.rerender(<Shell path="screens/details" seen={seen} />);
  assert.deepEqual(shownView(view.container), moved);

  // The same screen's other frames fit, also with the same sizes.
  view.rerender(<Shell path="screens/details" scheme="dark" seen={seen} />);
  assert.deepEqual(shownView(view.container), fitted);
  act(() => seen.handle?.zoomTo(1));
  view.rerender(<Shell mobileOnly path="screens/details" seen={seen} />);
  assert.notEqual(shownView(view.container).zoom, "1");
  // A screen of other frames fits.
  act(() => seen.handle?.zoomTo(1));
  view.rerender(<Shell path="screens/welcome" seen={seen} />);
  assert.deepEqual(shownView(view.container), fitted);
  view.unmount();
});

test("the next screen fits after a move that the shell made, such as the sheet's pan", (t) => {
  registerDom(t);
  layOutStages(t);
  const seen: { handle?: CanvasStageHandle | undefined } = {};
  const view = renderInShell(
    fakeAdapter().adapter,
    "screens/welcome",
    <Shell path="screens/welcome" seen={seen} />,
  );
  const fitted = shownView(view.container);
  act(() => seen.handle?.panBy(0, -60, "host"));
  assert.notDeepEqual(shownView(view.container), fitted);
  view.rerender(<Shell path={undefined} seen={seen} />);
  view.rerender(<Shell path="screens/details" seen={seen} />);
  assert.deepEqual(shownView(view.container), fitted);
  view.unmount();
});

test("an entry that opens on the same section takes over the view, so its Frames filter refits", (t) => {
  registerDom(t);
  layOutStages(t);
  const seen: { handle?: CanvasStageHandle | undefined } = {};
  const set = "components/action";
  const view = renderInShell(
    fakeAdapter().adapter,
    set,
    <Shell owner={set} path={set} seen={seen} />,
  );
  const fitted = shownView(view.container);
  act(() => seen.handle?.panBy(30, -20, "reader"));
  const moved = shownView(view.container);
  // Another variant of the set keeps the section, so nothing refits.
  const variant = `${set}/disabled`;
  view.rerender(<Shell owner={set} path={variant} seen={seen} />);
  assert.deepEqual(shownView(view.container), moved);
  view.rerender(<Shell owner={set} path={variant} scheme="dark" seen={seen} />);
  assert.deepEqual(shownView(view.container), fitted);
  view.unmount();
});
