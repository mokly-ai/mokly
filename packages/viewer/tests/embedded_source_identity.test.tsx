import assert from "node:assert/strict";
import { test } from "node:test";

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
  SERVE_ORIGIN,
} from "./embedded_serve.js";
import { registerServeDom, stubFrameAdapter } from "./embedded_serve_view.js";
import { usage } from "./frame_element_host_fixture.js";

test("a fresh live source of the same origin keeps the pick and its Serve reads", async (t) => {
  const serve = editableEmbeddedServe(5);
  registerServeDom(t, serve);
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
  const url = serve.detailUrl(HOME_PATH);
  serve.responses.set(url.href, () =>
    json(url, { ...pair[1], revision: serve.index.revision }),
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
