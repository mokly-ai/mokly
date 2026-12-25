/**
 * The standalone shell on one entry of the fixture catalogue, for the tests
 * of a switch between two entries. The home screen and its Empty variant
 * hold the same ready usage, so the one instance of that usage has the same
 * key on both. Each frame mounts through a recording adapter.
 */

import type { TestContext } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import type { FrameAdapter, FrameEvent, MountedFrame } from "@mokly/frame";
import type { EntryDetailV6 } from "@mokly/model";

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
  resolve(): void;
}

/**
 * An adapter whose mounts wait for the test. With `opens`, it opens each
 * element, as an adapter of another origin does, so it cannot check which
 * document a load brought.
 */
export function heldAdapter(opens = false) {
  const mounts: HeldMount[] = [];
  const mounted = (): MountedFrame => ({
    dispose: () => undefined,
    highlight: async () => undefined,
    listInstanceBoundaries: async () => [],
    scrollTo: async () => undefined,
    subscribe: () => () => undefined,
    updateUsage: async () => undefined,
  });
  const adapter: FrameAdapter = {
    ...(opens
      ? {
          opening: (url: URL) => ({
            sandbox: "allow-same-origin allow-scripts" as const,
            src: url.href,
          }),
        }
      : {}),
    mount: (frame, view) =>
      new Promise((resolve) => {
        mounts.push({
          frame,
          receive: view.onEvent,
          url: view.url.href,
          resolve: () => resolve(mounted()),
        });
      }),
  };
  return { adapter, mounts };
}

/**
 * Render the shell on `path` at the desktop viewport. Without `comparisons`
 * the catalogue has no comparison address. An `adapter` mounts the frames
 * in place of the recording adapter. `fakeTimers` puts `setTimeout` on the
 * test's mock timers before the shell renders. `onCommit` hears each
 * commit of the shell, before its effects run.
 */
export async function renderSwitchShell(
  t: TestContext,
  {
    adapter,
    comparisons = true,
    fakeTimers = false,
    onCommit,
    path = HOME,
  }: {
    adapter?: FrameAdapter;
    comparisons?: boolean;
    fakeTimers?: boolean;
    onCommit?: () => void;
    path?: string;
  } = {},
) {
  registerShellDocument(t, `/view/${path}/?viewport=desktop`);
  if (fakeTimers) t.mock.timers.enable({ apis: ["setTimeout"] });
  const index = indexFixture((raw) => {
    if (!comparisons) raw.comparisonUrl = null;
  });
  const { view, mounts } = await renderPublicationShell(
    index,
    switchDetails(),
    [],
    new FakeDataSource(true),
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
    /** The iframe element of the stage's frame at `viewport`. */
    frame: (viewport: "desktop" | "mobile" = "desktop") =>
      container.querySelector<HTMLIFrameElement>(
        `[data-mokly-stage] iframe[data-workspace-frame="${viewport}"]`,
      ),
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
