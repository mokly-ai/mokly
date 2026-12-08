import assert from "node:assert/strict";
import { test } from "node:test";

import { FrameError } from "@mokly/frame/internal";

import { frameLayersSources, layersModel } from "../src/shell/layers_model.js";
import {
  DEFAULT_OPEN_ROWS,
  setRowOpen,
} from "../src/shell/layers_open_rows.js";
import { layersRows } from "../src/shell/layers_rows.js";

import {
  addFrame,
  atMapUrl,
  elementMount,
  elementRegistry,
} from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import { checkedPage } from "./layers_fixture.js";
import { lines, TITLES } from "./layers_pages_fixture.js";

test("the Layers model loses its element rows when a later runtime check fails, and gets them back when a check passes", async () => {
  const page = checkedPage();
  const { registry } = elementRegistry((url) => atMapUrl(url, page.map));
  const changedPage = deferred<void>();
  const restoredPage = deferred<void>();
  const answers = [
    Promise.resolve(),
    changedPage.promise,
    restoredPage.promise,
  ];
  let checks = 0;
  const mounted = elementMount(() => answers[checks++]!);
  registry.elements.setDemand({ inspect: true, hostListens: false });
  const { session } = addFrame(registry, { mounted, usage: page.usage });
  const toolbar = page.usage.instances[0]!.key;
  // The reader opened the Toolbar's row.
  const state = setRowOpen(DEFAULT_OPEN_ROWS, `instance:r-0:${toolbar}`, true);
  const shown = () => {
    const { head, tree } = layersModel({
      ...frameLayersSources(registry, session),
      entryTitle: "Welcome",
      titles: TITLES,
    });
    return {
      line: head.elementDetails,
      rows: tree ? lines(layersRows(tree, state, undefined)) : [],
    };
  };
  const componentRows = ["▾ Toolbar · top (r-0)", "  · Action · save (r-2)"];
  const elementRows = [
    "▾ main (0)",
    "  ▾ Toolbar · top (r-0)",
    "    ▾ div.toolbar (1)",
    "      ▾ children · from Welcome (r-1)",
    "        ▾ p (2)",
    "          ▸ Action · save (r-2)",
  ];

  assert.deepEqual(shown(), { line: "loading", rows: componentRows });
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  assert.deepEqual(shown(), { line: undefined, rows: elementRows });

  registry.emit(session, { type: "geometry" });
  changedPage.reject(new FrameError("invalid-boundary"));
  await changedPage.promise.catch(() => undefined);
  assert.deepEqual(shown(), { line: "unavailable", rows: componentRows });

  registry.emit(session, { type: "geometry" });
  restoredPage.resolve();
  await restoredPage.promise;
  assert.deepEqual(shown(), { line: undefined, rows: elementRows });
  assert.equal(checks, 3);
});
