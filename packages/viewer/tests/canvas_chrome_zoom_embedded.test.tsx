import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";

import { DESKTOP_FRAME_SIZE } from "../src/shell/canvas_frame_size.js";
import { CanvasEntryStage } from "../src/shell/canvas_stage.js";
import { useShellRoot } from "../src/shell/root_context.js";

import {
  fakeAdapter,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";

/**
 * The root of an embedded shell: a panel beside the routed canvas, as the
 * chrome of the shell.
 */
function Root() {
  const root = useShellRoot();
  const frame = {
    ...DESKTOP_FRAME_SIZE,
    column: 0,
    frame: {
      colorScheme: "light",
      screenPath: "screens/welcome",
      viewport: "desktop",
    },
    key: "desktop",
    row: 0,
  } as const;
  return (
    <div ref={root?.ref}>
      <nav data-testid="panel" />
      <CanvasEntryStage
        fitKey="screens/welcome"
        frames={[{ ...frame, node: <i /> }]}
        kind="screen"
        path="screens/welcome"
        title="Welcome"
      />
    </div>
  );
}

/**
 * Dispatch a wheel with Ctrl on an element and return it. happy-dom's
 * `WheelEvent` drops the modifier keys of its init, so the event takes Ctrl
 * as its own field.
 */
function zoomWheel(on: Element): WheelEvent {
  const event = new WheelEvent("wheel", {
    bubbles: true,
    cancelable: true,
    deltaY: -20,
  });
  Object.defineProperty(event, "ctrlKey", { value: true });
  act(() => {
    on.dispatchEvent(event);
  });
  return event;
}

test("an embedded shell takes the zoom wheel over its own chrome, and the host page keeps its zoom", (t) => {
  registerDom(t);
  const host = document.createElement("header");
  document.body.append(host);
  const view = renderInShell(
    fakeAdapter().adapter,
    "screens/welcome",
    <Root />,
  );
  const panel = view.container.querySelector('[data-testid="panel"]');
  assert.ok(panel);
  assert.equal(zoomWheel(panel).defaultPrevented, true);
  assert.equal(zoomWheel(host).defaultPrevented, false);
  view.unmount();
});
