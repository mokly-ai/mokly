import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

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
import {
  decodedDetailFixtures,
  rawIndexFixture,
} from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import { fixtureDetailFiles } from "./detail_file_fixture.js";
import {
  atMapUrl,
  elementMount,
  readyUsage,
} from "./frame_elements_fixture.js";

type Viewport = "mobile" | "desktop";

/** A viewer of one screen whose frames have ready usage and every element method. */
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
  const detail = (path: string) => details.get(path)!;
  const onSelectionChange = () => undefined;
  const onError = (error: ViewerError) => errors.push(error);
  const viewer = (
    viewport: Viewport,
    transport?: ViewerTransport,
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
      {...(transport ? { transport } : {})}
      {...listeners}
    />
  );
  const mapPath = (viewport: Viewport) => {
    const view = home.views.find((view) => view.viewport === viewport)!;
    return `/${elementMapPath(view.documentKey)}`;
  };
  return { checkCalls, errors, mapPath, mounts: () => mounts, viewer };
}

const listenerCases: readonly [string, ViewerEvents][] = [
  ["onInstanceHover", { onInstanceHover() {} }],
  ["onInstanceClick", { onInstanceClick() {} }],
];

for (const [name, listener] of listenerCases) {
  test(`a host ${name} listener alone loads and checks a shown Changes frame through the current transport`, async (t) => {
    const { checkCalls, errors, mapPath, mounts, viewer } = elementViewer(t);
    const reads: string[][] = [[], []];
    const transports = reads.map(
      (calls): ViewerTransport =>
        async ({ kind, url }) => {
          calls.push(`${kind} ${url.pathname}`);
          return atMapUrl(url.href);
        },
    );
    const address = (viewport: Viewport) => `element-map ${mapPath(viewport)}`;

    const view = render(viewer("mobile", transports[0]!));
    try {
      // Inspect reads the element maps of its shown frames.
      fireEvent.click(view.getByRole("tab", { name: "Inspect" }));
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
      const keptMounts = mounts();

      view.rerender(viewer("desktop", transports[1]!, listener));
      await act(flush);
      assert.deepEqual(reads, [[address("mobile")], [address("desktop")]]);
      assert.equal(checkCalls.length, 2);
      assert.equal(mounts(), keptMounts);
      assert.deepEqual(errors, []);
    } finally {
      view.unmount();
    }
  });
}

test("an embedded viewer without a transport reads element maps without credentials", async (t) => {
  const { mapPath, viewer } = elementViewer(t);
  const fetches: {
    path: string;
    credentials: RequestCredentials | undefined;
  }[] = [];
  t.mock.method(globalThis, "fetch", async (input: URL, init?: RequestInit) => {
    fetches.push({ path: input.pathname, credentials: init?.credentials });
    return atMapUrl(input.href);
  });
  const view = render(viewer("mobile"));
  try {
    // Inspect reads the element maps of its shown frames.
    fireEvent.click(view.getByRole("tab", { name: "Inspect" }));
    await act(flush);
    assert.deepEqual(
      fetches
        .filter(({ path }) => path === mapPath("mobile"))
        .map(({ credentials }) => credentials),
      ["omit"],
    );
  } finally {
    view.unmount();
  }
});
