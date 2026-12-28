/**
 * A canvas frame that gets another source of its page while its cross-origin
 * element still loads its first page takes a new element, and it keeps the
 * picture that it shows. An element that has shown a page keeps its place.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, cleanup, renderHook } from "@testing-library/react";

import { postMessageAdapter } from "@mokly/frame";

import { fakeFrame, frameView } from "../../../tests/helpers/fake_frame.js";
import { useFrameElements } from "../src/shell/frame_elements.js";
import { useFrameGeneration } from "../src/shell/frame_source_hook.js";
import { newFrameElement } from "../src/shell/frame_standby_record.js";

import { unregisterDom } from "./dom_teardown.js";

const REGISTRY = {};
const PAGES = "https://frames.test/static/mokly-generated";

/** The elements of a frame that shows `source`, a view of the page `page`. */
function renderFrame(t: TestContext, page: string, source: string) {
  GlobalRegistrator.register({ url: "https://viewer.test/" });
  t.after(async () => {
    cleanup();
    await unregisterDom();
  });
  const hook = renderHook(
    (input: { page: string; source: string }) =>
      useFrameElements({
        away: false,
        source: input.source,
        wanted: input.source,
        documentKey: input.source,
        owner: REGISTRY,
        page: input.page,
        refused: false,
        target: undefined,
        family: undefined,
      }),
    { initialProps: { page, source } },
  );
  const now = () => hook.result.current;
  return {
    now,
    set: (page: string, source: string) =>
      act(() => hook.rerender({ page, source })),
    /** Mount the live element on another origin, as the shell does. */
    mount(source: string) {
      const fake = fakeFrame();
      now().live.element = fake.frame;
      now().live.src = source;
      void postMessageAdapter({ frameOrigin: "https://frames.test" })
        .mount(fake.frame, { ...frameView, url: new URL(source) })
        .catch(() => {});
      return fake;
    },
  };
}

test("another source while the first page loads gives a new element and keeps the picture of the page that the reader left", (t) => {
  const home = `${PAGES}/home/index.html`;
  const light = `${PAGES}/other/index.html`;
  const dark = `${PAGES}/other/index.dark.html`;
  const frame = renderFrame(t, "home", home);
  frame.mount(home).load();
  const left = frame.now().live;
  // The page of Home has painted, so it stays as the picture of the switch.
  left.state = "painted";

  frame.set("other", light);
  const first = frame.now().live;
  assert.equal(frame.now().picture, left);
  frame.mount(light);
  frame.set("other", dark);
  const second = frame.now().live;
  assert.notEqual(second.generation, first.generation);
  assert.equal(second.generation, frame.now().generation);
  assert.equal(frame.now().picture, left);

  frame.mount(dark).load();
  frame.set("other", light);
  assert.equal(frame.now().live, second, "an element that has shown a page");
});

test("a document's frame takes a new element for another scheme only while its first page loads", (t) => {
  GlobalRegistrator.register({ url: "https://viewer.test/" });
  t.after(async () => {
    cleanup();
    await unregisterDom();
  });
  const light = `${PAGES}/guide/index.html`;
  const dark = `${PAGES}/guide/index.dark.html`;
  const element = newFrameElement(0, undefined);
  const hook = renderHook(
    (source: string) =>
      useFrameGeneration(source, source, REGISTRY, undefined, element),
    { initialProps: light },
  );
  const mount = (source: string) => {
    const fake = fakeFrame();
    element.element = fake.frame;
    void postMessageAdapter({ frameOrigin: "https://frames.test" })
      .mount(fake.frame, { ...frameView, url: new URL(source) })
      .catch(() => {});
    return fake;
  };
  mount(light);
  hook.rerender(dark);
  assert.equal(hook.result.current, 1);
  mount(dark).load();
  hook.rerender(light);
  assert.equal(hook.result.current, 1);
});
