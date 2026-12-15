import assert from "node:assert/strict";
import { test } from "node:test";

import { act, render } from "@testing-library/react";
import { useLayoutEffect, useState } from "react";

import type { MountedFrame } from "@mokly/frame";

import type { RemoteSelection } from "../src/index.js";
import {
  ShellFrameRegistryProvider,
  useOptionalShellFrameRegistry,
  type ShellFrameRegistry,
  type ShellFrameSession,
} from "../src/shell/frame_registry.js";
import { remoteSelectionOverlay } from "../src/shell/remote_selections.js";

import { canvasPlans, registerDom } from "./canvas_frame_fixture.js";
import { firstKey, model } from "./instance_box_model_fixture.js";
import { DESKTOP, HOME } from "./stage_presence_fixture.js";

/** A mounted desktop frame of HOME whose ready usage holds `firstKey`. */
function measuredSession(registry: ShellFrameRegistry): ShellFrameSession {
  const mounted: MountedFrame = {
    boxModel: async () => model,
    dispose() {},
    async highlight() {},
    async listInstanceBoundaries() {
      return [];
    },
    async scrollTo() {},
    subscribe: () => () => {},
  };
  return {
    controller: new AbortController(),
    element: document.createElement("iframe"),
    generation: registry.nextGeneration(),
    identity: { entryPath: HOME, viewport: "desktop", colorScheme: "light" },
    mounted,
    ready: Promise.resolve(mounted),
    source: `/${HOME}.desktop.html`,
    status: "ready",
    usage: {
      status: "ready",
      instances: [
        {
          key: firstKey,
          componentId: "action",
          id: "action-0",
          order: 0,
          owner: { kind: "entry" },
          props: {},
          propsKey: "c".repeat(64),
        },
      ],
      ranges: [
        { id: "r-0", target: { kind: "instance", instanceKey: firstKey } },
      ],
      slots: [],
    },
    usageRevision: 0,
  };
}

const selections: readonly RemoteSelection[] = [
  {
    id: "maya-tab",
    person: { color: 1, id: "maya", kind: "person", name: "Maya Chen" },
    selection: { frame: DESKTOP, key: firstKey },
  },
];

test("another reader's selection of an instance stands at the instance's measured box, and hides while the frame's usage lacks it", async (t) => {
  registerDom(t);
  const plan = canvasPlans(HOME).find(
    (candidate) =>
      candidate.viewport === "desktop" && candidate.scheme === "light",
  );
  assert.ok(plan);
  let session: ShellFrameSession | undefined;
  let registry: ShellFrameRegistry | undefined;
  function Frame() {
    const shown = useOptionalShellFrameRegistry();
    const [mounted] = useState(() => shown && measuredSession(shown));
    useLayoutEffect(() => {
      if (!shown || !mounted) return;
      registry = shown;
      session = mounted;
      shown.add(mounted);
    }, [mounted, shown]);
    return remoteSelectionOverlay({
      nameOf: () => "Action",
      plan: plan!,
      selections,
      session: mounted,
      size: { width: 1280, height: 800 },
    });
  }
  const view = render(
    <ShellFrameRegistryProvider>
      <Frame />
    </ShellFrameRegistryProvider>,
  );
  await act(async () => {});
  assert.deepEqual(
    view.queryAllByRole("img").map((image) => image.getAttribute("aria-label")),
    ["Maya Chen selected Action"],
  );
  const selection = view.getByRole("img", {
    name: "Maya Chen selected Action",
  });
  assert.deepEqual(
    ["x", "y", "width", "height"].map((side) =>
      selection.style.getPropertyValue(`--mbk-selection-${side}`),
    ),
    ["10", "20", "160.4", "40.6"],
  );
  assert.ok(session && registry);
  const shownSession = session;
  shownSession.usage = {
    status: "ready",
    instances: [],
    ranges: [],
    slots: [],
  };
  shownSession.usageRevision += 1;
  await act(async () => registry!.changed());
  assert.equal(view.queryAllByRole("img").length, 0);
});
