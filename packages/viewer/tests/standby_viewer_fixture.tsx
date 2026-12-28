/**
 * An embedded viewer of the home screen for the tests of the standby, whose
 * frames mount through the waiting adapter of `standby_fixture.tsx`. The
 * home page has mounted, and the test gives the host's events, markers and
 * handle.
 */

import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { act, render } from "@testing-library/react";
import { createRef } from "react";

import type { ViewerMarker } from "../src/host/targets.js";
import type {
  MoklyViewerHandle,
  ViewerEvents,
  ViewerSlots,
} from "../src/host/types.js";
import { MoklyViewer } from "../src/viewer/component.js";

import { ORIGIN, registerDom } from "./canvas_frame_fixture.js";
import {
  decodedDetailFixtures,
  rawIndexFixture,
} from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import { fixtureDetailFiles } from "./detail_file_fixture.js";
import { page, standbyAdapter } from "./standby_fixture.js";

const HOME = "product/browse/home";
const DETAILS = "product/browse/details";

/** What the host gives the viewer beside its source. */
export interface StandbyHost extends ViewerEvents {
  markers?: readonly ViewerMarker[];
  slots?: ViewerSlots;
}

/** An embedded viewer of the home screen whose frames mount through the test. */
export async function standbyViewer(t: TestContext, host: StandbyHost = {}) {
  let unmount = () => {};
  t.after(() => unmount());
  registerDom(t);
  const index = rawIndexFixture();
  const details = new Map(
    fixtureDetailFiles(index, decodedDetailFixtures())
      .filter(([request]) => request.snapshotId === undefined)
      .map(([request, file]) => [request.path, file]),
  );
  const { adapter, mounts } = standbyAdapter();
  const handle = createRef<MoklyViewerHandle>();
  const viewer = (props: StandbyHost = host) => (
    <MoklyViewer
      baseUrl={ORIGIN}
      index={index}
      defaultSelection={{ screenPath: HOME, viewport: "desktop" }}
      detail={(path) => details.get(path)!}
      frameAdapter={adapter}
      ref={handle}
      {...props}
    />
  );
  const rendered = render(viewer());
  unmount = rendered.unmount;
  await act(flush);
  const step = (run: () => unknown) =>
    act(async () => {
      await run();
      await flush();
    });
  await step(() => mounts.find(({ url }) => url === page(HOME))?.resolve());
  const tree = rendered.container.querySelector<HTMLAnchorElement>(
    `a[data-entry-id="${DETAILS}"]`,
  );
  assert.ok(tree);
  return {
    handle: () => {
      assert.ok(handle.current);
      return handle.current;
    },
    mounts,
    rendered,
    step,
    tree,
    viewer,
    /** How many mounts loaded the desktop document of the details screen. */
    loads: () => mounts.filter(({ url }) => url === page(DETAILS)).length,
  };
}
