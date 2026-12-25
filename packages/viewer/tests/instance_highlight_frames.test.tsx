/**
 * The masks and errors of an instance highlight on several frames: the frames
 * of one measurement cycle answer apart, each draws its new boxes at its
 * answer, and the cycle reports one error however many of its frames fail.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import {
  elementHost,
  hostMount,
  visibleBox,
} from "./frame_element_host_fixture.js";
import { labels, outlines, settle } from "./frame_element_page_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

test("each frame of an instance highlight draws its new boxes when it answers, also after another frame of its cycle", async (t) => {
  let left = 20;
  let desktopAnswer = Promise.resolve();
  const mount = (viewport: "desktop" | "mobile") => {
    const mounted = hostMount();
    mounted.listInstanceBoundaries = async () => {
      if (viewport === "desktop") await desktopAnswer;
      const boxes = [{ ...visibleBox, x: left }];
      return [{ key: host.instance.key, ranges: [{ id: "r-0", boxes }] }];
    };
    return mounted;
  };
  const host = await elementHost(t, {
    mounted: mount("desktop"),
    mobileMounted: mount("mobile"),
    viewport: "both",
  });
  const seen = () => ({
    labels: labels(host.rendered.container).length,
    outlines: outlines(host.rendered.container),
  });
  await act(() =>
    host
      .handle()
      .highlightInstances([
        host.instance,
        { ...host.instance, viewport: "mobile" },
      ]),
  );
  await settle();
  const shown = seen();
  // A resize measures both frames in one cycle, and the desktop frame answers
  // after the mobile frame drew.
  left = 60;
  const answer = deferred<void>();
  desktopAnswer = answer.promise;
  act(() => void window.dispatchEvent(new Event("resize")));
  await settle();
  const held = seen();
  answer.resolve();
  await settle();
  const answered = seen();
  // Clear before asserting: a highlight still shown at teardown can stop the failure report.
  await act(() => host.handle().highlightInstances([]));
  assert.deepEqual(
    { shown, held, answered },
    {
      shown: { labels: 2, outlines: { desktop: ["20"], mobile: ["20"] } },
      held: { labels: 2, outlines: { desktop: ["20"], mobile: ["60"] } },
      answered: { labels: 2, outlines: { desktop: ["60"], mobile: ["60"] } },
    },
  );
  assert.deepEqual(host.errors, []);
});

test("an instance highlight reports a cycle that failed on both frames once, also while a frame measures the next cycle", async (t) => {
  let failing = false;
  let mobileAnswer = Promise.resolve();
  const mount = (viewport: "desktop" | "mobile") => {
    const mounted = hostMount();
    mounted.listInstanceBoundaries = async () => {
      if (viewport === "mobile") await mobileAnswer;
      if (failing) throw new FrameError("limit");
      const ranges = [{ id: "r-0", boxes: [visibleBox] }];
      return [{ key: host.instance.key, ranges }];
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
    outlines: outlines(host.rendered.container),
  });
  const resize = async () => {
    act(() => void window.dispatchEvent(new Event("resize")));
    await settle();
    return seen();
  };
  await act(() =>
    host
      .handle()
      .highlightInstances([
        host.instance,
        { ...host.instance, viewport: "mobile" },
      ]),
  );
  await settle();
  failing = true;
  const failed = await resize();
  // The desktop frame recovers and draws while the mobile frame still measures.
  failing = false;
  const answer = deferred<void>();
  mobileAnswer = answer.promise;
  const held = await resize();
  answer.resolve();
  await settle();
  const answered = seen();
  // Clear before asserting: a highlight still shown at teardown can stop the failure report.
  await act(() => host.handle().highlightInstances([]));
  assert.deepEqual(
    { failed, held, answered },
    {
      failed: { errors: ["frame"], outlines: {} },
      held: { errors: ["frame"], outlines: { desktop: ["20"] } },
      answered: {
        errors: ["frame"],
        outlines: { desktop: ["20"], mobile: ["20"] },
      },
    },
  );
});
