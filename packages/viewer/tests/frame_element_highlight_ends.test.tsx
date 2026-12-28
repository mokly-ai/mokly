/**
 * What ends a shown element highlight: a failed measurement of its frame
 * keeps it, as it keeps an instance highlight, and a failed list or a lost
 * match ends it for good, also while another highlight call is pending.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act } from "@testing-library/react";

import type { ElementLayers } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import {
  elementHost,
  fixtureLayers,
  visibleBox,
} from "./frame_element_host_fixture.js";
import { labels, outlines, settle } from "./frame_element_page_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

test("an element highlight reports each cycle of failed measurements once, and each frame draws again after its next good one", async (t) => {
  // The left edge that each frame measures, or none where it fails.
  const x: Record<"desktop" | "mobile", number | undefined> = {
    desktop: 20,
    mobile: 20,
  };
  let desktopAnswer = Promise.resolve();
  const mount = (viewport: keyof typeof x) => {
    const mounted = elementMount(async () => fixtureLayers);
    mounted.listElementBoundaries = async (elements) => {
      if (viewport === "desktop") await desktopAnswer;
      const left = x[viewport];
      if (left === undefined) throw new FrameError("limit");
      const box = { ...visibleBox, x: left };
      return elements.map((element) => ({ element, boxes: [box] }));
    };
    return mounted;
  };
  const host = await elementHost(t, {
    mounted: mount("desktop"),
    mobileMounted: mount("mobile"),
    viewport: "both",
  });
  const seen = () => ({
    errors: host.errors.map(({ code }) => code),
    labels: labels(host.rendered.container),
    outlines: outlines(host.rendered.container),
  });
  // A resize measures both frames in one cycle, and the desktop frame answers
  // after the mobile frame drew.
  const measure = async (desktop: number | undefined, mobile?: number) => {
    Object.assign(x, { desktop, mobile });
    const answer = deferred<void>();
    desktopAnswer = answer.promise;
    act(() => void window.dispatchEvent(new Event("resize")));
    await settle();
    answer.resolve();
    await settle();
    return seen();
  };
  await act(() =>
    host.handle().highlightElements([host.element, host.mobileElement]),
  );
  await settle();
  const cycles = [
    seen(),
    await measure(undefined),
    await measure(undefined, 40),
    await measure(60, 60),
  ];
  // Clear before asserting: a highlight still shown at teardown can stop the failure report.
  await act(() => host.handle().highlightElements([]));
  const name = "main.action";
  assert.deepEqual(cycles, [
    {
      errors: [],
      labels: [name, name],
      outlines: { desktop: ["20"], mobile: ["20"] },
    },
    { errors: ["frame"], labels: [], outlines: {} },
    {
      errors: ["frame", "frame"],
      labels: [name],
      outlines: { mobile: ["40"] },
    },
    {
      errors: ["frame", "frame"],
      labels: [name, name],
      outlines: { desktop: ["60"], mobile: ["60"] },
    },
  ]);
});

test("an element highlight reports a failed measurement whose next measurement starts before the highlight draws", async (t) => {
  let failing = false;
  const mounted = elementMount(async () => fixtureLayers);
  mounted.listElementBoundaries = async (elements) => {
    if (failing) throw new FrameError("limit");
    return elements.map((element) => ({ element, boxes: [visibleBox] }));
  };
  const host = await elementHost(t, { mounted });
  const measure = () => void window.dispatchEvent(new Event("resize"));
  await act(() => host.handle().highlightElements([host.element]));
  await settle();
  // One `act` draws once at its end, after the second measurement started.
  await act(async () => {
    failing = true;
    measure();
    await new Promise(requestAnimationFrame);
    await flush();
    failing = false;
    measure();
  });
  await settle();
  const errors = host.errors.map(({ code }) => code);
  const drawn = outlines(host.rendered.container);
  // Clear before asserting: a highlight still shown at teardown can stop the failure report.
  await act(() => host.handle().highlightElements([]));
  assert.deepEqual(
    { drawn, errors },
    { drawn: { desktop: ["20"] }, errors: ["frame"] },
  );
});

/**
 * A viewer that shows an element highlight on the desktop frame, whose lists
 * `lists` answers in turn, while a second call waits for its measurement of
 * the mobile frame, which `answer` settles.
 */
async function pendingSecondCall(
  t: TestContext,
  lists: readonly (() => ElementLayers)[],
) {
  let list = 0;
  const mounted = elementMount(async () => lists[list++]!());
  mounted.listElementBoundaries = async (elements) =>
    elements.map((element) => ({ element, boxes: [visibleBox] }));
  const answer = deferred<void>();
  const measuring = deferred<void>();
  const mobileMounted = elementMount(async () => fixtureLayers);
  mobileMounted.listElementBoundaries = async (elements) => {
    measuring.resolve();
    await answer.promise;
    return elements.map((element) => ({ element, boxes: [visibleBox] }));
  };
  const host = await elementHost(t, {
    mounted,
    mobileMounted,
    viewport: "both",
  });
  const drawn = () => outlines(host.rendered.container);
  await act(() => host.handle().highlightElements([host.element]));
  await settle();
  const shown = drawn();
  let call!: Promise<void>;
  await act(async () => {
    call = host.handle().highlightElements([host.mobileElement]);
    call.catch(() => undefined);
    await measuring.promise;
  });
  const relist = async () => {
    host.emit({ type: "layers" });
    await settle();
    return drawn();
  };
  return { answer, call, drawn, host, relist, shown };
}

test("a list that fails while another highlight call is pending ends the shown element highlight, and neither a later list nor the call's rejection draws it again", async (t) => {
  const { answer, call, drawn, host, relist, shown } = await pendingSecondCall(
    t,
    [
      () => fixtureLayers,
      () => {
        throw new FrameError("invalid-message");
      },
      () => fixtureLayers,
    ],
  );
  const failed = await relist();
  const listed = await relist();
  answer.reject(new FrameError("limit"));
  await act(() => assert.rejects(call, { code: "limit" }));
  await settle();
  const rejected = drawn();
  // Clear before asserting: a highlight still shown at teardown can stop the failure report.
  await act(() => host.handle().highlightElements([]));
  assert.deepEqual(
    { shown, failed, listed, rejected },
    { shown: { desktop: ["20"] }, failed: {}, listed: {}, rejected: {} },
  );
});

test("a list without the highlighted element ends the shown element highlight while another highlight call is pending, and the call then shows its own", async (t) => {
  const { answer, call, drawn, host, relist, shown } = await pendingSecondCall(
    t,
    [
      () => fixtureLayers,
      () => ({
        layers: [{ ...fixtureLayers.layers[0]!, element: 2, tag: "aside" }],
        places: [],
      }),
    ],
  );
  const lost = await relist();
  answer.resolve();
  await act(() => call);
  await settle();
  const resolved = drawn();
  // Clear before asserting: a highlight still shown at teardown can stop the failure report.
  await act(() => host.handle().highlightElements([]));
  assert.deepEqual(
    { shown, lost, resolved },
    { shown: { desktop: ["20"] }, lost: {}, resolved: { mobile: ["20"] } },
  );
});
