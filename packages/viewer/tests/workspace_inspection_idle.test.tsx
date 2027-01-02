/**
 * The workspace's highlight on an entry without views, such as a page: it
 * hears no frame and measures nothing, and it still ends a highlight that
 * was on when the last view went.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, render } from "@testing-library/react";
import { useLayoutEffect } from "react";

import {
  ShellFrameRegistryProvider,
  ShellFrameRegistry,
  useOptionalShellFrameRegistry,
} from "../src/shell/frame_registry.js";
import {
  ShellRootProvider,
  useShellRoot,
  type ShellElements,
} from "../src/shell/root_context.js";
import type { InspectedView } from "../src/shell/workspace_data.js";
import { useWorkspaceInspection } from "../src/shell/workspace_inspection.js";
import type { WorkspaceInspectionResult } from "../src/shell/workspace_inspection_runtime.js";

import { registerDom } from "./canvas_frame_fixture.js";
import { workspace } from "./canvas_workspace_fixture.js";
import { flush } from "./data_fakes.js";
import { adapter } from "./frame_inspection_fixture.js";
import { PAGE, pageSession } from "./highlight_focus_fixture.js";

const DATA = workspace("components/action", true);

const VIEWS: InspectedView[] = [
  {
    viewport: "desktop",
    colorScheme: "light",
    path: DATA.entry.path,
    usage: {
      viewport: "desktop",
      colorScheme: "light",
      instances: PAGE.instances,
      slots: PAGE.slots,
      ranges: PAGE.ranges,
      styles: [],
      resources: [],
    },
  },
];
const NO_VIEWS: InspectedView[] = [];

type FrameListener = Parameters<ShellFrameRegistry["subscribeEvents"]>[0];

/** What the test reads of the hook after each render. */
interface Seen {
  elements?: ShellElements;
  registry?: ShellFrameRegistry;
  renders: number;
  result?: WorkspaceInspectionResult;
}

function Highlight({
  committed,
  seen,
  views,
}: {
  committed: (() => void) | undefined;
  seen: Seen;
  views: InspectedView[];
}) {
  const root = useShellRoot();
  const registry = useOptionalShellFrameRegistry();
  assert.ok(root && registry);
  seen.elements = root.elements;
  seen.registry = registry;
  seen.renders += 1;
  seen.result = useWorkspaceInspection({
    owner: "entry",
    browse: true,
    canvas: {
      mode: "browse",
      picks: { sessions: new Map(), state: { selected: undefined } },
    },
    comparisonActive: false,
    data: DATA,
    delivery: { status: "ready" },
    highlightRef: { current: null },
    invalidSelection: false,
    views,
    workspaceRef: root.elements.main,
  });
  useLayoutEffect(() => committed?.(), [committed]);
  return <div ref={root.ref} />;
}

/** The hook over the page's one ready frame, first with `views`. */
async function hosted(t: TestContext, views: InspectedView[]) {
  // The view unmounts before the DOM goes, as the hooks run in this order.
  let unmount = () => {};
  t.after(() => unmount());
  registerDom(t);
  const seen: Seen = { renders: 0 };
  const view = (shown: InspectedView[], committed?: () => void) => (
    <ShellRootProvider>
      <ShellFrameRegistryProvider adapter={adapter}>
        <Highlight committed={committed} seen={seen} views={shown} />
      </ShellFrameRegistryProvider>
    </ShellRootProvider>
  );
  const rendered = render(view(views));
  unmount = rendered.unmount;
  const { elements, registry } = seen;
  assert.ok(elements && registry);
  const session = pageSession(registry, DATA.entry.path);
  await act(flush);
  const show = async (shown: InspectedView[], committed?: () => void) => {
    rendered.rerender(view(shown, committed));
    await act(flush);
  };
  return { elements, registry, seen, session, show };
}

test("without views the highlight hears no frame and no pick, measures no geometry, and leaves Escape alone, also after its views went", async (t) => {
  let listeners = 0;
  const subscribe = ShellFrameRegistry.prototype.subscribeEvents;
  // Counted from the first render, which could already subscribe.
  t.mock.method(
    ShellFrameRegistry.prototype,
    "subscribeEvents",
    function (this: ShellFrameRegistry, listener: FrameListener) {
      const stop = subscribe.call(this, listener);
      listeners += 1;
      return () => {
        listeners -= 1;
        stop();
      };
    },
  );
  const { elements, registry, seen, show } = await hosted(t, NO_VIEWS);
  let cycles = 0;
  t.after(registry.geometry.subscribe(() => (cycles += 1)));
  const rendersAt = async (change: () => void) => {
    const before = seen.renders;
    await act(async () => {
      change();
      await flush();
    });
    return seen.renders > before;
  };
  const work = async () => {
    const before = cycles;
    return {
      frame: await rendersAt(() => registry.changed()),
      geometry: await rendersAt(() => registry.refreshGeometry()).then(
        () => cycles > before,
      ),
      pick: await rendersAt(() =>
        registry.inspection.release(registry.inspection.claim("pick")),
      ),
      escape: elements.keyActions.endHighlight !== undefined,
      listeners,
    };
  };
  const idle = {
    frame: false,
    geometry: false,
    pick: false,
    escape: false,
    listeners: 0,
  };
  assert.deepEqual(await work(), idle);
  await show(VIEWS);
  assert.deepEqual(await work(), {
    frame: true,
    geometry: true,
    pick: true,
    escape: true,
    listeners: 1,
  });
  await show(NO_VIEWS);
  assert.deepEqual(await work(), idle);
});

test("without views a frame or a pick that changes in the same commit renders the highlight once", async (t) => {
  const { registry, seen, show } = await hosted(t, NO_VIEWS);
  const rendersWith = async (views: InspectedView[], change: () => void) => {
    const before = seen.renders;
    await show(views, change);
    return seen.renders - before;
  };
  // A reading frame is replaced as its page commits, as at a scheme change.
  assert.equal(await rendersWith(NO_VIEWS, () => registry.changed()), 1);
  assert.equal(
    await rendersWith(NO_VIEWS, () => void registry.inspection.claim("pick")),
    1,
  );
});

test("a highlight ends and releases its frames when the entry's last view goes", async (t) => {
  const { registry, seen, session, show } = await hosted(t, VIEWS);
  await act(async () => {
    seen.result?.toggle();
    await flush();
  });
  assert.equal(seen.result?.highlighting, true);
  assert.equal(registry.inspection.getSnapshot().active?.kind, "workspace");
  await show(NO_VIEWS);
  assert.equal(seen.result?.highlighting, false);
  assert.equal(registry.inspection.getSnapshot().active, undefined);
  assert.deepEqual(session.presentations.at(-1), { keys: [], mode: "off" });
});
