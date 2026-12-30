/**
 * The live renders of one entry's edits reuse one page of the live server
 * for each view. A switch to another entry keeps the workspace mounted, so
 * the pages and the edits of the old entry are dropped by the owner of the
 * entry's state: the next render of the new entry asks for a new page, and a
 * return to an entry shows none of its earlier edits. A render of the old
 * entry that waits or runs stops at the switch, as at an unmount. While the
 * file of the entry loads again, its edits wait, and another row of the same
 * variant set never takes them.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, renderHook } from "@testing-library/react";
import { isValidElement, type ReactNode } from "react";

import type { GeneratedComponentView } from "../src/components/views.js";
import { useComponentControls } from "../src/shell/component_controls.js";
import type { ComponentControlsPanel } from "../src/shell/component_controls_panel.js";
import { EDIT_DEBOUNCE_MS } from "../src/shell/component_edit_lifecycle.js";
import { controlTarget } from "../src/shell/control_values.js";
import { RetryFocus } from "../src/shell/retry_focus.js";
import { routeFromUrl, routeHref } from "../src/shell/routes.js";
import { ShellStoreProvider } from "../src/shell/store.js";
import { workspaceData } from "../src/shell/workspace_data.js";

import {
  catalogueFixture,
  detailPairs,
  indexFixture,
} from "./catalogue_reader_fixture.js";
import { FakeDataSource, flush, liveDescriptor } from "./data_fakes.js";

type PanelProps = Parameters<typeof ComponentControlsPanel>[0];

/** The entry that the workspace shows. */
interface ShownEntry {
  owner: string;
  /** Whether the file of the entry still loads. */
  loads?: boolean;
  /** The path of the shown row, the edited one by default. */
  path?: string;
}

async function mountControls(t: TestContext) {
  const descriptor = liveDescriptor("2".repeat(64));
  const index = indexFixture((raw) => {
    raw.live = { generation: descriptor.generation };
  });
  const source = new FakeDataSource(true);
  const live = source.live;
  assert.ok(live);
  const catalogue = catalogueFixture(index);
  const entry = catalogue.publicModel.components.find(
    ({ path }) => path === "components/action/default",
  );
  assert.ok(entry);
  const target = controlTarget(entry, { value: entry, removed: false }, false);
  assert.ok(target);
  const view: GeneratedComponentView = {
    path: "saved/default/light.html",
    viewport: "desktop",
    colorScheme: "light",
    variantPath: target.path,
  };
  const data = {
    ...workspaceData(catalogue, { base: index.base ?? "" }, entry),
    views: [view],
  };
  const url = new URL(routeHref(target.path), "http://localhost");
  const recovery = new RetryFocus();
  GlobalRegistrator.register({ url: url.href });
  const hook = renderHook(
    ({ loads = false, owner, path = target.path }: ShownEntry) =>
      useComponentControls({
        owner,
        path,
        comparing: false,
        contexts: [view],
        data,
        frames: [],
        recovery,
        selected: undefined,
        target: loads ? undefined : target,
        workspaceRef: { current: null },
      }),
    {
      initialProps: { owner: "first" } as ShownEntry,
      wrapper: ({ children }: { children: ReactNode }) => (
        <ShellStoreProvider
          context={{}}
          index={index}
          initialDetails={detailPairs(["components/action"])}
          interactive
          route={(catalogue) => routeFromUrl(catalogue, url)}
          source={source}
        >
          {children}
        </ShellStoreProvider>
      ),
    },
  );
  t.after(async () => {
    hook.unmount();
    await GlobalRegistrator.unregister();
  });
  const settle = (action: () => void) =>
    act(async () => {
      action();
      await flush();
    });
  const panel = (): PanelProps => {
    const node = hook.result.current.panel;
    assert.ok(isValidElement<PanelProps>(node));
    return node.props;
  };
  /** The editor's state of the shown edits. */
  const editor = () => JSON.stringify(panel().state);
  /** Edit the label, now or after the debounce. */
  const edit = (label: string, immediate = true) =>
    settle(() =>
      panel().onChange("label", { supplied: true, value: label }, immediate),
    );
  await settle(() => live.descriptor().resolve(descriptor));
  return { edit, editor, hook, live, settle };
}

test("a render after the owner changes asks for a new live page, one of the same owner reuses its page, and the edits go with the owner", async (t) => {
  const { edit, editor, hook, live, settle } = await mountControls(t);
  /** Edit the label, and give the page id of the render that it asks for. */
  const pageOfEdit = async (label: string) => {
    await edit(label);
    const pending = live.renders.shift();
    assert.ok(pending, "the edit must request a render");
    await settle(() => pending.reject(new Error("not rendered")));
    return pending.input.request.pageId;
  };
  const unedited = editor();

  const first = await pageOfEdit("Go on");
  assert.notEqual(editor(), unedited);
  assert.equal(await pageOfEdit("Go on now"), first);
  hook.rerender({ owner: "second" });
  assert.equal(editor(), unedited);
  assert.notEqual(await pageOfEdit("Stop"), first);
  hook.rerender({ owner: "first" });
  assert.equal(editor(), unedited);
});

test("a switch to another owner stops the old owner's running render and its waiting render", async (t) => {
  const { edit, hook, live, settle } = await mountControls(t);
  await edit("Go on");
  const running = live.renders.shift();
  assert.ok(running, "the edit must request a render");
  hook.rerender({ owner: "second" });
  assert.equal(running.signal.aborted, true);

  hook.rerender({ owner: "first" });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await edit("Go on now", false);
  assert.equal(live.renders.length, 0);
  hook.rerender({ owner: "second" });
  await settle(() => t.mock.timers.tick(EDIT_DEBOUNCE_MS));
  assert.equal(live.renders.length, 0);
});

test("the edits of a row wait while its file loads, and end when another row shows", async (t) => {
  const { edit, editor, hook, live, settle } = await mountControls(t);
  const unedited = editor();
  await edit("Go on");
  const edited = editor();
  const running = live.renders.shift();
  assert.ok(running, "the edit must request a render");

  await settle(() => hook.rerender({ owner: "first", loads: true }));
  assert.equal(running.signal.aborted, true);
  assert.deepEqual(
    [hook.result.current.panel, hook.result.current.pending],
    [null, false],
  );
  await settle(() => hook.rerender({ owner: "first" }));
  assert.equal(editor(), edited);
  assert.deepEqual(
    live.renders.map(({ input }) => input.request.overrides),
    [running.input.request.overrides],
  );

  await settle(() => hook.rerender({ owner: "first", loads: true }));
  hook.rerender({ owner: "first", loads: true, path: "components/action" });
  await settle(() => hook.rerender({ owner: "first" }));
  assert.equal(editor(), unedited);
});
