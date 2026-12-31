/**
 * The standby of a live screen's frame holds the live document with which
 * it loaded. A change of that document, such as a new live port after Serve
 * restarts, loads a new standby before the click, and the click never takes
 * a standby of another live document.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, renderHook } from "@testing-library/react";

import { sameOriginAdapter } from "@mokly/frame";

import {
  useFrameElements,
  type FrameElementsInput,
} from "../src/shell/frame_elements.js";
import type { LiveScreenFrame } from "../src/shell/live_screens.js";

import { unregisterDom } from "./dom_teardown.js";

const HOME = "/home.html";
const DETAILS = "/details.html";

/** The live document of `source` on the live port at `origin`. */
function screen(origin: string, source: string): LiveScreenFrame {
  return {
    adapter: sameOriginAdapter(),
    baseUrl: origin,
    documentKey: undefined,
    frame: "details",
    key: `${origin} ${source}`,
    own: false,
  };
}

/** The standby target of Details, with its live document on `origin`. */
function target(origin: string): FrameElementsInput["target"] {
  return {
    key: "details:1",
    id: 1,
    page: "details",
    source: DETAILS,
    detailId: undefined,
    screen: screen(origin, DETAILS),
  };
}

/** A frame of Home that runs live on the first live port. */
function renderElements(t: TestContext) {
  GlobalRegistrator.register({ url: "http://127.0.0.1:4100/" });
  t.after(async () => {
    cleanup();
    await unregisterDom();
  });
  const owner = {};
  const base: FrameElementsInput = {
    away: false,
    source: HOME,
    wanted: HOME,
    documentKey: "home",
    owner,
    page: "home",
    refused: false,
    target: undefined,
    family: undefined,
    screen: screen("http://127.0.0.1:4101", HOME).key,
  };
  return renderHook(
    (input: Partial<FrameElementsInput>) =>
      useFrameElements({ ...base, ...input }),
    { initialProps: {} },
  );
}

test("a new live document of the standby's page loads a new standby before the click", (t) => {
  const hook = renderElements(t);
  hook.rerender({ target: target("http://127.0.0.1:4101") });
  const first = hook.result.current.standby;
  assert.ok(first);
  hook.rerender({ target: target("http://127.0.0.1:4201") });
  const second = hook.result.current.standby;
  assert.ok(second);
  assert.notEqual(second, first);
  assert.equal(second.screen?.key, `http://127.0.0.1:4201 ${DETAILS}`);
});

test("the click does not take a standby of another live document", (t) => {
  const hook = renderElements(t);
  hook.rerender({ target: target("http://127.0.0.1:4101") });
  const standby = hook.result.current.standby;
  assert.ok(standby);
  // The live port changed between the press and the click.
  hook.rerender({
    page: "details",
    source: DETAILS,
    wanted: DETAILS,
    documentKey: "details",
    screen: screen("http://127.0.0.1:4201", DETAILS).key,
    target: target("http://127.0.0.1:4201"),
  });
  assert.notEqual(hook.result.current.live, standby);
  assert.notEqual(hook.result.current.generation, standby.generation);
});
