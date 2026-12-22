/**
 * A pan or a zoom of the canvas refreshes the frames' geometry once for each
 * animation frame. The workspace, which holds the whole right panel and the
 * canvas, does not render again for a new measurement: only the drawn
 * highlight, which listens for it, renders again.
 */

import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, cleanup, render } from "@testing-library/react";
import { useRef, useState } from "react";

import type { ShellFrameGeometryController } from "../src/shell/frame_geometry_controller.js";
import {
  ShellFrameRegistryProvider,
  useOptionalShellFrameRegistry,
  type ShellFrameRegistry,
  type ShellFrameSession,
} from "../src/shell/frame_registry.js";
import { ShellRootProvider, useShellRoot } from "../src/shell/root_context.js";
import {
  useGeometryCycle,
  useWorkspaceInspectionGeometry,
} from "../src/shell/workspace_inspection_geometry.js";

import { flush } from "./data_fakes.js";
import { unregisterDom } from "./dom_teardown.js";

before(() => GlobalRegistrator.register());
after(unregisterDom);

const renders = { listener: 0, workspace: 0 };
let shown: { registry: ShellFrameRegistry | undefined } = {
  registry: undefined,
};

function Listener({
  geometry,
  listening,
}: {
  geometry: ShellFrameGeometryController | undefined;
  listening: boolean;
}) {
  useGeometryCycle(geometry, listening);
  renders.listener += 1;
  return null;
}

function Workspace({ listening }: { listening: boolean }) {
  renders.workspace += 1;
  const root = useShellRoot();
  shown.registry = useOptionalShellFrameRegistry();
  const demand = useRef<readonly ShellFrameSession[]>([]);
  const [, setFailed] = useState(false);
  const geometry = useWorkspaceInspectionGeometry(
    root?.element,
    demand,
    setFailed,
  );
  return (
    <div ref={root?.ref}>
      <Listener geometry={geometry} listening={listening} />
    </div>
  );
}

function view(listening: boolean) {
  return (
    <ShellRootProvider>
      <ShellFrameRegistryProvider>
        <Workspace listening={listening} />
      </ShellFrameRegistryProvider>
    </ShellRootProvider>
  );
}

test("a geometry refresh renders the listening highlight again, not the workspace", async (t) => {
  t.after(cleanup);
  renders.workspace = 0;
  renders.listener = 0;
  shown = { registry: undefined };
  const rendered = render(view(false));
  await act(flush);
  const registry = shown.registry;
  assert.ok(registry);
  const refresh = async () => {
    const workspace = renders.workspace;
    const listener = renders.listener;
    await act(async () => {
      registry.refreshGeometry();
      await flush();
    });
    return {
      listener: renders.listener - listener,
      workspace: renders.workspace - workspace,
    };
  };

  assert.deepEqual(await refresh(), { listener: 0, workspace: 0 });

  rendered.rerender(view(true));
  await act(flush);
  assert.deepEqual(await refresh(), { listener: 1, workspace: 0 });
});
