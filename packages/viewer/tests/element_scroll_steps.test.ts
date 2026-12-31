/**
 * A newer call that takes the inspection between two steps of a scroll to an
 * element ends the scroll with `disposed`, and the frame gets no later request
 * of it. Each test makes the newer call after 0, 1, 2 and more promise steps,
 * until the scroll has sent its next request before that call.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

import type { ElementLayers } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import { describeFrameElement } from "../src/shell/frame_element_descriptions.js";
import { scrollToFrameElement } from "../src/shell/frame_element_inspection.js";
import type { ShellFrameRegistry } from "../src/shell/frame_registry.js";

import {
  addFrame,
  elementMount,
  elementRegistry,
  layers,
} from "./frame_elements_fixture.js";
import {
  deferred,
  sessionFixture,
  type Deferred,
} from "./frame_inspection_fixture.js";

/** The page after a script put an equal `main`, session id 5, in place. */
const replaced: ElementLayers = {
  layers: [{ ...layers.layers[0]!, element: 5 }],
  places: [],
};

/** A frame whose scroll requests wait for the test, and a listed element. */
async function scrollFrame() {
  const page = { layers };
  const requests: Deferred<void>[] = [];
  const mounted = elementMount(async () => page.layers);
  mounted.scrollToElement = () => {
    const request = deferred<void>();
    requests.push(request);
    return request.promise;
  };
  const { registry } = elementRegistry();
  // A pick starts only on a frame whose usage names an instance.
  const { usage } = sessionFixture(elementRegistry().registry, "home");
  const { session } = addFrame(registry, { mounted, usage });
  await registry.elements.prepare(session);
  const element = describeFrameElement(registry, session, 1);
  assert.ok(element);
  return {
    page,
    registry,
    requests,
    scroll: () =>
      scrollToFrameElement(registry, [session], element).then(
        () => "resolved",
        (error: { code?: unknown }) => error.code,
      ),
    /** The page replaces the element, and the frame lists its layers again. */
    async replace() {
      page.layers = replaced;
      registry.elements.layersChanged(session);
      await setImmediate();
    },
  };
}

type ScrollFrame = Awaited<ReturnType<typeof scrollFrame>>;

const missing = () => new FrameError("missing-instance");

/** What starts the steps up to the next request of the scroll. */
const STARTS: Record<string, (frame: ScrollFrame) => Promise<() => unknown>> = {
  "the start of the call": async () => () => undefined,
  "the frame's answer after its new list": async (frame) => {
    await setImmediate();
    await frame.replace();
    return () => frame.requests[0]!.reject(missing());
  },
  "the new list after the frame's answer": async (frame) => {
    await setImmediate();
    frame.requests[0]!.reject(missing());
    await setImmediate();
    return () => void frame.replace();
  },
};

const NEWER: Record<string, (registry: ShellFrameRegistry) => Promise<void>> = {
  "a pick": (registry) => registry.inspection.startPick(registry.values()),
  "a clear": (registry) => registry.inspection.highlightInstance(null, []),
};

for (const [start, prepare] of Object.entries(STARTS))
  for (const [name, take] of Object.entries(NEWER))
    test(`${name} at any promise step after ${start} ends a scroll with disposed and no later request`, async () => {
      const wrong: unknown[] = [];
      let steps = 0;
      let sent = false;
      for (; !sent && steps < 100; steps += 1) {
        const frame = await scrollFrame();
        const call = frame.scroll();
        const before = start === "the start of the call" ? 0 : 1;
        const trigger = await prepare(frame);
        trigger();
        for (let step = 0; step < steps; step += 1) await Promise.resolve();
        const requests = frame.requests.length;
        sent = requests > before;
        await take(frame.registry);
        await setImmediate();
        for (const request of frame.requests) request.resolve();
        const outcome = await call;
        if (outcome !== "disposed" || frame.requests.length !== requests)
          wrong.push({
            steps,
            outcome,
            later: frame.requests.length - requests,
          });
      }
      assert.deepEqual(wrong, []);
      assert.ok(sent && steps > 1, "the call came before and after a request");
    });

for (const [name, take] of Object.entries(NEWER))
  test(`${name} at any promise step after the frame's answer ends a scroll that has no new list yet`, async () => {
    const wrong: unknown[] = [];
    // The scroll waits for the list after fewer steps than this.
    for (let steps = 0; steps < 30; steps += 1) {
      const frame = await scrollFrame();
      let outcome: unknown = "waits";
      const call = frame.scroll().then((ended) => (outcome = ended));
      await setImmediate();
      frame.requests[0]!.reject(missing());
      for (let step = 0; step < steps; step += 1) await Promise.resolve();
      await take(frame.registry);
      await setImmediate();
      if (outcome !== "disposed") wrong.push({ steps, outcome });
      await frame.replace();
      for (const request of frame.requests) request.resolve();
      await call;
      if (frame.requests.length !== 1)
        wrong.push({ steps, requests: frame.requests.length });
    }
    assert.deepEqual(wrong, []);
  });
