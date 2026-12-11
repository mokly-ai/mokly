import assert from "node:assert/strict";
import { test } from "node:test";

import type { MountedFrame } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import { scrollToFrameElement } from "../src/shell/frame_element_inspection.js";
import { frameElementRef } from "../src/shell/frame_element_targets.js";

import {
  addFrame,
  countedMount,
  documentKey,
  elementMount,
  elementRegistry,
  layers,
  readyUsage,
} from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

test("Inspect lists the layers when pending usage becomes ready on a shown frame", async () => {
  const { registry } = elementRegistry();
  const { counted, mounted } = countedMount();
  registry.elements.setDemand({ inspect: true, hostListens: false });
  const { session, visibility } = addFrame(registry, {
    mounted,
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
  const state = await registry.elements.prepare(session);
  assert.equal(state.kind, "ready");
  assert.equal(counted.lists, 1);
});

test("an element interaction in Changes waits for the list before using the mount", async () => {
  const entered = deferred<void>();
  const listed = deferred<void>();
  const log: unknown[] = [];
  const mounted = elementMount(async () => {
    log.push("list");
    entered.resolve();
    await listed.promise;
    return layers;
  });
  mounted.listElementBoundaries = async (elements) => {
    log.push(elements);
    return [];
  };
  const { registry } = elementRegistry();
  const { session } = addFrame(registry, { mounted });
  assert.deepEqual(log, []);
  const interaction = registry.elements.prepare(session).then(async (state) => {
    assert.equal(state.kind, "ready");
    return state.mounted.listElementBoundaries([1]);
  });
  assert.equal(registry.elements.getState(session).kind, "pending");
  await entered.promise;
  assert.equal(registry.elements.getState(session).kind, "pending");
  assert.deepEqual(log, ["list"]);
  listed.resolve();
  assert.deepEqual(await interaction, []);
  assert.deepEqual(log, ["list", [1]]);
});

test("two shown mounts each list the layers of their own document", async () => {
  const { registry } = elementRegistry();
  registry.elements.setDemand({ inspect: true, hostListens: false });
  const failing = countedMount(async () => {
    throw new FrameError("invalid-boundary");
  });
  const passing = countedMount();
  const first = addFrame(registry, { mounted: failing.mounted }).session;
  const second = addFrame(registry, { mounted: passing.mounted }).session;
  assert.deepEqual(
    (
      await Promise.all([
        registry.elements.prepare(first),
        registry.elements.prepare(second),
      ])
    ).map(({ kind }) => kind),
    ["unavailable", "ready"],
  );
  assert.deepEqual([failing.counted.lists, passing.counted.lists], [1, 1]);
});

test("a failed list lists again at the next layers event or the next read moment", async () => {
  for (const moment of ["layers event", "Inspect shows again"] as const) {
    const { registry } = elementRegistry();
    const { counted, mounted } = countedMount(
      async () => {
        throw new FrameError("invalid-message");
      },
      async () => layers,
    );
    registry.elements.setDemand({ inspect: true, hostListens: false });
    const { session } = addFrame(registry, { mounted });
    assert.deepEqual(await registry.elements.prepare(session), {
      kind: "unavailable",
      reason: "list",
    });
    registry.changed();
    registry.emit(session, { type: "geometry" });
    assert.equal(registry.elements.getState(session).kind, "unavailable");
    assert.equal(counted.lists, 1, moment);
    if (moment === "layers event") registry.emit(session, { type: "layers" });
    else {
      registry.elements.setDemand({ inspect: false, hostListens: false });
      registry.elements.setDemand({ inspect: true, hostListens: false });
    }
    assert.equal(registry.elements.getState(session).kind, "pending", moment);
    assert.equal((await registry.elements.prepare(session)).kind, "ready");
    assert.equal(counted.lists, 2, moment);
  }
});

test("a control preview lists its layers but gives and takes no saved element reference", async () => {
  const { registry } = elementRegistry();
  const { session } = addFrame(registry, { documentKey: null });
  const state = await registry.elements.prepare(session);
  assert.equal(state.kind, "ready");
  assert.equal(frameElementRef(session, state, 1), null);
  await assert.rejects(
    scrollToFrameElement(registry, [session], {
      screenPath: "home",
      viewport: "desktop",
      colorScheme: "light",
      documentKey,
      element: 1,
    }),
    { code: "missing-instance" },
  );
});

test("a mount without every element method lists nothing and is unsupported", async () => {
  const { registry } = elementRegistry();
  let lists = 0;
  registry.elements.setDemand({ inspect: true, hostListens: true });
  for (const method of [
    "listElements",
    "listElementBoundaries",
    "elementBoxModel",
    "scrollToElement",
    "pickElements",
  ] as const) {
    const mounted: MountedFrame = elementMount(async () => {
      lists++;
      return layers;
    });
    delete mounted[method];
    const { session } = addFrame(registry, { mounted });
    assert.deepEqual(
      await registry.elements.prepare(session),
      { kind: "unsupported" },
      method,
    );
    registry.emit(session, { type: "layers" });
  }
  assert.equal(lists, 0);
});
