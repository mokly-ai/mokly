import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, fireEvent, render } from "@testing-library/react";

import type { FrameAdapter } from "@mokly/frame";

import type { ViewerError, ViewerEvents } from "../src/host/types.js";
import { MoklyViewer } from "../src/viewer/component.js";

import { registerDom, ORIGIN } from "./canvas_frame_fixture.js";
import {
  decodedDetailFixtures,
  rawIndexFixture,
} from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import { fixtureDetailFiles } from "./detail_file_fixture.js";
import { elementMount, layers, readyUsage } from "./frame_elements_fixture.js";

type Viewport = "mobile" | "desktop";

/**
 * A viewer of one screen whose frames have ready usage and every element
 * method. `lists` records the frame of each list of the layers.
 */
function elementViewer(t: TestContext) {
  registerDom(t);
  t.mock.method(
    HTMLIFrameElement.prototype,
    "getClientRects",
    function (this: HTMLIFrameElement) {
      return { length: this.closest("[hidden]") ? 0 : 1, item: () => null };
    },
  );
  const index = rawIndexFixture();
  const screenPath = "product/browse/home";
  const decoded = decodedDetailFixtures();
  const home = decoded.current[screenPath]!;
  home.views = home.views.map((view) => ({ ...view, usage: readyUsage }));
  // The family files of the edited details, by parent path.
  const details = new Map(
    fixtureDetailFiles(index, decoded)
      .filter(([request]) => request.snapshotId === undefined)
      .map(([request, file]) => [request.path, file]),
  );
  const lists: string[] = [];
  const errors: ViewerError[] = [];
  let mounts = 0;
  const adapter: FrameAdapter = {
    async mount(frame) {
      mounts++;
      const viewport = frame.dataset["workspaceFrame"]!;
      return elementMount(async () => {
        lists.push(viewport);
        return layers;
      });
    },
  };
  const detail = (path: string) => details.get(path)!;
  const onSelectionChange = () => undefined;
  const onError = (error: ViewerError) => errors.push(error);
  const viewer = (viewport: Viewport, listeners: ViewerEvents = {}) => (
    <MoklyViewer
      baseUrl={ORIGIN}
      detail={detail}
      frameAdapter={adapter}
      index={index}
      onError={onError}
      onSelectionChange={onSelectionChange}
      selection={{
        screenPath,
        viewport,
        colorScheme: "light",
        view: "all",
        search: "",
        tags: [],
      }}
      {...listeners}
    />
  );
  return { errors, lists, mounts: () => mounts, viewer };
}

const listenerCases: readonly [string, ViewerEvents][] = [
  ["onInstanceHover", { onInstanceHover() {} }],
  ["onInstanceClick", { onInstanceClick() {} }],
];

for (const [name, listener] of listenerCases) {
  test(`a host ${name} listener alone lists the layers of a shown Changes frame`, async (t) => {
    const { errors, lists, mounts, viewer } = elementViewer(t);

    const view = render(viewer("mobile"));
    try {
      // Inspect lists the layers of its shown frames.
      fireEvent.click(view.getByRole("tab", { name: "Inspect" }));
      await act(flush);
      assert.deepEqual(lists, ["mobile"]);

      const changes = view.getByRole("tab", { name: "Changes" });
      fireEvent.click(changes);
      view.rerender(viewer("desktop"));
      await act(flush);
      assert.equal(changes.getAttribute("aria-selected"), "true");
      assert.equal(
        view.container
          .querySelector('iframe[data-workspace-frame="desktop"]')
          ?.closest("[hidden]"),
        null,
      );
      assert.deepEqual(lists, ["mobile"]);
      const keptMounts = mounts();

      view.rerender(viewer("desktop", listener));
      await act(flush);
      assert.deepEqual(lists, ["mobile", "desktop"]);
      assert.equal(mounts(), keptMounts);
      assert.deepEqual(errors, []);
    } finally {
      view.unmount();
    }
  });
}
