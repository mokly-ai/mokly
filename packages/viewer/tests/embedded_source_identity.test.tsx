import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, render } from "@testing-library/react";
import { createRef } from "react";

import {
  MoklyViewer,
  serveLiveSource,
  type MoklyViewerHandle,
  type PickEnd,
  type ViewerTheme,
} from "../src/index.js";

import { decodedDetailFixtures } from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import { fixtureDetailFiles } from "./detail_file_fixture.js";
import {
  editableEmbeddedServe,
  HOME_PATH,
  INDEX_URL,
  json,
  reply,
  SERVE_ORIGIN,
  type EmbeddedServe,
} from "./embedded_serve.js";
import { registerServeDom, stubFrameAdapter } from "./embedded_serve_view.js";
import { liveSource, storedSource } from "./embedded_source_fixture.js";
import { usage } from "./frame_element_host_fixture.js";

function pickableHome(t: TestContext, serve: EmbeddedServe) {
  const box = new DOMRect(0, 0, 320, 240);
  t.mock.method(HTMLIFrameElement.prototype, "getClientRects", () =>
    Object.assign([box], { item: () => box }),
  );
  const decoded = decodedDetailFixtures();
  const home = decoded.current[HOME_PATH]!;
  home.views = home.views.map((view) => ({ ...view, usage }));
  const pair = fixtureDetailFiles(serve.index, decoded).find(
    ([request]) => request.path === HOME_PATH && !request.snapshotId,
  );
  assert.ok(pair);
  return pair[1];
}

test("a fresh live source of the same origin keeps the pick and its Serve reads", async (t) => {
  const serve = editableEmbeddedServe(5);
  registerServeDom(t, serve);
  const detail = pickableHome(t, serve);
  const url = serve.detailUrl(HOME_PATH);
  serve.responses.set(url.href, () =>
    json(url, { ...detail, revision: serve.index.revision }),
  );
  const ref = createRef<MoklyViewerHandle>();
  const picks: ("start" | PickEnd)[] = [];
  const viewer = (theme: ViewerTheme) => (
    <MoklyViewer
      defaultSelection={{ screenPath: HOME_PATH, viewport: "desktop" }}
      frameAdapter={stubFrameAdapter}
      index={new URL(INDEX_URL)}
      live={serveLiveSource({ origin: SERVE_ORIGIN })}
      onPickEnd={(end) => picks.push(end)}
      onPickStart={() => picks.push("start")}
      ref={ref}
      theme={theme}
      transport={serve.transport}
    />
  );
  const mounted = render(viewer("light"));
  await act(flush);
  await act(() => ref.current!.startPick());
  const detailReads = () => serve.reads.filter(({ kind }) => kind === "detail");
  const before = detailReads().length;

  mounted.rerender(viewer("dark"));
  await act(flush);

  assert.deepEqual(picks, ["start"]);
  assert.equal(serve.streams.length, 1);
  assert.equal(serve.streams[0]?.closed, false);
  assert.equal(detailReads().length, before);
});

test("an adopted revision ends the pick before the host hears the new snapshot", async (t) => {
  const serve = editableEmbeddedServe(5);
  registerServeDom(t, serve);
  const detail = pickableHome(t, serve);
  const url = serve.detailUrl(HOME_PATH);
  serve.responses.set(url.href, () =>
    json(url, { ...detail, revision: serve.index.revision }),
  );
  const ref = createRef<MoklyViewerHandle>();
  const heard: string[] = [];
  render(
    <MoklyViewer
      defaultSelection={{ screenPath: HOME_PATH, viewport: "desktop" }}
      frameAdapter={stubFrameAdapter}
      index={new URL(INDEX_URL)}
      live={serveLiveSource({ origin: SERVE_ORIGIN })}
      onPickEnd={({ reason }) => heard.push(reason)}
      onSourceChange={({ kind }) => heard.push(kind)}
      ref={ref}
      transport={serve.transport}
    />,
  );
  await act(flush);
  await act(() => ref.current!.startPick());
  heard.length = 0;
  await act(async () => {
    serve.streams[0]?.send(++serve.index.revision, serve.index.deploymentId);
    await flush();
    await flush();
  });
  assert.deepEqual(heard, ["source-change", "installed"]);
});

test("returning to the installed source after a failed switch keeps the frame and pick", async (t) => {
  const serve = editableEmbeddedServe(5);
  registerServeDom(t, serve);
  const detail = pickableHome(t, serve);
  const stored = storedSource(serve);
  let storedReads = 0;
  const saved = {
    ...stored,
    detail: (path: string) => {
      assert.equal(path, HOME_PATH);
      storedReads++;
      return { ...detail, revision: stored.index.revision };
    },
  };
  serve.responses.set(INDEX_URL, () => reply(new URL(INDEX_URL), 503));
  const ref = createRef<MoklyViewerHandle>();
  const picks: PickEnd[] = [];
  const errors: string[] = [];
  const viewer = (
    source: ReturnType<typeof liveSource>,
    state: "idle" | "starting" | "failed",
  ) => (
    <MoklyViewer
      {...source}
      defaultSelection={{ screenPath: HOME_PATH, viewport: "desktop" }}
      frameAdapter={stubFrameAdapter}
      liveStart={{ state, start() {} }}
      onPickEnd={(end) => picks.push(end)}
      onSourceChange={(event) => {
        if (event.kind === "failed") errors.push(event.error.code);
      }}
      ref={ref}
    />
  );
  const mount = render(viewer(saved, "idle"));
  await act(flush);
  await act(() => ref.current!.startPick());
  const frame = mount.container.querySelector(
    'iframe[data-workspace-frame="desktop"]',
  );
  assert.ok(frame);

  mount.rerender(viewer(liveSource(serve), "starting"));
  await act(flush);
  assert.deepEqual(errors, ["catalogue"]);
  assert.deepEqual(picks, []);
  mount.rerender(viewer(saved, "failed"));
  await act(flush);
  assert.deepEqual(picks, []);
  assert.equal(
    mount.container.querySelector('iframe[data-workspace-frame="desktop"]'),
    frame,
  );
  assert.equal(storedReads, 1);
});
