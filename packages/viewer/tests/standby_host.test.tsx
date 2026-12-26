/**
 * The intent in a viewer that an application embeds. A press on a link of
 * the viewer's tree loads the screen behind the live page, as in the
 * standalone shell. A link in a slot of the host loads nothing, because a
 * click on it does not open a screen in place.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, fireEvent, render } from "@testing-library/react";

import type { ViewerSlots } from "../src/host/types.js";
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

/** An embedded viewer of the home screen whose frames mount through the test. */
async function hostViewer(t: TestContext) {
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
  const viewer = (slots?: ViewerSlots) => (
    <MoklyViewer
      baseUrl={ORIGIN}
      index={index}
      defaultSelection={{ screenPath: HOME, viewport: "desktop" }}
      detail={(path) => details.get(path)!}
      frameAdapter={adapter}
      {...(slots ? { slots } : {})}
    />
  );
  const rendered = render(viewer());
  unmount = rendered.unmount;
  await act(flush);
  const step = (run: () => void) =>
    act(async () => {
      run();
      await flush();
    });
  await step(() => mounts.find(({ url }) => url === page(HOME))?.resolve());
  const tree = rendered.container.querySelector<HTMLAnchorElement>(
    `a[data-entry-id="${DETAILS}"]`,
  );
  assert.ok(tree);
  return {
    mounts,
    rendered,
    step,
    tree,
    viewer,
    loads: () => mounts.filter(({ url }) => url === page(DETAILS)).length,
  };
}

test("in an embedded viewer a press on a link of the tree loads the screen behind the live page", async (t) => {
  const host = await hostViewer(t);
  assert.equal(host.loads(), 0);
  await host.step(() => {
    fireEvent.pointerDown(host.tree, { button: 0 });
  });
  assert.equal(host.loads(), 1);
});

test("in an embedded viewer a press on a link in a slot of the host loads nothing", async (t) => {
  const host = await hostViewer(t);
  const href = host.tree.getAttribute("href")!;
  host.rendered.rerender(
    host.viewer({
      topBarEnd: (
        <a data-host-link="" href={href}>
          Details
        </a>
      ),
    }),
  );
  await act(flush);
  const slotted = host.rendered.container.querySelector("[data-host-link]");
  assert.ok(slotted);
  await host.step(() => {
    fireEvent.pointerDown(slotted, { button: 0 });
  });
  assert.equal(host.loads(), 0);
  await host.step(() => {
    fireEvent.pointerDown(host.tree, { button: 0 });
  });
  assert.equal(host.loads(), 1);
});
