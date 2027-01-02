import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, render } from "@testing-library/react";
import { useRef } from "react";

import type { GeneratedComponentView } from "../src/components/views.js";
import type { CanvasSelected } from "../src/shell/canvas_selection.js";
import {
  ShellFrameRegistryProvider,
  useOptionalShellFrameRegistry,
  type ShellFrameRegistry,
} from "../src/shell/frame_registry.js";
import { useWorkspaceInspection } from "../src/shell/workspace_inspection.js";
import type { WorkspaceInspectionResult } from "../src/shell/workspace_inspection_runtime.js";

import { registerDom } from "./canvas_frame_fixture.js";
import { workspace } from "./canvas_workspace_fixture.js";
import { flush } from "./data_fakes.js";
import { adapter } from "./frame_inspection_fixture.js";
import {
  LINK,
  PAGE,
  pageSession,
  PRIMARY,
  selectedInstance,
  TOOLBAR_DEPTH,
} from "./highlight_focus_fixture.js";

const DATA = workspace("components/action", true);

/** The one desktop frame of the page, which the frame's session shows. */
const VIEWS: GeneratedComponentView[] = [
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

/** What the test reads of the workspace's highlight after each render. */
interface Seen {
  registry?: ShellFrameRegistry | undefined;
  result?: WorkspaceInspectionResult;
}

/** The workspace's highlight in Inspect, with the canvas selection. */
function Highlight({
  seen,
  selected,
}: {
  seen: Seen;
  selected: CanvasSelected;
}) {
  const workspaceRef = useRef<HTMLElement>(null);
  const highlightRef = useRef<HTMLElement>(null);
  const registry = useOptionalShellFrameRegistry();
  seen.registry = registry;
  const session = registry?.values()[0];
  seen.result = useWorkspaceInspection({
    owner: "entry",
    browse: false,
    canvas: {
      mode: "inspect",
      picks: {
        state: { selected },
        sessions: new Map(session ? [["phone", session]] : []),
      },
    },
    comparisonActive: false,
    data: DATA,
    delivery: { status: "ready" },
    highlightRef,
    invalidSelection: false,
    views: VIEWS,
    workspaceRef,
  });
  return null;
}

/**
 * The workspace's highlight, turned on, with the first Action selected: the
 * frame shows the Toolbar's depth under the claim that the switch took.
 */
async function highlighted(t: TestContext) {
  // The view unmounts before the DOM goes, as the hooks run in this order.
  let unmount = () => {};
  t.after(() => unmount());
  registerDom(t);
  const seen: Seen = {};
  const view = (selected: CanvasSelected) => (
    <ShellFrameRegistryProvider adapter={adapter}>
      <Highlight seen={seen} selected={selected} />
    </ShellFrameRegistryProvider>
  );
  const rendered = render(view(selectedInstance(PRIMARY)));
  unmount = rendered.unmount;
  const registry = seen.registry;
  assert.ok(registry);
  let session: ReturnType<typeof pageSession> | undefined;
  act(() => {
    session = pageSession(registry, DATA.entry.path);
  });
  assert.ok(session);
  act(() => seen.result?.toggle());
  await act(flush);
  // The highlight presents the nested depth of the selected first Action.
  assert.deepEqual(session.presentations.at(-1), {
    keys: TOOLBAR_DEPTH,
    mode: "pick",
  });
  const select = async (selected: CanvasSelected) => {
    rendered.rerender(view(selected));
    await act(flush);
  };
  return { registry, seen, select, session };
}

test("a selection under another holder presents the frame again at the new depth, under the workspace's own claim", async (t) => {
  const { registry, select, session } = await highlighted(t);
  const claim = registry.inspection.getSnapshot().active;
  assert.equal(claim?.kind, "workspace");
  // The Navigation holds the Link, so the Link's depth holds it alone.
  await select(selectedInstance(LINK));
  assert.deepEqual(session.presentations.at(-1), {
    keys: [LINK],
    mode: "pick",
  });
  assert.equal(registry.inspection.getSnapshot().active, claim);
});

test("a change of the nested focus while a host pick holds the inspection claim leaves the pick's claim alone", async (t) => {
  const { registry, seen, select, session } = await highlighted(t);
  let pick: ReturnType<typeof registry.inspection.claim> | undefined;
  act(() => {
    pick = registry.inspection.claim("pick");
    // The pick started, so it replaced the highlight.
    registry.inspection.settle(pick);
  });
  assert.ok(pick);
  const presented = session.presentations.length;
  // The Link focuses another depth while the pick holds the claim.
  await select(selectedInstance(LINK));
  assert.equal(registry.inspection.current(pick), true);
  assert.equal(seen.result?.highlighting, false);
  assert.equal(session.presentations.length, presented);
});
