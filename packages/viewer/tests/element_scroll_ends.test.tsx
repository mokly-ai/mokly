/**
 * What a scroll to an element rejects with when an element pick or an element
 * highlight ends beside it. When the frame of the scroll has no element
 * details any more, such as after a failed list, the call rejects with
 * `unavailable` and one error, as it does with no inspection. Every other end
 * gives `disposed` and no error.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { elementHost } from "./frame_element_host_fixture.js";
import {
  labels,
  pageMount,
  replaced,
  settle,
} from "./frame_element_page_fixture.js";
import { deferred, settled } from "./frame_inspection_fixture.js";
import { readyUpdate, usageUpdateHost } from "./usage_update_harness.js";

type Owner = "pick" | "highlight";
type Viewport = "desktop" | "mobile";
const OWNERS: readonly Owner[] = ["pick", "highlight"];
const ERROR = {
  code: "frame",
  message: "This element is unavailable in the current view.",
};

/** A page whose lists fail once `lists.fail` says so. */
function failingPage() {
  const { mounted, page } = pageMount();
  const lists = { fail: false };
  mounted.listElements = async () => {
    if (lists.fail) throw new FrameError("limit");
    return page.layers;
  };
  return { lists, mounted, page };
}

type Host = Pick<
  Awaited<ReturnType<typeof elementHost>>,
  "element" | "handle" | "mobileElement"
>;

/** Start a pick, or a highlight of both frames. */
async function inspect(host: Host, owner: Owner) {
  const { element, handle, mobileElement } = host;
  await act(() =>
    owner === "pick"
      ? handle().startPick("element")
      : handle().highlightElements([element, mobileElement]),
  );
  await settle();
}

/** Start a scroll in the frame of `viewport`, and read how it settles. */
async function startScroll(host: Host, viewport: Viewport) {
  let call!: Promise<void>;
  await act(async () => {
    call = host
      .handle()
      .scrollToElement(
        viewport === "desktop" ? host.element : host.mobileElement,
      );
    call.catch(() => undefined);
  });
  await settle();
  return () =>
    settled(call).then(
      (value) => value ?? "resolved",
      (error: { code?: unknown }) => error.code,
    );
}

/** Two frames under a pick or a highlight, and a scroll that waits in one. */
async function scrollBeside(t: TestContext, owner: Owner, target: Viewport) {
  const pages = { desktop: failingPage(), mobile: failingPage() };
  const host = await elementHost(t, {
    mounted: pages.desktop.mounted,
    mobileMounted: pages.mobile.mounted,
    viewport: "both",
  });
  await inspect(host, owner);
  const { page } = pages[target];
  const hold = deferred<void>();
  page.hold = hold.promise;
  const outcome = await startScroll(host, target);
  assert.deepEqual([page.scrolls, await outcome()], [[1], "pending"]);
  return {
    host,
    outcome,
    /** The page replaces the element, and the frame answers the scroll. */
    async answer() {
      page.layers = replaced;
      page.hold = undefined;
      hold.resolve();
      await settle();
    },
    /** The next list of each frame fails. */
    async failLists(...viewports: readonly Viewport[]) {
      for (const viewport of viewports) pages[viewport].lists.fail = true;
      for (const viewport of viewports) host.emit({ type: "layers" }, viewport);
      await settle();
    },
    /** What the host heard of the pick, or still sees of the highlight. */
    shown: () =>
      owner === "pick" ? host.picks : labels(host.rendered.container),
  };
}

const ended = (owner: Owner) =>
  owner === "pick" ? ["start", { reason: "evidence" }] : [];

for (const owner of OWNERS)
  for (const first of ["the failed list", "the frame's answer"])
    for (const target of ["desktop", "mobile"] as const)
      test(`a scroll in the ${target} frame beside an element ${owner} rejects with unavailable when its list fails, with ${first} first`, async (t) => {
        const scroll = await scrollBeside(t, owner, target);
        if (first === "the failed list") {
          await scroll.failLists(target);
          await scroll.answer();
        } else {
          await scroll.answer();
          assert.equal(await scroll.outcome(), "pending");
          await scroll.failLists(target);
        }
        assert.equal(await scroll.outcome(), "unavailable");
        assert.deepEqual(scroll.shown(), ended(owner));
        assert.deepEqual(scroll.host.errors, [ERROR]);
      });

for (const owner of OWNERS) {
  test(`a scroll beside an element ${owner} rejects with disposed when only the list of another frame fails`, async (t) => {
    const scroll = await scrollBeside(t, owner, "mobile");
    await scroll.failLists("desktop");
    assert.equal(await scroll.outcome(), "disposed");
    assert.deepEqual(scroll.shown(), ended(owner));
    assert.deepEqual(scroll.host.errors, []);
  });

  test(`a scroll beside an element ${owner} rejects with unavailable when the lists of both frames fail in one turn`, async (t) => {
    const scroll = await scrollBeside(t, owner, "mobile");
    await scroll.failLists("desktop", "mobile");
    assert.equal(await scroll.outcome(), "unavailable");
    assert.deepEqual(scroll.host.errors, [ERROR]);
  });

  test(`a scroll beside an element ${owner} rejects with disposed when a newer call takes the inspection before its list fails`, async (t) => {
    const scroll = await scrollBeside(t, owner, "desktop");
    const { handle, mobileElement } = scroll.host;
    await act(() => handle().highlightElements([mobileElement]));
    assert.equal(await scroll.outcome(), "disposed");
    await scroll.failLists("desktop");
    await scroll.answer();
    assert.equal(await scroll.outcome(), "disposed");
    assert.deepEqual(scroll.host.errors, []);
    // Clear before the end: a highlight still shown at teardown can stop the failure report.
    await act(() => handle().highlightElements([]));
  });

  test(`a scroll that starts after a usage update that the frame rejects beside an element ${owner} rejects with unavailable`, async (t) => {
    const desktop = failingPage();
    const host = await usageUpdateHost(t, desktop.mounted, {
      mobile: failingPage(),
    });
    await inspect(host, owner);
    const updating = deferred<void>();
    desktop.mounted.updateUsage = () => updating.promise;
    host.update(readyUpdate());
    const outcome = await startScroll(host, "desktop");
    assert.equal(await outcome(), "pending");
    updating.reject(new Error("The frame did not take the usage."));
    await settle();
    assert.equal(await outcome(), "unavailable");
    assert.deepEqual(host.errors, [ERROR]);
  });

  for (const start of ["before", "after"] as const)
    test(`a scroll that starts ${start} a usage update whose list fails beside an element ${owner} rejects with ${start === "before" ? "disposed, because the update replaced its layers" : "unavailable"}`, async (t) => {
      const desktop = failingPage();
      const host = await usageUpdateHost(t, desktop.mounted, {
        mobile: failingPage(),
      });
      await inspect(host, owner);
      const updating = deferred<void>();
      desktop.mounted.updateUsage = () => updating.promise;
      const hold = deferred<void>();
      desktop.page.hold = hold.promise;
      const early =
        start === "before" ? await startScroll(host, "desktop") : undefined;
      desktop.lists.fail = true;
      host.update(readyUpdate());
      const outcome = early ?? (await startScroll(host, "desktop"));
      assert.equal(await outcome(), "pending");
      updating.resolve();
      await settle();
      hold.resolve();
      await settle();
      assert.equal(
        await outcome(),
        start === "before" ? "disposed" : "unavailable",
      );
      assert.deepEqual(host.errors, start === "before" ? [] : [ERROR]);
      if (owner === "pick") assert.deepEqual(host.picks, ended(owner));
    });
}

test("a scroll beside an element pick that starts rejects with unavailable when the one list of both fails", async (t) => {
  const list = deferred<typeof replaced>();
  const { mounted } = pageMount();
  mounted.listElements = () => list.promise;
  const host = await elementHost(t, { mounted });
  let pick!: Promise<void>;
  await act(async () => {
    pick = host.handle().startPick("element");
    pick.catch(() => undefined);
  });
  const outcome = await startScroll(host, "desktop");
  assert.equal(await outcome(), "pending");
  list.reject(new FrameError("limit"));
  await settle();
  assert.equal(await outcome(), "unavailable");
  await assert.rejects(pick, { code: "unavailable" });
  assert.deepEqual(host.picks, []);
});

test("a scroll beside a highlight call that took the inspection rejects with unavailable when the failed list ends that call", async (t) => {
  const { lists, mounted, page } = failingPage();
  const host = await elementHost(t, { mounted });
  const off = deferred<void>();
  mounted.highlight = () => off.promise;
  let highlight!: Promise<void>;
  await act(async () => {
    highlight = host.handle().highlightElements([host.element]);
    highlight.catch(() => undefined);
  });
  await settle();
  const hold = deferred<void>();
  page.hold = hold.promise;
  const outcome = await startScroll(host, "desktop");
  lists.fail = true;
  host.emit({ type: "layers" });
  await settle();
  off.resolve();
  await settle();
  assert.equal(await outcome(), "unavailable");
  await assert.rejects(highlight, { code: "unavailable" });
  assert.deepEqual(labels(host.rendered.container), []);
  hold.resolve();
});

for (const owner of OWNERS)
  test(`new usage that ends the start of an element ${owner} rejects a scroll with disposed, also after the list of its frame failed`, async (t) => {
    const pages = { desktop: failingPage(), mobile: failingPage() };
    const { desktop, mobile } = pages;
    const host = await usageUpdateHost(t, desktop.mounted, { mobile });
    // The start waits for the Desktop frame.
    const start = deferred<void>();
    if (owner === "pick") desktop.mounted.pickElements = () => start.promise;
    else desktop.mounted.highlight = () => start.promise;
    let call!: Promise<void>;
    await act(async () => {
      call =
        owner === "pick"
          ? host.handle().startPick("element")
          : host.handle().highlightElements([host.element, host.mobileElement]);
      call.catch(() => undefined);
    });
    await settle();
    const hold = deferred<void>();
    mobile.page.hold = hold.promise;
    const outcome = await startScroll(host, "mobile");
    mobile.lists.fail = true;
    host.emit({ type: "layers" }, "mobile");
    await settle();
    assert.equal(await outcome(), "pending");
    host.update(readyUpdate());
    await settle();
    assert.equal(await outcome(), "disposed");
    await assert.rejects(call, { code: "disposed" });
    assert.deepEqual(host.errors, []);
    start.resolve();
    hold.resolve();
  });
