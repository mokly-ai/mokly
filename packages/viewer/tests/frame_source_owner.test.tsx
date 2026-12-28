/**
 * The frame's source while the shell's own source changes. The registry of
 * another source always gives the frame a new element, and while the route's
 * delivery holds the frames, the frame opens no document of the old source
 * on the new one.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, renderHook } from "@testing-library/react";

import {
  useFrameGeneration,
  useLoadSource,
} from "../src/shell/frame_source_hook.js";

import { unregisterDom } from "./dom_teardown.js";

const STORED = {};
const LIVE = {};

function browser(t: TestContext) {
  GlobalRegistrator.register({ url: "https://viewer.test/" });
  t.after(async () => {
    cleanup();
    await unregisterDom();
  });
}

test("a frame takes one new element at another source, also at a switch of the screen", (t) => {
  browser(t);
  const { result, rerender } = renderHook(
    ({ owner, page }: { owner: object; page: string }) =>
      useFrameGeneration(`/${page}`, undefined, owner, page),
    { initialProps: { owner: STORED, page: "home" } },
  );
  assert.equal(result.current, 0);
  rerender({ owner: LIVE, page: "home" });
  assert.equal(result.current, 1);
  rerender({ owner: LIVE, page: "home" });
  assert.equal(result.current, 1);
  rerender({ owner: LIVE, page: "details" });
  assert.equal(result.current, 2);
  rerender({ owner: STORED, page: "home" });
  assert.equal(result.current, 3);
});

test("a held frame keeps its load at the same source and drops it at another", (t) => {
  browser(t);
  const load = (source: string) => ({
    identity: { entryPath: "home" },
    source,
  });
  const { result, rerender } = renderHook(
    (input: { owner: object; source: string; waits: boolean }) =>
      useLoadSource(load(input.source), input.waits, input.owner)?.source,
    { initialProps: { owner: STORED, source: "/light", waits: false } },
  );
  rerender({ owner: STORED, source: "/dark", waits: true });
  assert.equal(result.current, "/light");
  rerender({ owner: LIVE, source: "/dark", waits: true });
  assert.equal(result.current, undefined);
  rerender({ owner: LIVE, source: "/dark", waits: false });
  assert.equal(result.current, "/dark");
});
