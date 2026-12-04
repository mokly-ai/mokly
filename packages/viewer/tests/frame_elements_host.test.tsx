import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, render } from "@testing-library/react";

import type { ElementCheck, FrameAdapter } from "@mokly/frame";

import { elementMapPath } from "../src/catalogue/delivery_paths.js";
import type {
  ViewerError,
  ViewerEvents,
  ViewerTransport,
} from "../src/host/types.js";
import { MoklyViewer } from "../src/viewer/component.js";

import { registerDom, ORIGIN } from "./canvas_frame_fixture.js";
import { rawDetailFixtures, rawIndexFixture } from "./catalogue_v10_fixture.js";
import { flush } from "./data_fakes.js";
import {
  atMapUrl,
  elementMount,
  readyUsage,
} from "./frame_elements_fixture.js";

test("a host hover listener loads and checks a shown Changes frame through the current transport", async (t) => {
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
  const screen = index.screens.find(({ path }) => path === screenPath)!;
  const details = rawDetailFixtures().current;
  const home = details[screenPath]!;
  home.views = home.views.map((view) => ({ ...view, usage: readyUsage }));
  const checkCalls: ElementCheck[] = [];
  const errors: ViewerError[] = [];
  let mounts = 0;
  const adapter: FrameAdapter = {
    async mount() {
      mounts++;
      return elementMount(async (check) => {
        checkCalls.push(check);
      });
    },
  };
  const reads: string[][] = [[], []];
  const transports = reads.map(
    (calls): ViewerTransport =>
      async ({ kind, url }) => {
        calls.push(`${kind} ${url.pathname}`);
        return atMapUrl(url.href);
      },
  );
  const detail = (path: string) => details[path]!;
  const onSelectionChange = () => undefined;
  const onError = (error: ViewerError) => errors.push(error);
  const viewer = (
    viewport: "mobile" | "desktop",
    transport: ViewerTransport,
    listeners: ViewerEvents = {},
  ) => (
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
      transport={transport}
      {...listeners}
    />
  );
  const address = (viewport: "mobile" | "desktop") => {
    const view = screen.views.find((view) => view.viewport === viewport)!;
    return `element-map /${elementMapPath(view.documentKey)}`;
  };

  const view = render(viewer("mobile", transports[0]!));
  try {
    await act(flush);
    assert.deepEqual(reads, [[address("mobile")], []]);
    assert.equal(checkCalls.length, 1);

    const changes = view.getByRole("tab", { name: "Changes" });
    fireEvent.click(changes);
    view.rerender(viewer("desktop", transports[1]!));
    await act(flush);
    assert.equal(changes.getAttribute("aria-selected"), "true");
    assert.equal(
      view.container
        .querySelector('iframe[data-workspace-frame="desktop"]')
        ?.closest("[hidden]"),
      null,
    );
    assert.deepEqual(reads, [[address("mobile")], []]);
    assert.equal(checkCalls.length, 1);
    const keptMounts = mounts;

    view.rerender(viewer("desktop", transports[1]!, { onInstanceHover() {} }));
    await act(flush);
    assert.deepEqual(reads, [[address("mobile")], [address("desktop")]]);
    assert.equal(checkCalls.length, 2);
    assert.equal(mounts, keptMounts);
    assert.deepEqual(errors, []);
  } finally {
    view.unmount();
  }
});
