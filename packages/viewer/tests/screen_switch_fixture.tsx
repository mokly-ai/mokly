/**
 * The standalone shell on one entry of the fixture catalogue, for the tests
 * of a switch between two entries. The home screen and its Empty variant
 * hold the same ready usage, so the one instance of that usage has the same
 * key on both. Each frame mounts through a recording adapter.
 */

import type { TestContext } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import type { FrameAdapter, FrameEvent, MountedFrame } from "@mokly/frame";
import type { CatalogueReadModel, EntryDetailV6 } from "@mokly/model";

import { decodeEntryDetail } from "../src/catalogue/detail_reader.js";

import { indexFixture } from "./catalogue_reader_fixture.js";
import { FakeDataSource, flush } from "./data_fakes.js";
import { detailFile } from "./detail_file_fixture.js";
import { richDetails, richUsage } from "./reader_unknown_fixtures.js";
import { HOME, type DetailPair } from "./refresh_publication_fixtures.js";
import {
  registerShellDocument,
  renderPublicationShell,
} from "./refresh_shell_fixture.js";

export { RICH_INSTANCE as INSTANCE } from "./reader_unknown_fixtures.js";

/** The deployment of the catalogue that `staticCatalogue` checks. */
export const INSTALLED_DEPLOYMENT = "a".repeat(64);

/** The fixture details, with home's ready usage also on its Empty variant. */
function switchDetails(): DetailPair[] {
  return richDetails().map((file): DetailPair => {
    const request =
      "snapshotId" in file && typeof file.snapshotId === "string"
        ? { path: file.path, snapshotId: file.snapshotId }
        : { path: file.path };
    if (file.path !== HOME) return [request, file];
    const [home, ...variants] = decodeEntryDetail(file);
    for (const variant of variants)
      for (const view of variant.views) view.usage = richUsage();
    return [request, detailFile(home!, variants) as EntryDetailV6];
  });
}

/** A mount that waits for the test, with the document that it loads. */
interface HeldMount {
  frame: HTMLIFrameElement;
  receive: ((event: FrameEvent) => void) | undefined;
  url: string;
  /** Whether the shell disposed of the mounted document. */
  disposed: boolean;
  resolve(): void;
  reject(error: Error): void;
}

/** An adapter whose mounts wait for the test. */
export function heldAdapter() {
  const mounts: HeldMount[] = [];
  const adapter: FrameAdapter = {
    mount: (frame, view) =>
      new Promise((resolve, reject) => {
        const mount: HeldMount = {
          disposed: false,
          frame,
          receive: view.onEvent,
          url: view.url.href,
          reject,
          resolve: () =>
            resolve({
              dispose: () => {
                mount.disposed = true;
              },
              highlight: async () => undefined,
              listInstanceBoundaries: async () => [],
              scrollTo: async () => undefined,
              subscribe: () => () => undefined,
              updateUsage: async () => undefined,
            } satisfies MountedFrame),
        };
        mounts.push(mount);
      }),
  };
  return { adapter, mounts };
}

/** The animation frames of the window, which run when the test says so. */
function heldAnimationFrames(t: TestContext) {
  const frames = new Map<number, FrameRequestCallback>();
  let next = 0;
  t.mock.method(
    window,
    "requestAnimationFrame",
    (run: FrameRequestCallback) => {
      frames.set((next += 1), run);
      return next;
    },
  );
  t.mock.method(window, "cancelAnimationFrame", (id: number) =>
    frames.delete(id),
  );
  return () => {
    const due = [...frames.values()];
    frames.clear();
    for (const run of due) run(0);
  };
}

/**
 * Render the shell on `path` at the desktop viewport, or at both viewports
 * when `viewport` is `both`. Without `comparisons`
 * the catalogue has no comparison address. An `adapter` mounts the frames
 * in place of the recording adapter. `fakeTimers` puts `setTimeout` on the
 * test's mock timers before the shell renders. `animationFrames` holds the
 * window's animation frames until `frame()` runs them. `onCommit` hears each
 * commit of the shell, before its effects run. `staticCatalogue` gives the
 * catalogue a deployment that the shell checks, as a static catalogue does,
 * and the test answers each check through `source`. `withheld` names the
 * entries whose details the shell does not hold, so a page change to one of
 * them loads its detail. `editIndex` changes the index before the shell
 * reads it.
 */
export async function renderSwitchShell(
  t: TestContext,
  {
    adapter,
    animationFrames = false,
    comparisons = true,
    editIndex,
    fakeTimers = false,
    onCommit,
    path = HOME,
    staticCatalogue = false,
    viewport = "desktop",
    withheld = [],
  }: {
    adapter?: FrameAdapter;
    animationFrames?: boolean;
    comparisons?: boolean;
    editIndex?: (raw: CatalogueReadModel) => void;
    fakeTimers?: boolean;
    onCommit?: () => void;
    path?: string;
    staticCatalogue?: boolean;
    viewport?: "both" | "desktop";
    withheld?: readonly string[];
  } = {},
) {
  registerShellDocument(
    t,
    `/view/${path}/${viewport === "both" ? "" : "?viewport=desktop"}`,
  );
  if (fakeTimers) t.mock.timers.enable({ apis: ["setTimeout"] });
  const runFrames = animationFrames ? heldAnimationFrames(t) : () => {};
  const index = indexFixture((raw) => {
    if (!comparisons) raw.comparisonUrl = null;
    if (staticCatalogue) raw.deploymentId = INSTALLED_DEPLOYMENT;
    editIndex?.(raw);
  });
  const source = staticCatalogue
    ? new FakeDataSource(false, true)
    : new FakeDataSource(true);
  const { view, mounts } = await renderPublicationShell(
    index,
    switchDetails().filter(([request]) => !withheld.includes(request.path)),
    [],
    source,
    adapter,
    onCommit,
  );
  const { container } = view;
  const step = (run: () => void) =>
    act(async () => {
      run();
      await flush();
    });
  return {
    container,
    mounts,
    source,
    /** The iframe element of the stage's frame at `viewport`. */
    frame: (viewport: "desktop" | "mobile" = "desktop") =>
      container.querySelector<HTMLIFrameElement>(
        `[data-mokly-stage] iframe[data-workspace-frame="${viewport}"]`,
      ),
    /** Every iframe element of the stage's frame at `viewport`, in order. */
    elements: (viewport: "desktop" | "mobile" = "desktop") => [
      ...container.querySelectorAll<HTMLIFrameElement>(
        `[data-mokly-stage] figure[data-canvas-frame="${viewport}"] iframe`,
      ),
    ],
    /** Run the animation frames that wait, as the window's next frame does. */
    nextFrame: () => step(runFrames),
    /** The document that the newest mount on `frame` loads. */
    documentOf: (frame: HTMLIFrameElement | null) =>
      mounts.findLast((mount) => mount.frame === frame)?.url ?? null,
    /** Click the first link to `href`, as a reader does. */
    go: (href: string) =>
      step(() => {
        const link = container.querySelector(`a[href="${href}"]`);
        if (!link) throw new Error(`No link to ${href}`);
        fireEvent.click(link);
      }),
    /** Click the element that `selector` finds. */
    press: (selector: string) =>
      step(() => {
        const element = container.querySelector(selector);
        if (!element) throw new Error(`No element ${selector}`);
        fireEvent.click(element);
      }),
    back: () => step(() => window.history.back()),
    forward: () => step(() => window.history.forward()),
    step,
  };
}
