/**
 * Late frames on the routed stage: a frame whose page is not ready one
 * second after its load starts shows the late note, over its earlier page
 * or alone, until its page is ready. While a shown frame is late, the stage
 * holds one status; a frame that the canvas hides does not count.
 */
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import type { FrameAdapter, MountedFrame } from "@mokly/frame";

import { LATE_FRAME_DELAY_MS } from "../src/shell/frame_late.js";
import { NARROW_SHELL } from "../src/shell/layout_breakpoint.js";

import { detailFileFixture, indexFixture } from "./catalogue_reader_fixture.js";
import { FakeDataSource, flush } from "./data_fakes.js";
import {
  DOCUMENT_DETAIL_ID,
  DOCUMENT_KEY,
  HOME,
  HOME_URL,
  homeDetail,
  homeScreen,
  publication,
} from "./refresh_publication_fixtures.js";
import {
  registerShellDocument,
  renderPublicationShell,
} from "./refresh_shell_fixture.js";

/** A mount that waits for the test, on its frame element. */
interface HeldMount {
  frame: HTMLIFrameElement;
  resolve(): void;
}

/** An adapter whose mounts wait for the test, with or without `updateUsage`. */
function heldAdapter(updatesUsage: boolean) {
  const mounts: HeldMount[] = [];
  const mounted = (): MountedFrame => ({
    dispose: () => undefined,
    highlight: async () => undefined,
    listInstanceBoundaries: async () => [],
    scrollTo: async () => undefined,
    subscribe: () => () => undefined,
    ...(updatesUsage ? { updateUsage: async () => undefined } : {}),
  });
  const adapter: FrameAdapter = {
    mount: (frame) =>
      new Promise((resolve) => {
        mounts.push({ frame, resolve: () => resolve(mounted()) });
      }),
  };
  return { adapter, mounts };
}

/** The home screen on the canvas, on fake timers, with held mounts. */
async function lateHome(
  t: TestContext,
  { compact = false, updatesUsage = true } = {},
) {
  registerShellDocument(t, HOME_URL);
  if (compact)
    t.mock.method(window, "matchMedia", (query: string) => ({
      matches: query === NARROW_SHELL,
      addEventListener() {},
      removeEventListener() {},
    }));
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const source = new FakeDataSource(false, true);
  const { adapter, mounts } = heldAdapter(updatesUsage);
  const { view } = await renderPublicationShell(
    indexFixture(),
    [],
    [],
    source,
    adapter,
  );
  const stage =
    view.container.querySelector<HTMLElement>("[data-mokly-stage]")!;
  const figures = () => [...stage.querySelectorAll("figure")];
  return {
    figures,
    /** Each frame's late state, in the canvas's order. */
    late: () => figures().map((figure) => figure.dataset.late ?? null),
    mounts,
    resolve: (mount: HeldMount) =>
      act(async () => {
        mount.resolve();
        await flush();
      }),
    resolveDetail: () =>
      act(async () => {
        source.detail(HOME).resolve(detailFileFixture({ path: HOME }));
        await flush();
      }),
    /** The texts of the stage's statuses that are not empty. */
    statuses: () =>
      [...stage.querySelectorAll('[role="status"]')]
        .map((status) => status.textContent)
        .filter(Boolean),
    tick: (ms: number) =>
      act(async () => {
        t.mock.timers.tick(ms);
        await flush();
      }),
  };
}

test("a frame with no page is late one second after its load starts, with the note alone and one status, until its page is ready", async (t) => {
  const home = await lateHome(t);
  assert.equal(home.mounts.length, 2);
  await home.tick(LATE_FRAME_DELAY_MS - 1);
  assert.deepEqual(home.late(), [null, null]);
  assert.deepEqual(home.statuses(), []);

  await home.tick(1);
  assert.deepEqual(home.late(), ["empty", "empty"]);
  for (const figure of home.figures()) {
    const note = figure.querySelector(".mbk-canvas-frame-late")!;
    assert.equal(note.textContent, "Loading…");
    assert.equal(note.closest('[aria-hidden="true"]') !== null, true);
  }
  assert.deepEqual(home.statuses(), ["Loading preview…"]);

  await home.resolve(home.mounts[0]!);
  assert.deepEqual(home.late(), [null, "empty"]);
  assert.deepEqual(home.statuses(), ["Loading preview…"]);
  await home.resolve(home.mounts[1]!);
  assert.deepEqual(home.late(), [null, null]);
  assert.deepEqual(home.statuses(), []);
});

test("a frame that loads again in place is late over its earlier page", async (t) => {
  const home = await lateHome(t, { updatesUsage: false });
  for (const mount of [...home.mounts]) await home.resolve(mount);
  const frames = home.mounts.map(({ frame }) => frame);
  // Without `updateUsage`, the arrived usage loads each frame again.
  await home.resolveDetail();
  assert.equal(home.mounts.length, 4);
  assert.deepEqual(
    home.mounts.slice(2).map(({ frame }, at) => frame === frames[at]),
    [true, true],
  );
  await home.tick(LATE_FRAME_DELAY_MS - 1);
  assert.deepEqual(home.late(), [null, null]);
  await home.tick(1);
  assert.deepEqual(home.late(), ["kept", "kept"]);
  assert.deepEqual(home.statuses(), ["Loading preview…"]);
});

test("in the compact layout the shown frame is late, and a hidden late frame makes no status", async (t) => {
  const home = await lateHome(t, { compact: true });
  await home.tick(LATE_FRAME_DELAY_MS);
  assert.deepEqual(home.late(), ["empty", "empty"]);
  assert.deepEqual(home.statuses(), ["Loading preview…"]);

  const shown = home.mounts.find(
    ({ frame }) => frame.closest("[hidden]") === null,
  )!;
  await home.resolve(shown);
  assert.equal(home.late().filter((late) => late === "empty").length, 1);
  assert.deepEqual(home.statuses(), []);
});

test("a frame that waits for a deployment check is late after one second", async (t) => {
  registerShellDocument(t, `${HOME_URL}?viewport=desktop`);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const source = new FakeDataSource(false, true);
  const { view } = await renderPublicationShell(indexFixture(), [], [], source);
  await act(async () => {
    source.detail(HOME).resolve(detailFileFixture({ path: HOME }));
    await flush();
  });
  await act(async () => {
    fireEvent.click(view.getByRole("link", { name: "Empty" }));
    await flush();
  });
  const stage = view.container.querySelector("[data-mokly-stage]")!;
  const shown = () =>
    stage.querySelector<HTMLElement>(".mbk-canvas-cell:not([hidden]) figure")!;
  // The frame shows the old page as a picture while it waits.
  assert.equal(shown().querySelector("iframe") === null, false);
  await act(async () => {
    t.mock.timers.tick(LATE_FRAME_DELAY_MS);
    await flush();
  });
  assert.equal(shown().dataset.late, "kept");
  assert.equal(
    stage.querySelector('[role="status"]')?.textContent,
    "Loading preview…",
  );
});

for (const reply of [600, LATE_FRAME_DELAY_MS + 400])
  test(`a deployment check that replies ${reply < LATE_FRAME_DELAY_MS ? "before" : "after"} one second, while the new page waits, keeps the deadline of the switch and one late state`, async (t) => {
    registerShellDocument(t, `${HOME_URL}?viewport=desktop`);
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const source = new FakeDataSource(false, true);
    const { adapter, mounts } = heldAdapter(true);
    const { view } = await renderPublicationShell(
      indexFixture((raw) => (raw.deploymentId = "a".repeat(64))),
      [],
      [],
      source,
      adapter,
    );
    await act(async () => {
      source.detail(HOME).resolve(detailFileFixture({ path: HOME }));
      for (const mount of mounts) mount.resolve();
      await flush();
    });
    await act(async () => {
      fireEvent.click(view.getByRole("link", { name: "Empty" }));
      await flush();
    });
    const shown = () =>
      view.container.querySelector<HTMLElement>(
        "[data-mokly-stage] .mbk-canvas-cell:not([hidden]) figure",
      )!;
    // Each tick records whether the shown frame is late.
    const lateAt: boolean[] = [];
    const tick = async (ms: number) => {
      for (let at = 0; at < ms; at += 100) {
        await act(async () => {
          t.mock.timers.tick(Math.min(100, ms - at));
          await flush();
        });
        lateAt.push(shown().dataset.late !== undefined);
      }
    };
    await tick(reply);
    const held = mounts.length;
    await act(async () => {
      source.deployment().resolve({
        schemaVersion: 1,
        deploymentId: "a".repeat(64),
      });
      await flush();
    });
    // The new page loads after the check and waits.
    assert.ok(mounts.length > held);
    await tick(LATE_FRAME_DELAY_MS * 2 - reply);
    // Late from one second after the click on, with no gap.
    const first = lateAt.indexOf(true);
    assert.equal(first, LATE_FRAME_DELAY_MS / 100 - 1);
    assert.deepEqual(
      lateAt.slice(first),
      lateAt.slice(first).map(() => true),
    );
  });

test("a new element for a new document key of the shown page is late with the note alone, because it shows no page yet", async (t) => {
  registerShellDocument(t, HOME_URL);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { adapter, mounts } = heldAdapter(true);
  const shell = await renderPublicationShell(
    publication(0),
    [homeDetail(0)],
    [],
    new FakeDataSource(true),
    adapter,
  );
  await act(async () => {
    for (const mount of mounts) mount.resolve();
    await flush();
  });
  const held = mounts.length;
  await shell.publish(
    publication(1, (index) => {
      homeScreen(index).detailId = DOCUMENT_DETAIL_ID;
    }),
    homeDetail(1, (detail) => {
      detail.detailId = DOCUMENT_DETAIL_ID;
      detail.entries[0]!.views[1]!.documentKey = DOCUMENT_KEY;
    }),
  );
  assert.equal(mounts.length, held + 1);
  const figure = mounts.at(-1)!.frame.closest("figure")!;
  await act(async () => {
    t.mock.timers.tick(LATE_FRAME_DELAY_MS);
    await flush();
  });
  assert.equal(figure.dataset.late, "empty");
});
