import assert from "node:assert/strict";
import { test } from "node:test";

import type { MountedFrame } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import {
  elementMapPath,
  renderElementMapPath,
} from "../src/catalogue/delivery_paths.js";
import { scrollToFrameElement } from "../src/shell/frame_element_inspection.js";
import { frameElementRef } from "../src/shell/frame_element_targets.js";
import { stageRenderId } from "../src/shell/stage_sources.js";

import {
  addFrame,
  atMapUrl,
  documentKey,
  elementMount,
  elementRegistry,
  origin,
  readyUsage,
} from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

test("Inspect loads a map when pending usage becomes ready on a shown frame", async () => {
  const { registry, reads } = elementRegistry();
  registry.elements.setDemand({ inspect: true, hostListens: false });
  const { session, visibility } = addFrame(registry, {
    usage: { status: "pending" },
    shown: false,
  });
  visibility.shown = true;
  registry.changed();
  assert.deepEqual(registry.elements.getState(session), {
    kind: "unavailable",
    reason: "usage",
  });
  session.usage = readyUsage;
  session.usageRevision++;
  registry.changed();
  assert.equal(registry.elements.getState(session).kind, "pending");
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  assert.deepEqual(reads, [
    {
      url: new URL(elementMapPath(documentKey), origin).href,
      credentials: "same-origin",
    },
  ]);
});

test("an element interaction in Changes waits for the check before using the mount", async () => {
  const entered = deferred<void>();
  const checked = deferred<void>();
  const log: unknown[] = [];
  const mounted = elementMount(async (input) => {
    log.push(input);
    entered.resolve();
    await checked.promise;
  });
  mounted.listElementBoundaries = async (elements) => {
    log.push(elements);
    return [];
  };
  const { registry, reads } = elementRegistry();
  const { session } = addFrame(registry, { mounted });
  assert.deepEqual(reads, []);
  const interaction = registry.elements.prepare(session).then(async (state) => {
    assert.equal(state.kind, "ready");
    return state.mounted.listElementBoundaries([0]);
  });
  assert.equal(registry.elements.getState(session).kind, "pending");
  await entered.promise;
  assert.equal(registry.elements.getState(session).kind, "pending");
  assert.deepEqual(log, [{ count: 1, tagChecksum: 4052844837 }]);
  checked.resolve();
  assert.deepEqual(await interaction, []);
  assert.deepEqual(log, [{ count: 1, tagChecksum: 4052844837 }, [0]]);
});

test("two shown mounts share a saved map and check their own documents", async () => {
  const { registry, reads } = elementRegistry();
  registry.elements.setDemand({ inspect: true, hostListens: false });
  const first = addFrame(registry, {
    mounted: elementMount(async () => {
      throw new FrameError("invalid-boundary");
    }),
  }).session;
  const second = addFrame(registry).session;
  assert.deepEqual(
    (
      await Promise.all([
        registry.elements.prepare(first),
        registry.elements.prepare(second),
      ])
    ).map(({ kind }) => kind),
    ["unavailable", "ready"],
  );
  assert.equal(reads.length, 1);
});

test("404 and an invalid map stay unavailable across saved-view mounts", async () => {
  for (const [body, status] of [
    [{}, 404],
    [{}, 410],
    [{ schemaVersion: 100 }, 200],
  ] as const) {
    const { registry, reads } = elementRegistry((url) =>
      atMapUrl(url, body, status),
    );
    const first = addFrame(registry).session;
    assert.deepEqual(await registry.elements.prepare(first), {
      kind: "unavailable",
      reason: "map",
    });
    registry.remove(first);
    const second = addFrame(registry).session;
    assert.deepEqual(await registry.elements.prepare(second), {
      kind: "unavailable",
      reason: "map",
    });
    assert.equal(reads.length, 1, `status ${status}`);
  }
});

test("a transient failure reads again when the frame next shows in Inspect", async () => {
  let answer = 0;
  const { registry, reads } = elementRegistry((url) =>
    atMapUrl(url, undefined, ++answer === 1 ? 500 : 200),
  );
  registry.elements.setDemand({ inspect: true, hostListens: false });
  const { session } = addFrame(registry);
  assert.deepEqual(await registry.elements.prepare(session), {
    kind: "unavailable",
    reason: "map",
  });
  registry.changed();
  registry.emit(session, { type: "geometry" });
  assert.equal(registry.elements.getState(session).kind, "unavailable");
  registry.elements.setDemand({ inspect: false, hostListens: false });
  registry.elements.setDemand({ inspect: true, hostListens: false });
  assert.equal(registry.elements.getState(session).kind, "pending");
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  assert.equal(reads.length, 2);
});

test("a control preview reads its render map URL and keeps a 404 or 410 for that render", async () => {
  for (const status of [404, 410]) {
    const id = "render-id.1";
    const renderId = stageRenderId(
      `/mokly-viewer/components/renders/${id}/static/mokly-generated/home/index.html`,
    );
    assert.equal(renderId, id);
    const { registry, reads } = elementRegistry((url) =>
      atMapUrl(url, undefined, status),
    );
    const first = addFrame(registry, {
      identity: { kind: "render", renderId },
    }).session;
    assert.deepEqual(await registry.elements.prepare(first), {
      kind: "unavailable",
      reason: "map",
    });
    registry.remove(first);
    const next = addFrame(registry, {
      identity: { kind: "render", renderId },
    }).session;
    assert.deepEqual(await registry.elements.prepare(next), {
      kind: "unavailable",
      reason: "map",
    });
    assert.deepEqual(
      reads.map(({ url }) => new URL(url).pathname),
      [`/${renderElementMapPath(id)}`],
    );
  }
});

test("a control preview keeps its render map while a mounted frame holds the render and reads it again after the last one goes", async () => {
  const identity = { kind: "render", renderId: "render-id.1" } as const;
  const path = `/${renderElementMapPath(identity.renderId)}`;
  const { registry, reads } = elementRegistry();
  const mount = async () => {
    const { session } = addFrame(registry, { identity });
    assert.equal((await registry.elements.prepare(session)).kind, "ready");
    return session;
  };
  const paths = () => reads.map(({ url }) => new URL(url).pathname);
  const first = await mount();
  const second = await mount();
  registry.remove(first);
  const third = await mount();
  assert.deepEqual(paths(), [path]);
  registry.remove(second);
  registry.remove(third);
  await mount();
  assert.deepEqual(paths(), [path, path]);
});

test("a checked control preview cannot produce or accept a saved element reference", async () => {
  const { registry } = elementRegistry();
  const { session } = addFrame(registry, {
    identity: { kind: "render", renderId: "render-id.1" },
  });
  const state = await registry.elements.prepare(session);
  assert.equal(state.kind, "ready");
  assert.equal(frameElementRef(session, state, 0), null);
  await assert.rejects(
    scrollToFrameElement(registry, [session], {
      screenPath: "home",
      viewport: "desktop",
      colorScheme: "light",
      documentKey,
      element: 0,
    }),
    { code: "missing-instance" },
  );
});

test("map regions that do not match frame usage prevent a runtime check on that frame", async () => {
  const checks: number[] = [];
  const { registry, reads } = elementRegistry();
  const { session } = addFrame(registry, {
    usage: { ...readyUsage, ranges: [{ id: "r-0", target: { kind: "root" } }] },
    mounted: elementMount(async ({ count }) => {
      checks.push(count);
    }),
  });
  assert.deepEqual(await registry.elements.prepare(session), {
    kind: "unavailable",
    reason: "map",
  });
  assert.deepEqual(checks, []);
  assert.equal(
    (await registry.elements.prepare(addFrame(registry).session)).kind,
    "ready",
  );
  assert.equal(reads.length, 1);
});

test("a mount without every element method makes no map read or runtime check", async () => {
  const { registry, reads } = elementRegistry();
  let checks = 0;
  registry.elements.setDemand({ inspect: true, hostListens: true });
  for (const method of [
    "checkElements",
    "listElementBoundaries",
    "elementBoxModel",
    "scrollToElement",
    "pickElements",
  ] as const) {
    const mounted: MountedFrame = elementMount(async () => {
      checks++;
    });
    delete mounted[method];
    const { session } = addFrame(registry, { mounted });
    assert.deepEqual(
      await registry.elements.prepare(session),
      { kind: "unsupported" },
      method,
    );
    registry.emit(session, { type: "geometry" });
  }
  assert.deepEqual(reads, []);
  assert.equal(checks, 0);
});
