/**
 * Stale matches: a frame that lists its layers again, or that answers a
 * request for a listed element with `missing-instance`, because its page
 * replaced the element, makes the highlight, the marker, and the scroll
 * follow the description to the new element in the frame's next list, with
 * no error. A highlight of several frames matches again only the frames whose
 * match is stale.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { elementHost, fixtureLayers } from "./frame_element_host_fixture.js";
import {
  labels,
  outlines,
  pageMount,
  replaced,
  settle,
} from "./frame_element_page_fixture.js";
import { deferred, settled } from "./frame_inspection_fixture.js";

test("a highlight of two frames matches again only the frame that lists again, and the other frame keeps its match and its measurements until its own list", async (t) => {
  const desktop = pageMount();
  const mobile = pageMount();
  const host = await elementHost(t, {
    mounted: desktop.mounted,
    mobileMounted: mobile.mounted,
    viewport: "both",
  });
  // A desktop marker shares the desktop frame's measurements.
  host.update([
    { id: "comment", element: host.element, content: <span>Comment</span> },
  ]);
  await act(() =>
    host.handle().highlightElements([host.element, host.mobileElement]),
  );
  await settle();
  const drawn = () => ({
    outlines: outlines(host.rendered.container),
    marker: {
      states: host.markerStates.at(-1),
      left: host.rendered.queryByText("Comment")?.parentElement?.style.left,
    },
  });
  const shown = drawn();
  // Both pages put an equal `main` in place, 40 pixels to the right, and
  // desktop measurements wait from now on. Only the mobile frame lists again.
  const hold = deferred<void>();
  desktop.page.hold = hold.promise;
  desktop.page.layers = replaced;
  mobile.page.layers = replaced;
  const desktopReads = desktop.page.reads.length;
  host.emit({ type: "layers" }, "mobile");
  await settle();
  const mobileListed = {
    ...drawn(),
    desktopReads: desktop.page.reads.slice(desktopReads),
  };
  desktop.page.hold = undefined;
  hold.resolve();
  host.emit({ type: "layers" });
  await settle();
  const desktopListed = {
    ...drawn(),
    labels: labels(host.rendered.container),
    read: desktop.page.reads.at(-1),
  };
  // Clear before asserting: a highlight still shown at teardown can stop the failure report.
  await act(() => host.handle().highlightElements([]));
  const states = [{ id: "comment", status: "visible", match: "exact" }];
  assert.deepEqual(shown, {
    outlines: { desktop: ["20"], mobile: ["20"] },
    marker: { states, left: "20px" },
  });
  assert.deepEqual(mobileListed, {
    outlines: { desktop: ["20"], mobile: ["60"] },
    marker: { states, left: "20px" },
    desktopReads: [],
  });
  assert.deepEqual(desktopListed, {
    outlines: { desktop: ["60"], mobile: ["60"] },
    marker: { states, left: "60px" },
    labels: ["main.action", "main.action"],
    read: [5],
  });
  assert.deepEqual(host.errors, []);
});

test("a marker and a highlight whose element the page replaced wait for the next list and follow the new element with no error", async (t) => {
  const { mounted, page } = pageMount();
  const host = await elementHost(t, { mounted });
  host.update([
    { id: "comment", element: host.element, content: <span>Comment</span> },
  ]);
  await act(() => host.handle().highlightElements([host.element]));
  await settle();
  const marker = () => ({
    states: host.markerStates.at(-1),
    left: host.rendered.queryByText("Comment")?.parentElement?.style.left,
    labels: labels(host.rendered.container),
  });
  // The page puts an equal `main` in place, and a geometry event reads the
  // old `main` before the frame's `layers` event comes.
  page.layers = replaced;
  host.emit({ type: "geometry" });
  await settle();
  const waiting = { ...marker(), rejected: page.rejected };
  host.emit({ type: "layers" });
  await settle();
  const followed = { ...marker(), read: page.reads.at(-1) };
  await act(() => host.handle().highlightElements([]));
  const states = [{ id: "comment", status: "visible", match: "exact" }];
  assert.deepEqual(waiting, {
    states,
    left: "20px",
    labels: ["main.action"],
    rejected: 1,
  });
  assert.deepEqual(followed, {
    states,
    left: "60px",
    labels: ["main.action"],
    read: [5],
  });
  assert.deepEqual(host.errors, []);
});

/** A mount whose page replaces its `main` once the frame has listed it. */
function replacingMount() {
  const mount = pageMount();
  const { page } = mount;
  mount.mounted.listElements = async () => {
    const listed = page.layers;
    page.layers = replaced;
    return listed;
  };
  return mount;
}

test("a scroll follows the element that the page put in place of the matched one during the call", async (t) => {
  const { mounted, page } = replacingMount();
  const host = await elementHost(t, { mounted });
  let call!: Promise<void>;
  await act(async () => {
    call = host.handle().scrollToElement(host.element);
    call.catch(() => undefined);
  });
  await settle();
  const waiting = [...page.scrolls];
  host.emit({ type: "layers" });
  await act(async () => {
    await call;
  });
  assert.deepEqual(
    { waiting, scrolls: page.scrolls },
    { waiting: [1], scrolls: [1, 5] },
  );
  assert.deepEqual(host.errors, []);
});

for (const method of ["scrollToElement", "highlightElements"] as const)
  for (const moment of ["before", "after"] as const)
    test(`${method} rejects with unavailable and starts no other list when the frame's next list fails ${moment} its missing-instance answer`, async (t) => {
      const { mounted, page } = pageMount();
      const results = [fixtureLayers, undefined, replaced];
      let lists = 0;
      mounted.listElements = async () => {
        const listed = results[lists++];
        if (!listed) throw new FrameError("limit");
        return listed;
      };
      const host = await elementHost(t, { mounted });
      const hold = deferred<void>();
      page.hold = hold.promise;
      const start = () =>
        method === "scrollToElement"
          ? host.handle().scrollToElement(host.element)
          : host.handle().highlightElements([host.element]);
      let call!: Promise<void>;
      await act(async () => {
        call = start();
        call.catch(() => undefined);
      });
      await settle();
      const answer = async () => {
        page.hold = undefined;
        hold.resolve();
        await settle();
      };
      page.layers = replaced;
      if (moment === "after") await answer();
      const waiting = await settled(call);
      host.emit({ type: "layers" });
      await settle();
      if (moment === "before") await answer();
      const failed = {
        result: await settled(call).catch(
          (error: { code?: unknown }) => error.code,
        ),
        lists,
        scrolls: [...page.scrolls],
      };
      // The next call is a new read moment, so it lists the frame again.
      await act(start);
      const next = lists;
      await act(() => host.handle().highlightElements([]));
      assert.equal(waiting, "pending");
      assert.deepEqual(failed, {
        result: "unavailable",
        lists: 2,
        scrolls: method === "scrollToElement" ? [1] : [],
      });
      assert.equal(next, 3);
    });

test("a scroll whose frame lists again after a failed list, before its missing-instance answer, uses that latest list", async (t) => {
  const { mounted, page } = pageMount();
  const latest = deferred<typeof replaced>();
  const results = [
    async () => fixtureLayers,
    () => Promise.reject(new FrameError("limit")),
    () => latest.promise,
  ];
  let lists = 0;
  mounted.listElements = () => results[lists++]!();
  const host = await elementHost(t, { mounted });
  const hold = deferred<void>();
  page.hold = hold.promise;
  let call!: Promise<void>;
  await act(async () => {
    call = host.handle().scrollToElement(host.element);
    call.catch(() => undefined);
  });
  await settle();
  page.layers = replaced;
  // The second event comes while the list of the first one runs.
  host.emit({ type: "layers" });
  host.emit({ type: "layers" });
  await settle();
  page.hold = undefined;
  hold.resolve();
  await settle();
  const listing = await settled(call);
  latest.resolve(replaced);
  await act(() => call);
  assert.equal(listing, "pending");
  assert.deepEqual(
    { lists, scrolls: page.scrolls },
    { lists: 3, scrolls: [1, 5] },
  );
});

test("a highlight call waits five seconds for the next list of a frame that rejects its element, then rejects with missing-instance", async (t) => {
  // The frame sends no `layers` event after its page replaced the `main`.
  const { mounted, page } = replacingMount();
  const host = await elementHost(t, { mounted });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let call!: Promise<void>;
  await act(async () => {
    call = host.handle().highlightElements([host.element]);
    call.catch(() => undefined);
  });
  await settle();
  t.mock.timers.tick(4_999);
  const beforeLimit = await settled(call);
  t.mock.timers.tick(1);
  const atLimit = await settled(call).catch(
    (error: { code?: unknown }) => error.code,
  );
  // The real clock comes back before the page's globals go.
  t.mock.timers.reset();
  assert.deepEqual(
    { beforeLimit, atLimit, rejected: page.rejected },
    { beforeLimit: "pending", atLimit: "missing-instance", rejected: 1 },
  );
  assert.deepEqual(labels(host.rendered.container), []);
});
