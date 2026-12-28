/**
 * A value that the host's `onPickEnd` throws, whichever work of the viewer
 * ends the pick: it reaches the host unchanged, the viewer reports only its
 * own failures, and the work that ended the pick goes on.
 */
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import type { MoklyViewerHandle } from "../src/host/types.js";

import { flush } from "./data_fakes.js";
import {
  elementHost,
  hostMount,
  visibleBox,
} from "./frame_element_host_fixture.js";
import { settle } from "./frame_element_page_fixture.js";
import { instanceKey } from "./frame_inspection_fixture.js";
import { throwAtPickEnd, uncaughtValues } from "./pick_end_throw_fixture.js";

type Host = Awaited<ReturnType<typeof elementHost>>;

/** A viewer with an active pick whose `onPickEnd` throws. */
async function pickingHost(
  t: TestContext,
  target: "element" | "instance" = "instance",
  mounted = listedMount(),
) {
  const host = await elementHost(t, { mounted });
  const uncaught = uncaughtValues(t);
  await act(() => host.handle().startPick(target));
  const value = throwAtPickEnd(host.picks);
  const codes = () => host.errors.map(({ code }) => code);
  return { codes, host, picks: () => [...host.picks], uncaught, value };
}

/** A desktop mount whose instance and element lists answer with a box. */
function listedMount() {
  const mounted = hostMount();
  mounted.listInstanceBoundaries = async () => [
    {
      key: instanceKey("action"),
      ranges: [{ id: "r-0", boxes: [visibleBox] }],
    },
  ];
  mounted.listElementBoundaries = async (elements) =>
    elements.map((element) => ({ element, boxes: [visibleBox] }));
  return mounted;
}

const masks = () => document.querySelectorAll(".mbk-highlight-layer").length;

const HIGHLIGHTS: readonly (readonly [
  string,
  (handle: MoklyViewerHandle, host: Host) => Promise<void>,
  number,
])[] = [
  [
    "highlightInstances",
    (handle, { instance }) => handle.highlightInstances([instance]),
    1,
  ],
  [
    "highlightElements",
    (handle, { element }) => handle.highlightElements([element]),
    1,
  ],
  ["a clear", (handle) => handle.highlightInstances([]), 0],
];

for (const [name, call, drawn] of HIGHLIGHTS)
  test(`${name} succeeds when the end of the pick throws, and the host gets its value`, async (t) => {
    const { codes, host, picks, uncaught, value } = await pickingHost(t);
    let outcome: unknown = "resolved";
    await act(async () => {
      await call(host.handle(), host).catch((error: unknown) => {
        outcome = error;
      });
      await flush();
    });
    assert.deepEqual(
      { codes: codes(), masks: masks(), outcome, picks: picks() },
      {
        codes: [],
        masks: drawn,
        outcome: "resolved",
        picks: ["start", { reason: "cancelled" }],
      },
    );
    assert.deepEqual(uncaught, [value]);
  });

test("Highlight components turns on, and every listener hears its claim, when the end of the pick throws", async (t) => {
  const { codes, host, picks, uncaught, value } = await pickingHost(t);
  fireEvent.click(host.rendered.getByRole("tab", { name: "Browse" }));
  await act(flush);
  const toggle = host.rendered.getByRole("switch", {
    name: "Highlight components",
  });
  assert.ok(toggle instanceof HTMLInputElement);
  await act(async () => {
    fireEvent.click(toggle);
    await flush();
  });
  assert.equal(toggle.checked, true);
  assert.equal(masks(), 1);
  assert.deepEqual(picks(), ["start", { reason: "cancelled" }]);
  assert.deepEqual(codes(), []);
  assert.deepEqual(uncaught, [value]);
});

for (const [name, event] of [
  ["a frame error", { type: "error", code: "timeout" }],
  [
    "a hover on an instance that the usage lacks",
    { type: "hover", key: "f".repeat(64), boxes: [] },
  ],
  [
    "a click on an instance that the usage lacks",
    { type: "click", key: "f".repeat(64), boxes: [] },
  ],
] as const)
  test(`${name} reports one frame error when the end of the pick throws`, async (t) => {
    const { codes, host, picks, uncaught, value } = await pickingHost(t);
    host.emit(event);
    await act(flush);
    assert.deepEqual(codes(), ["frame"]);
    assert.deepEqual(picks(), ["start", { reason: "error" }]);
    assert.deepEqual(uncaught, [value]);
  });

test("a failed element request rejects with its own error and reports one frame error when the end of the pick throws", async (t) => {
  const mounted = hostMount();
  mounted.scrollToElement = async () => {
    throw new FrameError("unavailable");
  };
  const { codes, host, picks, uncaught, value } = await pickingHost(
    t,
    "element",
    mounted,
  );
  await act(async () => {
    await assert.rejects(host.handle().scrollToElement(host.element), {
      code: "unavailable",
    });
  });
  assert.deepEqual(codes(), ["frame"]);
  assert.deepEqual(picks(), ["start", { reason: "error" }]);
  assert.deepEqual(uncaught, [value]);
});

test("a failed marker measurement reports one frame error and no markers error when the end of the pick throws", async (t) => {
  const mounted = listedMount();
  const { codes, host, picks, uncaught, value } = await pickingHost(
    t,
    "element",
    mounted,
  );
  mounted.listElementBoundaries = async () => {
    throw new FrameError("unavailable");
  };
  host.update([{ id: "note", element: host.element, content: "Note" }]);
  await act(() => settle());
  assert.deepEqual(codes(), ["frame"]);
  assert.deepEqual(picks(), ["start", { reason: "error" }]);
  assert.deepEqual(uncaught, [value]);
});

test("a failed list of the layers ends the pick once when its end throws", async (t) => {
  const mounted = hostMount();
  const { codes, host, picks, uncaught, value } = await pickingHost(
    t,
    "element",
    mounted,
  );
  mounted.listElements = async () => {
    throw new FrameError("invalid-message");
  };
  host.emit({ type: "layers" });
  await act(flush);
  assert.deepEqual(codes(), []);
  assert.deepEqual(picks(), ["start", { reason: "evidence" }]);
  assert.deepEqual(uncaught, [value]);
});

test("cancelPick throws the host's value to its caller after the pick ended", async (t) => {
  const { codes, host, picks, uncaught, value } = await pickingHost(t);
  let thrown: unknown;
  act(() => {
    try {
      host.handle().cancelPick();
    } catch (error) {
      thrown = error;
    }
  });
  host.handle().cancelPick();
  await act(flush);
  assert.equal(thrown, value);
  assert.deepEqual(picks(), ["start", { reason: "cancelled" }]);
  assert.deepEqual(codes(), []);
  assert.deepEqual(uncaught, []);
});

test("a pick of the other target starts when the end of the active pick throws", async (t) => {
  const { codes, host, picks, uncaught, value } = await pickingHost(t);
  await act(() => host.handle().startPick("element"));
  assert.deepEqual(picks(), ["start", { reason: "cancelled" }, "start"]);
  assert.deepEqual(codes(), []);
  assert.deepEqual(uncaught, [value]);
});

test("a source change that ends the pick tears the viewer down with the host's value when the end throws", async (t) => {
  const { codes, host, picks, uncaught, value } = await pickingHost(t);
  let thrown: unknown;
  try {
    await act(async () => {
      host.changeSource();
      await flush();
      await flush();
    });
  } catch (error) {
    thrown = error;
  }
  assert.equal(thrown, value);
  assert.equal(document.querySelector("[data-mokly-shell]"), null);
  assert.deepEqual(picks(), ["start", { reason: "source-change" }]);
  assert.deepEqual(codes(), []);
  assert.deepEqual(uncaught, []);
});
