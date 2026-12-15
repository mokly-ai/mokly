import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";

import type { FrameEvent } from "@mokly/frame";

import { DESKTOP_FRAME_SIZE } from "../src/shell/canvas_frame_size.js";
import { CanvasLiveFrame } from "../src/shell/canvas_live_frame.js";
import type { EmbeddedShellEnvironment } from "../src/shell/store_host.js";

import {
  canvasPlans,
  fakeAdapter,
  ORIGIN,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";
import { flush } from "./data_fakes.js";

const PATH = "product/browse/home";

/** An embedded viewer's host that records each tab it opens. */
function recordingHost(opened: unknown[][]): EmbeddedShellEnvironment {
  return {
    baseUrl: new URL(ORIGIN),
    controlled: false,
    events: () => ({}),
    onNavigation: () => undefined,
    open: (...call) => {
      opened.push(call);
      return null;
    },
    selection: {
      colorScheme: "light",
      screenPath: PATH,
      search: "",
      tags: [],
      view: "all",
      viewport: "both",
    },
  };
}

/** Set whether the reader acted on the page within the activation window. */
function readerActive(isActive: boolean): void {
  Object.defineProperty(navigator, "userActivation", {
    configurable: true,
    value: { hasBeenActive: true, isActive },
  });
}

test("the embedded viewer opens the tab that a frame link asks for after a reader action", async (t) => {
  registerDom(t);
  const [plan] = canvasPlans(PATH);
  assert.ok(plan);
  const { adapter, mounts } = fakeAdapter();
  const opened: unknown[][] = [];
  const view = renderInShell(
    adapter,
    PATH,
    <CanvasLiveFrame
      hasDarkFragments={false}
      plan={plan}
      size={DESKTOP_FRAME_SIZE}
    />,
    "",
    undefined,
    recordingHost(opened),
  );
  const emit = (event: FrameEvent) => act(() => mounts[0]!.onEvent!(event));
  const external: FrameEvent = {
    type: "external-link",
    url: "https://example.com/docs",
  };
  try {
    await act(flush);
    assert.equal(mounts.length, 1);
    readerActive(true);
    emit(external);
    emit({
      type: "navigation",
      navigation: {
        screenPath: PATH,
        fragment: "section",
        target: { kind: "blank" },
        activation: "primary",
      },
    });
    assert.deepEqual(opened, [
      ["https://example.com/docs", "_blank", "noopener,noreferrer"],
      [`${ORIGIN}/view/${PATH}/?fragment=section`, "_blank", "noopener"],
    ]);
    // A message that no recent reader action backs opens nothing.
    readerActive(false);
    emit(external);
    emit({
      type: "navigation",
      navigation: {
        screenPath: PATH,
        target: { kind: "named", name: "preview" },
        activation: "primary",
      },
    });
    assert.equal(opened.length, 2);
  } finally {
    view.unmount();
  }
});
