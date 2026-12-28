/**
 * A highlight layer that outlives its geometry scheduler reports the failures
 * of the new scheduler too: no two schedulers share a cycle number.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, render } from "@testing-library/react";
import { Activity } from "react";

import type { MountedFrame } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import { ShellFrameRegistry } from "../src/shell/frame_registry.js";
import { ShellRootProvider } from "../src/shell/root_context.js";
import {
  ViewerInspectionLayer,
  type ViewerInspectionPresentation,
} from "../src/viewer/inspection_layer.js";

import { registerDom } from "./canvas_frame_fixture.js";
import { settle } from "./frame_element_page_fixture.js";
import { adapter } from "./frame_inspection_fixture.js";
import { Root } from "./host_highlight_fixture.js";
import {
  drawnFrame,
  frameSession,
  PAGE,
  PRIMARY,
} from "./label_places_fixture.js";

const presentation: ViewerInspectionPresentation = {
  kind: "instances",
  instances: [
    {
      screenPath: "screens/welcome",
      viewport: "mobile",
      colorScheme: "light",
      key: PRIMARY,
    },
  ],
};

/** A registry of one frame, each of whose boundary lists fails. */
function failingRegistry(t: TestContext): ShellFrameRegistry {
  const registry = new ShellFrameRegistry(adapter);
  const session = frameSession(
    drawnFrame(t, { left: 0, scale: 1, top: 0 }),
    PAGE,
    registry.nextGeneration(),
  );
  const mounted: MountedFrame = {
    ...session.mounted!,
    async listInstanceBoundaries() {
      throw new FrameError("limit");
    },
  };
  registry.add({ ...session, mounted, ready: Promise.resolve(mounted) });
  return registry;
}

/** Draw one highlight over the registry, in an Activity that can hide it. */
function highlightLayer(t: TestContext) {
  let unmount = () => {};
  t.after(() => unmount());
  registerDom(t);
  const errors: unknown[] = [];
  const layer = (registry: ShellFrameRegistry, mode: "hidden" | "visible") => (
    <ShellRootProvider>
      <Root>
        <Activity mode={mode}>
          <ViewerInspectionLayer
            model={{ components: [] }}
            onError={(error) => errors.push(error)}
            onRelisted={() => undefined}
            onSelect={() => undefined}
            onUnavailable={() => undefined}
            presentation={presentation}
            registry={registry}
          />
        </Activity>
      </Root>
    </ShellRootProvider>
  );
  const view = render(<></>);
  unmount = view.unmount;
  return {
    errors,
    async draw(
      registry: ShellFrameRegistry,
      mode: "hidden" | "visible" = "visible",
    ) {
      act(() => view.rerender(layer(registry, mode)));
      await settle();
    },
  };
}

test("a highlight reports a failure again after a React Activity hid and showed it", async (t) => {
  const { draw, errors } = highlightLayer(t);
  const registry = failingRegistry(t);
  await draw(registry);
  const before = errors.length;
  await draw(registry, "hidden");
  await draw(registry);
  assert.deepEqual({ before, after: errors.length }, { before: 1, after: 2 });
});

test("a highlight reports a failure of a new frame registry after one of the old registry", async (t) => {
  const { draw, errors } = highlightLayer(t);
  await draw(failingRegistry(t));
  const before = errors.length;
  await draw(failingRegistry(t));
  assert.deepEqual({ before, after: errors.length }, { before: 1, after: 2 });
});
