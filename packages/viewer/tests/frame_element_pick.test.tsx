import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import { elementHost, visibleBox } from "./frame_element_host_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

test("a host receives checked hover and click references and null when no element can be named", async (t) => {
  const host = await elementHost(t);
  host.update(undefined, true);
  await act(flush);
  const hit = { key: host.instance.key, boxes: [visibleBox] };
  host.emit({ type: "hover", ...hit, element: 0 });
  host.emit({ type: "hover", key: null, boxes: [] });
  host.emit({ type: "click", ...hit, element: 0 });
  host.emit({ type: "click", ...hit, element: 1 });
  host.emit({ type: "click", key: null, boxes: [], element: 0 });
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
  const checkEntered = deferred<void>();
  const check = deferred<void>();
  const calls: string[] = [];
  const mounted = elementMount(async () => {
    checkEntered.resolve();
    await check.promise;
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
    await checkEntered.promise;
    assert.deepEqual(calls, []);
    assert.deepEqual(host.picks, []);
    check.resolve();
    await first;
  });
  assert.deepEqual(calls, ["off", "pick:true"]);
  host.emit({ type: "click", key: null, boxes: [], element: 0 });
  host.emit({ type: "click", key: null, boxes: [], element: 0 });
  assert.deepEqual(host.picks, [
    "start",
    { reason: "selected", element: host.element },
  ]);
  assert.deepEqual(host.clicked, []);
  assert.equal(calls.filter((call) => call === "pick:false").length, 1);
});

test("another target cancels an active element pick before the instance pick starts", async (t) => {
  const calls: string[] = [];
  const mounted = elementMount();
  mounted.highlight = async (_keys, mode) => {
    calls.push(mode);
  };
  const stopped = deferred<void>();
  const stopEntered = deferred<void>();
  mounted.pickElements = async (active) => {
    calls.push(`pick:${active}`);
    if (!active) {
      stopEntered.resolve();
      await stopped.promise;
    }
  };
  const host = await elementHost(t, { mounted });
  const handle = host.handle();
  await act(() => handle.startPick("element"));
  await act(async () => {
    const instancePick = handle.startPick();
    await stopEntered.promise;
    assert.deepEqual(host.picks, ["start", { reason: "cancelled" }]);
    assert.equal(calls.includes("pick"), false);
    stopped.resolve();
    await instancePick;
  });
  assert.deepEqual(host.picks, ["start", { reason: "cancelled" }, "start"]);
  act(() => handle.cancelPick());
});

test("a first failed runtime check rejects activation before sending pickElements", async (t) => {
  const mounted = elementMount(async () => {
    throw new FrameError("invalid-boundary");
  });
  const pick = t.mock.fn(async () => {});
  mounted.pickElements = pick;
  const host = await elementHost(t, { mounted });
  await act(async () => {
    await assert.rejects(host.handle().startPick("element"), {
      code: "invalid-boundary",
    });
  });
  assert.deepEqual(host.picks, []);
  assert.equal(pick.mock.callCount(), 0);
  assert.deepEqual(
    host.errors.map(({ code }) => code),
    ["frame"],
  );
});

test("an element pick starts on the frame that passes when another frame fails its first check", async (t) => {
  let desktopChecks = 0;
  const desktop = elementMount(async () => {
    desktopChecks++;
    throw new FrameError("invalid-boundary");
  });
  const mobile = elementMount();
  const pickDesktop = t.mock.fn(async (_active: boolean) => {});
  const pickMobile = t.mock.fn(async (_active: boolean) => {});
  desktop.pickElements = pickDesktop;
  mobile.pickElements = pickMobile;
  const host = await elementHost(t, {
    mounted: desktop,
    mobileMounted: mobile,
    viewport: "both",
  });

  assert.equal(desktopChecks, 0);
  await act(async () => {
    await assert.doesNotReject(host.handle().startPick("element"));
  });
  host.emit({ type: "geometry" }, "desktop");
  assert.equal(desktopChecks, 1);
  assert.equal(pickDesktop.mock.callCount(), 0);
  assert.deepEqual(
    pickMobile.mock.calls.map(({ arguments: args }) => args),
    [[true]],
  );
  assert.deepEqual(host.picks, ["start"]);
  assert.deepEqual(host.errors, []);
});

test("a page change during an element pick ends it once with evidence", async (t) => {
  const checks: number[] = [];
  const mounted = elementMount(async ({ count }) => {
    checks.push(count);
    if (checks.length > 1) throw new FrameError("invalid-boundary");
  });
  const host = await elementHost(t, { mounted });
  await act(() => host.handle().startPick("element"));
  host.emit({ type: "geometry" });
  await act(flush);
  host.emit({ type: "geometry" });
  await act(flush);
  assert.deepEqual(checks, [1, 1]);
  assert.deepEqual(host.picks, ["start", { reason: "evidence" }]);
  assert.deepEqual(host.errors, []);
});

test("starting an element pick checks a change in Changes before enabling the pick", async (t) => {
  const calls: string[] = [];
  const mounted = elementMount(async () => {
    calls.push("check");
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
    "check",
    "pick:true",
    "pick:false",
    "pick:true",
    "pick:false",
  ]);
  host.emit({ type: "geometry" });
  await act(flush);
  assert.equal(calls.at(-1), "pick:false");
  await act(() => handle.startPick("element"));
  assert.deepEqual(calls.slice(-2), ["check", "pick:true"]);
});

test("a frame that fails its deferred check offers no element while the other Current frame can pick", async (t) => {
  let checks = 0;
  const mobile = elementMount(async () => {
    if (++checks > 1) throw new FrameError("invalid-boundary");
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
  host.emit({ type: "geometry" }, "mobile");
  await act(() => handle.startPick("element"));
  host.emit({ type: "click", key: null, boxes: [], element: 0 }, "mobile");
  assert.deepEqual(host.picks, ["start", { reason: "cancelled" }, "start"]);
  host.emit({ type: "click", key: null, boxes: [], element: 0 });
  assert.deepEqual(host.picks.at(-1), {
    reason: "selected",
    element: host.element,
  });
  assert.deepEqual(mobilePicks, [true, false]);
});

for (const code of ["unavailable", "invalid-boundary"] as const) {
  test(`an element request with ${code} from usage or markers ends the pick and preserves the rejection`, async (t) => {
    const mounted = elementMount();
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

test("an element request with a map mismatch waits for the failed runtime check to end the pick", async (t) => {
  let checks = 0;
  const mounted = elementMount(async () => {
    if (++checks > 1) throw new FrameError("invalid-boundary");
  });
  mounted.scrollToElement = async () => {
    throw new FrameError("invalid-boundary");
  };
  const host = await elementHost(t, { mounted });
  await act(() => host.handle().startPick("element"));
  await act(async () => {
    await assert.rejects(host.handle().scrollToElement(host.element), {
      code: "invalid-boundary",
    });
  });
  assert.deepEqual(host.picks, ["start"]);
  assert.equal(checks, 1);
  host.emit({ type: "geometry" });
  await act(flush);
  assert.deepEqual(host.picks, ["start", { reason: "evidence" }]);
});

test("an instance request with broken markers ends an element pick and reports one frame error", async (t) => {
  const mounted = elementMount();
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
