/**
 * The masks of an instance highlight on several frames: the frames of one
 * measurement cycle answer apart, and each draws its new boxes at its answer.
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
  let left: number | undefined = 20;
  let desktopAnswer = Promise.resolve();
  const mount = (viewport: "desktop" | "mobile") => {
    const mounted = hostMount();
    mounted.listInstanceBoundaries = async () => {
      if (viewport === "desktop") await desktopAnswer;
      if (left === undefined) throw new FrameError("limit");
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
    errors: host.errors.map(({ code }) => code),
    labels: labels(host.rendered.container).length,
    outlines: outlines(host.rendered.container),
  });
  // A resize measures both frames in one cycle, and the desktop frame answers
  // after the mobile frame drew.
  const measure = async (next: number | undefined) => {
    left = next;
    const answer = deferred<void>();
    desktopAnswer = answer.promise;
    act(() => void window.dispatchEvent(new Event("resize")));
    await settle();
    const held = seen();
    answer.resolve();
    await settle();
    return { held, answered: seen() };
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
  const cycles = [
    seen(),
    await measure(60),
    await measure(undefined),
    await measure(80),
  ];
  // Clear before asserting: a highlight still shown at teardown can stop the failure report.
  await act(() => host.handle().highlightInstances([]));
  const at = (left: string, desktop = left) => ({
    errors: [] as string[],
    labels: 2,
    outlines: { desktop: [desktop], mobile: [left] },
  });
  assert.deepEqual(cycles, [
    at("20"),
    { held: at("60", "20"), answered: at("60") },
    {
      held: {
        errors: ["frame"],
        labels: 1,
        outlines: { desktop: ["60"] },
      },
      answered: { errors: ["frame"], labels: 0, outlines: {} },
    },
    {
      held: {
        errors: ["frame"],
        labels: 1,
        outlines: { mobile: ["80"] },
      },
      answered: { ...at("80"), errors: ["frame"] },
    },
  ]);
});
