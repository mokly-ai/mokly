import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, fireEvent, render } from "@testing-library/react";

import { currentDocumentPath } from "@mokly/model";

import { assertSameElement } from "../../../tests/helpers/dom_assertions.js";
import {
  DEPLOYMENT_PATH,
  familyDetailPath,
  INDEX_PATH,
} from "../src/catalogue/delivery_paths.js";
import type {
  ViewerError,
  ViewerRead,
  ViewerSelection,
  ViewerTransport,
} from "../src/host/types.js";
import { snapshotViewPath, viewRoute } from "../src/navigation/routes.js";
import { MoklyViewer } from "../src/viewer/component.js";

import { fakeAdapter, ORIGIN, registerDom } from "./canvas_frame_fixture.js";
import {
  rawDetailFixtures,
  rawIndexFixture,
} from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";

const HOME = "product/browse/home";
const indexAddress = new URL(INDEX_PATH, ORIGIN).href;
const detailAddress = new URL(familyDetailPath(HOME), ORIGIN).href;
const deploymentAddress = new URL(DEPLOYMENT_PATH, ORIGIN).href;

function html(url: URL, body: string): Response {
  return atUrl(
    new Response(`<!doctype html><p>${body}</p>`, {
      headers: { "content-type": "text/html" },
    }),
    url.href,
  );
}

function atUrl(response: Response, url: string): Response {
  Object.defineProperty(response, "url", { value: url });
  return response;
}

async function embed(t: TestContext, transport: ViewerTransport) {
  const cleanup: { unmount?: () => void } = {};
  t.after(() => cleanup.unmount?.());
  registerDom(t);
  const fonts = new WeakMap<object, EventTarget>();
  Object.defineProperty(
    Object.getPrototypeOf(Object.getPrototypeOf(document)),
    "fonts",
    {
      configurable: true,
      get(this: object) {
        const current = fonts.get(this) ?? new EventTarget();
        fonts.set(this, current);
        return current;
      },
    },
  );
  const index = rawIndexFixture();
  const home = rawDetailFixtures().current[HOME];
  const json = new Map<string, unknown>([
    [indexAddress, index],
    [detailAddress, home],
    [deploymentAddress, { schemaVersion: 1, deploymentId: index.deploymentId }],
  ]);
  const fetches: {
    url: string;
    credentials: RequestCredentials | undefined;
  }[] = [];
  const errors: ViewerError[] = [];
  t.mock.method(globalThis, "fetch", async (input: URL, init?: RequestInit) => {
    fetches.push({ url: input.href, credentials: init?.credentials });
    return json.has(input.href)
      ? atUrl(Response.json(json.get(input.href)), input.href)
      : html(input, "from fetch");
  });
  const { adapter } = fakeAdapter();
  const props = {
    detail: () => detailAddress,
    frameAdapter: adapter,
    index: indexAddress,
    onError: (error: ViewerError) => errors.push(error),
    onSelectionChange: () => undefined,
  };
  const selection: ViewerSelection = {
    colorScheme: "light",
    screenPath: HOME,
    search: "",
    tags: [],
    view: "all",
    viewport: "mobile",
  };
  const element = (read: ViewerTransport, viewport = selection.viewport) => (
    <MoklyViewer
      {...props}
      selection={
        viewport === selection.viewport ? selection : { ...selection, viewport }
      }
      transport={read}
    />
  );
  const view = render(element(transport));
  cleanup.unmount = view.unmount;
  await act(flush);
  fireEvent.click(view.getByRole("tab", { name: "Changes" }));
  const press = async (name: string) => {
    fireEvent.click(view.getByRole("button", { name }));
    await act(flush);
  };
  const panes = () => [
    ...view.container.querySelectorAll<HTMLIFrameElement>(
      "iframe[data-mokly-comparison-frame]",
    ),
  ];
  const generation = new URL(index.comparisonUrl!, ORIGIN);
  const addresses = (viewport: "mobile" | "desktop") => [
    new URL(snapshotViewPath("before", HOME, viewport, "light"), generation)
      .href,
    new URL(currentDocumentPath(viewRoute(HOME, viewport, "light")), ORIGIN)
      .href,
  ];
  return { addresses, element, errors, fetches, panes, press, view };
}

function recording(body: string) {
  const reads: ViewerRead[] = [];
  const transport: ViewerTransport = async (read) => {
    reads.push(read);
    return html(read.url, body);
  };
  return { reads, transport };
}

test("comparison documents use the latest transport and the viewer keeps its accepted panes", async (t) => {
  const first = recording("first transport");
  const second = recording("second transport");
  const { addresses, element, errors, fetches, panes, press, view } =
    await embed(t, first.transport);
  await press("Side by side");
  assert.deepEqual(
    first.reads.map(({ url }) => url.href).sort(),
    addresses("mobile").sort(),
  );
  assert.deepEqual(
    first.reads.map(({ kind }) => kind),
    ["comparison", "comparison"],
  );
  assert.ok(first.reads[0]?.signal instanceof AbortSignal);
  assert.equal(first.reads[0].signal, first.reads[1]?.signal);
  assert.deepEqual(
    [...new Set(fetches.map(({ url }) => url))],
    [indexAddress, detailAddress, deploymentAddress],
  );
  assert.ok(fetches.every(({ credentials }) => credentials === "omit"));
  const originalPanes = panes();
  assert.equal(originalPanes.length, 2);
  for (const pane of originalPanes)
    assert.match(pane.srcdoc, /first transport/);

  view.rerender(element(second.transport));
  await act(flush);
  assertSameElement(panes()[0], originalPanes[0]);
  assertSameElement(panes()[1], originalPanes[1]);
  assert.equal(first.reads[0].signal.aborted, false);
  assert.equal(second.reads.length, 0);
  view.rerender(element(second.transport, "desktop"));
  await act(flush);
  assert.deepEqual(
    second.reads.map(({ url }) => url.href).sort(),
    addresses("desktop").sort(),
  );
  assert.equal(panes().length, 2);
  for (const pane of panes()) assert.match(pane.srcdoc, /second transport/);

  view.rerender(element(second.transport));
  await act(flush);
  assert.equal(second.reads.length, 2);
  assert.equal(first.reads.length, 2);
  for (const pane of panes()) assert.match(pane.srcdoc, /first transport/);
  assert.deepEqual(errors, []);
});

test("a comparison transport rejection reports the comparison and Try again reads it again", async (t) => {
  let fail = true;
  const transport: ViewerTransport = async ({ url }) => {
    if (fail && url.pathname.includes("/before/")) throw new Error("refused");
    return html(url, "accepted snapshot");
  };
  const { errors, panes, press, view } = await embed(t, transport);
  await press("Side by side");
  assert.deepEqual(errors, [
    {
      code: "comparison",
      message: "The comparison could not be loaded. Try again.",
    },
  ]);
  assert.match(
    view.container.textContent,
    /The comparison could not be loaded\./,
  );
  assert.equal(panes().length, 0);
  fail = false;
  await press("Try again");
  assert.equal(panes().length, 2);
  assert.equal(errors.length, 1);
});

test("leaving comparison aborts transport reads and ignores a late rejection", async (t) => {
  let rejectRead!: (error: Error) => void;
  const pending = new Promise<Response>((_resolve, reject) => {
    rejectRead = reject;
  });
  const signals: AbortSignal[] = [];
  const { errors, press, panes } = await embed(t, (read) => {
    signals.push(read.signal);
    return pending;
  });
  await press("Side by side");
  assert.deepEqual(
    signals.map((signal) => signal.aborted),
    [false, false],
  );
  await press("Current");
  assert.deepEqual(
    signals.map((signal) => signal.aborted),
    [true, true],
  );
  await act(async () => {
    rejectRead(new Error("late failure"));
    await flush();
  });
  assert.deepEqual(errors, []);
  assert.equal(panes().length, 0);
});
