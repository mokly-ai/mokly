import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import {
  elementHost,
  fixtureLayers,
  hostMount,
  visibleBox,
} from "./frame_element_host_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

test("a host receives listed hover and click descriptions and null when no element can be named", async (t) => {
  const host = await elementHost(t);
  host.update(undefined, true);
  await act(flush);
  const hit = { key: host.instance.key, boxes: [visibleBox] };
  host.emit({ type: "hover", ...hit, element: 1 });
  host.emit({ type: "hover", key: null, boxes: [] });
  host.emit({ type: "click", ...hit, element: 1 });
  host.emit({ type: "click", ...hit, element: 2 });
  host.emit({ type: "click", key: null, boxes: [], element: 1 });
  // Each description waits for its measurement, in the order of the events.
  await act(flush);
  assert.deepEqual(
    host.hovered.map(({ element }) => element),
    [host.element, null],
  );
  assert.deepEqual(
    host.clicked.map(({ element }) => element),
    [host.element, null],
  );
  assert.deepEqual(host.errors, []);
});

test("concurrent element picks share activation and a click outside an instance selects the element", async (t) => {
  const listEntered = deferred<void>();
  const list = deferred<void>();
  const calls: string[] = [];
  const mounted = elementMount(async () => {
    listEntered.resolve();
    await list.promise;
    return fixtureLayers;
  });
  mounted.highlight = async (_keys, mode) => {
    calls.push(mode);
  };
  mounted.pickElements = async (active) => {
    calls.push(`pick:${active}`);
  };
  const host = await elementHost(t, { mounted });
  const handle = host.handle();
  await act(async () => {
    const first = handle.startPick("element");
    const concurrent = handle.startPick("element");
    assert.equal(first, concurrent);
    await listEntered.promise;
    assert.deepEqual(calls, []);
    assert.deepEqual(host.picks, []);
    list.resolve();
    await first;
  });
  assert.deepEqual(calls, ["off", "pick:true"]);
  host.emit({ type: "click", key: null, boxes: [], element: 1 });
  host.emit({ type: "click", key: null, boxes: [], element: 1 });
  await act(flush);
  assert.deepEqual(host.picks, [
    "start",
    { reason: "selected", element: host.element },
  ]);
  assert.deepEqual(host.clicked, []);
  assert.equal(calls.filter((call) => call === "pick:false").length, 1);
});

test("a first failed list rejects activation with unavailable before sending pickElements", async (t) => {
  const mounted = elementMount(async () => {
    throw new FrameError("invalid-message");
  });
  const pick = t.mock.fn(async () => {});
  mounted.pickElements = pick;
  const host = await elementHost(t, { mounted });
  await act(async () => {
    await assert.rejects(host.handle().startPick("element"), {
      code: "unavailable",
    });
  });
  assert.deepEqual(host.picks, []);
  assert.equal(pick.mock.callCount(), 0);
  assert.deepEqual(
    host.errors.map(({ code }) => code),
    ["frame"],
  );
});

test("an element pick starts on the frame that lists when another frame fails its first list", async (t) => {
  let desktopLists = 0;
  const desktop = elementMount(async () => {
    desktopLists++;
    throw new FrameError("invalid-message");
  });
  const mobile = hostMount();
  const pickDesktop = t.mock.fn(async (_active: boolean) => {});
  const pickMobile = t.mock.fn(async (_active: boolean) => {});
  desktop.pickElements = pickDesktop;
  mobile.pickElements = pickMobile;
  const host = await elementHost(t, {
    mounted: desktop,
    mobileMounted: mobile,
    viewport: "both",
  });

  assert.equal(desktopLists, 0);
  await act(async () => {
    await assert.doesNotReject(host.handle().startPick("element"));
  });
  host.emit({ type: "geometry" }, "desktop");
  await act(flush);
  assert.equal(desktopLists, 1);
  assert.equal(pickDesktop.mock.callCount(), 0);
  assert.deepEqual(
    pickMobile.mock.calls.map(({ arguments: args }) => args),
    [[true]],
  );
  assert.deepEqual(host.picks, ["start"]);
  assert.deepEqual(host.errors, []);
});

test("a page change whose list fails during an element pick ends it once with evidence", async (t) => {
  let lists = 0;
  const mounted = elementMount(async () => {
    if (++lists > 1) throw new FrameError("invalid-message");
    return fixtureLayers;
  });
  const host = await elementHost(t, { mounted });
  await act(() => host.handle().startPick("element"));
  host.emit({ type: "layers" });
  await act(flush);
  // A failed list lists again at the next layers event.
  host.emit({ type: "layers" });
  await act(flush);
  assert.equal(lists, 3);
  assert.deepEqual(host.picks, ["start", { reason: "evidence" }]);
  assert.deepEqual(host.errors, []);
});

test("an element pick lists a frame once, and a layers event in Changes lists the held layers again before the next pick", async (t) => {
  const calls: string[] = [];
  const mounted = elementMount(async () => {
    calls.push("list");
    return fixtureLayers;
  });
  mounted.pickElements = async (active) => {
    calls.push(`pick:${active}`);
  };
  const host = await elementHost(t, { mounted });
  const handle = host.handle();
  await act(() => handle.startPick("element"));
  act(() => handle.cancelPick());
  await act(() => handle.startPick("element"));
  act(() => handle.cancelPick());
  assert.deepEqual(calls, [
    "list",
    "pick:true",
    "pick:false",
    "pick:true",
    "pick:false",
  ]);
  host.emit({ type: "layers" });
  await act(flush);
  assert.equal(calls.at(-1), "list");
  await act(() => handle.startPick("element"));
  assert.deepEqual(calls.slice(-2), ["list", "pick:true"]);
});

test("a frame whose later list fails offers no element while the other Current frame can pick", async (t) => {
  let lists = 0;
  const mobile = elementMount(async () => {
    if (++lists > 1) throw new FrameError("invalid-message");
    return fixtureLayers;
  });
  const mobilePicks: boolean[] = [];
  mobile.pickElements = async (active) => {
    mobilePicks.push(active);
  };
  const host = await elementHost(t, {
    mobileMounted: mobile,
    viewport: "both",
  });
  const handle = host.handle();
  await act(() => handle.startPick("element"));
  act(() => handle.cancelPick());
  host.emit({ type: "layers" }, "mobile");
  await act(flush);
  await act(() => handle.startPick("element"));
  host.emit({ type: "click", key: null, boxes: [], element: 1 }, "mobile");
  assert.deepEqual(host.picks, ["start", { reason: "cancelled" }, "start"]);
  host.emit({ type: "click", key: null, boxes: [], element: 1 });
  await act(flush);
  assert.deepEqual(host.picks.at(-1), {
    reason: "selected",
    element: host.element,
  });
  assert.deepEqual(mobilePicks, [true, false]);
});

for (const code of ["unavailable", "invalid-boundary"] as const) {
  test(`an element request with ${code} from usage or markers ends the pick and preserves the rejection`, async (t) => {
    const mounted = hostMount();
    mounted.scrollToElement = async () => {
      throw new FrameError(code);
    };
    mounted.listInstanceBoundaries = async () => {
      throw new FrameError(code);
    };
    const host = await elementHost(t, { mounted });
    await act(() => host.handle().startPick("element"));
    await act(async () => {
      await assert.rejects(host.handle().scrollToElement(host.element), {
        code,
      });
    });
    assert.deepEqual(host.picks, ["start", { reason: "error" }]);
    assert.deepEqual(
      host.errors.map(({ code }) => code),
      ["frame"],
    );
  });
}

test("an instance request with broken markers ends an element pick and reports one frame error", async (t) => {
  const mounted = hostMount();
  mounted.scrollTo = async () => {
    throw new FrameError("invalid-boundary");
  };
  const host = await elementHost(t, { mounted });
  await act(() => host.handle().startPick("element"));
  await act(async () => {
    await assert.rejects(host.handle().scrollToInstance(host.instance), {
      code: "invalid-boundary",
    });
  });
  assert.deepEqual(host.picks, ["start", { reason: "error" }]);
  assert.deepEqual(
    host.errors.map(({ code }) => code),
    ["frame"],
  );
});
