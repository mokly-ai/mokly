/**
 * The routed stage while the entry's detail loads: the section from the
 * index, frames that load beside the detail, usage that reaches the mounted
 * frames, the Inspect hold until a frame has its usage, and a frame failure
 * that the usage keeps.
 */
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import type { FrameAdapter, FrameEvent } from "@mokly/frame";

import { detailFileFixture, indexFixture } from "./catalogue_reader_fixture.js";
import { FakeDataSource, flush } from "./data_fakes.js";
import { HOME, HOME_URL } from "./refresh_publication_fixtures.js";
import {
  registerShellDocument,
  renderPublicationShell,
} from "./refresh_shell_fixture.js";

/** The home screen of a static catalogue whose detail waits for the test. */
async function pendingHome(t: TestContext, frameAdapter?: FrameAdapter) {
  registerShellDocument(t, `${HOME_URL}?viewport=desktop`);
  const source = new FakeDataSource(false, true);
  const shell = await renderPublicationShell(
    indexFixture(),
    [],
    [],
    source,
    frameAdapter,
  );
  const resolveDetail = () =>
    act(async () => {
      source.detail(HOME).resolve(detailFileFixture({ path: HOME }));
      await flush();
    });
  return { ...shell, resolveDetail };
}

test("the section and its frames show while the detail loads, and the detail adds usage without a reload", async (t) => {
  const { view, mounts, resolveDetail } = await pendingHome(t);
  const stage = view.container.querySelector("[data-mokly-stage]");
  assert.ok(stage);
  assert.ok(stage.querySelector(".mbk-canvas-section"));
  assert.doesNotMatch(stage.textContent, /Loading preview…/);
  const frames = [...stage.querySelectorAll("iframe")];
  assert.ok(frames.length > 0);
  // Compare elements by identity: a failed deep comparison of DOM nodes
  // prints their whole document.
  const sameFrames = (elements: readonly Element[]) =>
    elements.length === frames.length &&
    elements.every((element, at) => element === frames[at]);
  assert.equal(sameFrames(mounts.map(({ frame }) => frame)), true);

  await resolveDetail();

  assert.equal(sameFrames([...stage.querySelectorAll("iframe")]), true);
  assert.equal(mounts.length, frames.length);
  assert.deepEqual(
    mounts.map(({ updates }) => updates.at(-1)?.status),
    frames.map(() => "ready"),
  );
});

test("Inspect holds a ready frame until it has its usage, and the Browse tab does not", async (t) => {
  const { view, resolveDetail } = await pendingHome(t);
  const frame = () =>
    view.container.querySelector<HTMLIFrameElement>(
      '[data-mokly-stage] iframe[data-workspace-frame="desktop"]',
    )!;
  assert.equal(frame().dataset.moklyFrameState, "ready");
  assert.equal(frame().inert, false);

  await act(async () => {
    fireEvent.click(view.getByRole("tab", { name: "Inspect" }));
    await flush();
  });
  assert.equal(frame().inert, true);

  await resolveDetail();
  assert.equal(frame().inert, false);
});

test("a frame failure before the detail arrives stays when the detail adds usage", async (t) => {
  const { view, mounts, resolveDetail } = await pendingHome(t);
  const frame = () =>
    view.container.querySelector<HTMLIFrameElement>(
      '[data-mokly-stage] iframe[data-workspace-frame="desktop"]',
    )!;
  const mounted = mounts.find((mount) => mount.frame === frame());
  assert.ok(mounted?.receive);
  act(() => mounted.receive!({ type: "error", code: "timeout" }));
  assert.equal(frame().dataset.moklyFrameState, "error");

  await resolveDetail();
  assert.equal(frame().dataset.moklyFrameState, "error");
  assert.equal(mounted.updates.length, 1);
});

/** A promise and the function that settles it. */
function gate() {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { open, opened };
}

test("a frame failure while the mount adds the detail's usage stays when the mount ends", async (t) => {
  const mount = gate();
  const update = gate();
  const receivers = new Map<HTMLIFrameElement, (event: FrameEvent) => void>();
  const adapter: FrameAdapter = {
    async mount(frame, view) {
      if (view.onEvent) receivers.set(frame, view.onEvent);
      await mount.opened;
      return {
        updateUsage: () => update.opened,
        highlight: async () => undefined,
        listInstanceBoundaries: async () => [],
        scrollTo: async () => undefined,
        subscribe: () => () => undefined,
        dispose() {},
      };
    },
  };
  const { view, resolveDetail } = await pendingHome(t, adapter);
  const frame = view.container.querySelector<HTMLIFrameElement>(
    '[data-mokly-stage] iframe[data-workspace-frame="desktop"]',
  )!;
  await resolveDetail();
  await act(async () => {
    mount.open();
    await flush();
  });
  act(() => receivers.get(frame)!({ type: "error", code: "timeout" }));
  assert.equal(frame.dataset.moklyFrameState, "error");

  await act(async () => {
    update.open();
    await flush();
  });
  assert.equal(frame.dataset.moklyFrameState, "error");
});
