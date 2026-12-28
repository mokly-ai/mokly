/**
 * The message of a failure names what the host asked for: an element for
 * `highlightElements`, `scrollToElement`, and an element pick, and an
 * instance for the instance operations.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { MountedFrame } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import {
  elementHost,
  hostMount,
  visibleBox,
} from "./frame_element_host_fixture.js";
import { settle } from "./frame_element_page_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

type Host = Awaited<ReturnType<typeof elementHost>>;

const ELEMENT = "This element is unavailable in the current view.";
const INSTANCE = "This instance is unavailable in the current view.";

const refused = async () => {
  throw new Error("The frame refused.");
};

const CALLS: readonly (readonly [
  string,
  (mounted: MountedFrame) => void,
  (host: Host) => Promise<void>,
  string,
])[] = [
  [
    "highlightElements",
    (mounted) => (mounted.listElementBoundaries = refused),
    (host) => host.handle().highlightElements([host.element]),
    ELEMENT,
  ],
  [
    "scrollToElement",
    (mounted) => (mounted.scrollToElement = refused),
    (host) => host.handle().scrollToElement(host.element),
    ELEMENT,
  ],
  [
    "a start of an element pick",
    (mounted) => (mounted.pickElements = refused),
    (host) => host.handle().startPick("element"),
    ELEMENT,
  ],
  [
    "scrollToInstance",
    (mounted) => (mounted.scrollTo = refused),
    (host) => host.handle().scrollToInstance(host.instance),
    INSTANCE,
  ],
];

for (const [name, fail, call, message] of CALLS)
  test(`a failure of ${name} says "${message}" in its rejection and in one error`, async (t) => {
    const mounted = hostMount();
    fail(mounted);
    const host = await elementHost(t, { mounted });
    await act(() => assert.rejects(call(host), { message }));
    assert.deepEqual(host.errors, [{ code: "frame", message }]);
  });

for (const [target, message] of [
  ["element", ELEMENT],
  ["instance", INSTANCE],
] as const) {
  test(`a frame error that ends an ${target} pick names the ${target}`, async (t) => {
    const host = await elementHost(t);
    await act(() => host.handle().startPick(target));
    host.emit({ type: "error", code: "timeout" });
    await act(flush);
    assert.deepEqual(host.errors, [{ code: "frame", message }]);
  });

  test(`a failed measurement of a shown ${target} highlight names the ${target}`, async (t) => {
    const mounted = hostMount();
    mounted.listInstanceBoundaries = async () => [
      { key: host.instance.key, ranges: [{ id: "r-0", boxes: [visibleBox] }] },
    ];
    mounted.listElementBoundaries = async (elements) =>
      elements.map((element) => ({ element, boxes: [visibleBox] }));
    const host = await elementHost(t, { mounted });
    await act(() =>
      target === "element"
        ? host.handle().highlightElements([host.element])
        : host.handle().highlightInstances([host.instance]),
    );
    mounted.listElementBoundaries = refused;
    mounted.listInstanceBoundaries = refused;
    host.emit({ type: "geometry" });
    await act(() => settle());
    assert.deepEqual(host.errors, [{ code: "frame", message }]);
  });
}

test("a failed request that ends an active element pick names the element", async (t) => {
  const mounted = hostMount();
  mounted.scrollTo = async () => {
    throw new FrameError("unavailable");
  };
  const host = await elementHost(t, { mounted });
  await act(() => host.handle().startPick("element"));
  await act(() =>
    assert.rejects(host.handle().scrollToInstance(host.instance), {
      code: "unavailable",
    }),
  );
  assert.deepEqual(host.errors, [{ code: "frame", message: ELEMENT }]);
});

test("an event of an unknown instance that ends an element pick names the element", async (t) => {
  const host = await elementHost(t);
  await act(() => host.handle().startPick("element"));
  host.emit({ type: "hover", key: "gone", boxes: [] });
  await act(flush);
  assert.deepEqual(host.picks, ["start", { reason: "error" }]);
  assert.deepEqual(host.errors, [{ code: "frame", message: ELEMENT }]);
});

test("a failed measurement of an element highlight names the element while an instance pick starts", async (t) => {
  const mounted = hostMount();
  mounted.listElementBoundaries = async (elements) =>
    elements.map((element) => ({ element, boxes: [visibleBox] }));
  const host = await elementHost(t, { mounted });
  await act(() => host.handle().highlightElements([host.element]));
  const answer = deferred<void>();
  mounted.highlight = () => answer.promise;
  const start = host.handle().startPick();
  mounted.listElementBoundaries = refused;
  host.emit({ type: "geometry" });
  await act(() => settle());
  assert.deepEqual(host.errors, [{ code: "frame", message: ELEMENT }]);
  answer.resolve();
  await act(() => start);
});

for (const [target, message] of [
  ["element", ELEMENT],
  ["instance", INSTANCE],
] as const)
  test(`a frame error of a shown ${target} highlight names the ${target} while a pick of the other target starts`, async (t) => {
    const mounted = hostMount();
    mounted.listElementBoundaries = async (elements) =>
      elements.map((element) => ({ element, boxes: [visibleBox] }));
    const host = await elementHost(t, { mounted });
    await act(() =>
      target === "element"
        ? host.handle().highlightElements([host.element])
        : host.handle().highlightInstances([host.instance]),
    );
    const start = host
      .handle()
      .startPick(target === "element" ? "instance" : "element");
    const rejected = assert.rejects(start, { code: "disposed" });
    host.emit({ type: "error", code: "timeout" });
    await act(() => rejected);
    assert.deepEqual(host.errors, [{ code: "frame", message }]);
  });
