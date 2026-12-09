import assert from "node:assert/strict";
import { test } from "node:test";

import type { MountedFrame } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../src/shell/frame_registry.js";
import {
  frameLayersSources,
  layersModel,
  sessionLayersSources,
  type LayersInput,
} from "../src/shell/layers_model.js";
import {
  DEFAULT_OPEN_ROWS,
  setRowOpen,
} from "../src/shell/layers_open_rows.js";
import { layersRows } from "../src/shell/layers_rows.js";

import { canvasPlans } from "./canvas_frame_fixture.js";
import {
  addFrame,
  atMapUrl,
  elementMount,
  elementRegistry,
} from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import { checkedPage, instance, readyUsage } from "./layers_fixture.js";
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
      ...sessionLayersSources(registry, session),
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

const unavailable = {
  head: { usage: { kind: "unavailable" }, elementDetails: undefined },
  tree: undefined,
};

const waiting = {
  head: { usage: { kind: "waiting" }, elementDetails: undefined },
  tree: undefined,
};

/** The head and whether a tree shows, so that a failure prints no tree. */
function shown(sources: Pick<LayersInput, "elements" | "usage">) {
  const { head, tree } = layersModel({
    ...sources,
    entryTitle: "Welcome",
    titles: TITLES,
  });
  return { head, tree: tree && "a tree" };
}

/** The model of a mounted session. */
function shownModel(registry: ShellFrameRegistry, session: ShellFrameSession) {
  return shown(sessionLayersSources(registry, session));
}

test("a frame without a session waits while its plan holds a page, and a frame that holds no page is unavailable", () => {
  const { registry } = elementRegistry();
  const plan = canvasPlans("product/browse/home")[0];
  assert.ok(plan?.view);
  // The plan's page mounts next, so its usage waits.
  assert.deepEqual(shown(frameLayersSources(registry, plan)), waiting);
  // A screen's frame of an axis without a view holds no page.
  const empty = { ...plan, view: undefined };
  assert.deepEqual(shown(frameLayersSources(registry, empty)), unavailable);
  // A canvas that draws no frame lists none.
  assert.deepEqual(shown(frameLayersSources(registry, undefined)), unavailable);
});

test("a frame with a failed page, or with usage beyond the inspector's bounds, gives the unavailable head and no tree", () => {
  const page = checkedPage();
  const { registry } = elementRegistry();
  const model = (session: ShellFrameSession) => shownModel(registry, session);
  const failed = addFrame(registry, { usage: page.usage }).session;
  failed.status = "error";
  assert.deepEqual(model(failed), unavailable);
  // One instance with 4,097 copies passes the bound of 4,096 ranges.
  const key = "e".repeat(64);
  const beyond = readyUsage({
    instances: [instance(key, "components/badge", "many")],
    ranges: Array.from({ length: 4097 }, (_, index) => ({
      id: `r-${index}`,
      target: { kind: "instance" as const, instanceKey: key },
    })),
  });
  assert.deepEqual(
    model(addFrame(registry, { usage: beyond }).session),
    unavailable,
  );
});

test("the Layers head waits while the frame's page loads, even with ready usage, and while a ready page's usage is pending", () => {
  const page = checkedPage();
  const { registry } = elementRegistry();
  const mount = deferred<MountedFrame>();
  const loading = addFrame(registry, {
    loading: mount.promise,
    usage: page.usage,
  }).session;
  assert.deepEqual(shownModel(registry, loading), waiting);
  const pending = addFrame(registry, { usage: { status: "pending" } }).session;
  assert.deepEqual(shownModel(registry, pending), waiting);
});
