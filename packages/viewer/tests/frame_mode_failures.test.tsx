/**
 * Host calls whose frames refuse a mode or answer late: the call rejects with
 * the frame's code and keeps the highlight that showed, and it waits for no
 * frame that it does not use.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import type { MoklyViewerHandle } from "../src/host/types.js";

import { flush } from "./data_fakes.js";
import { entryInstanceKey } from "./expected_keys.js";
import { elementHost, hostMount } from "./frame_element_host_fixture.js";
import { settle } from "./frame_element_page_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import { readyUpdate, type recordingMount } from "./usage_update_harness.js";
import {
  follow,
  highlightBoth,
  highlightMobile,
  holdMode,
  twoFrames,
  type Host,
} from "./waiting_highlight_fixture.js";

/** The number of frames whose highlight mask shows. */
const masks = () => document.querySelectorAll(".mbk-highlight-layer").length;

type Mode = "highlight" | "off" | "pick";

/** Reject each request of a mount for `mode`, and record every request. */
function refuse(mount: ReturnType<typeof recordingMount>, mode?: Mode) {
  mount.mounted.highlight = async (_keys, asked) => {
    mount.record(asked);
    if (asked === mode) throw new FrameError("limit");
  };
}

const highlightDesktop = (host: Host) =>
  host.handle().highlightElements([host.element]);

/** Only a call for elements gives the host the frame's own code. */
const CALLS: [string, (host: Host) => Promise<void>, code?: "limit"][] = [
  ["highlightElements", highlightDesktop, "limit"],
  [
    "highlightElements with an empty list",
    (host) => host.handle().highlightElements([]),
  ],
  ["an instance pick", (host) => host.handle().startPick()],
  ["an element pick", (host) => host.handle().startPick("element"), "limit"],
];

for (const [name, call, code] of CALLS)
  test(`${name} rejects when the highlighted frame refuses its clear, and the highlight stays with its mode`, async (t) => {
    const { host, mobile } = await twoFrames(t, highlightMobile);
    if (name === "an instance pick") refuse(mobile, "pick");
    else refuse(mobile, "off");
    const outcome = await follow(() => call(host));
    await settle();
    assert.equal(outcome(), code);
    assert.equal(masks(), 1);
    assert.equal(mobile.calls.at(-1), "highlight");
    assert.deepEqual(host.heard, ["frame"]);
    // The highlight that came back still follows new usage.
    refuse(mobile);
    mobile.calls.length = 0;
    host.update(readyUpdate(), "mobile");
    await settle();
    assert.deepEqual(mobile.calls, ["update", "highlight"]);
    assert.equal(masks(), 1);
  });

test("highlightInstances rejects when one of its frames refuses, and the element highlight before it stays", async (t) => {
  const { desktop, host, mobile } = await twoFrames(t, highlightDesktop);
  refuse(mobile, "highlight");
  const outcome = await follow(() => highlightBoth(host));
  await settle();
  assert.equal(outcome(), undefined);
  assert.equal(masks(), 1);
  // No frame of an element highlight keeps a mode.
  assert.equal(desktop.calls.at(-1), "off");
});

test("an element pick leaves out a frame that refuses its clear without an earlier mode, and rejects when no frame is left", async (t) => {
  const { desktop, host, mobile } = await twoFrames(t, async () => {});
  refuse(mobile, "off");
  await act(() => host.handle().startPick("element"));
  assert.deepEqual(host.heard, ["start"]);
  assert.equal(desktop.calls.includes("pick:true"), true);
  assert.equal(mobile.calls.includes("pick:true"), false);
  act(() => host.handle().cancelPick());
  refuse(desktop, "off");
  const outcome = await follow(() => host.handle().startPick("element"));
  await settle();
  assert.equal(outcome(), "limit");
});

/** Hide a frame, as a frame of a view that the canvas does not show. */
function hide(viewport: string) {
  const frame = document.querySelector<HTMLIFrameElement>(
    `iframe[data-workspace-frame="${viewport}"]`,
  );
  assert.ok(frame);
  frame.getClientRects = () => ({ length: 0 }) as unknown as DOMRectList;
}

const DESKTOP_CALLS: [string, (handle: MoklyViewerHandle) => Promise<void>][] =
  [
    ["an element pick", (handle) => handle.startPick("element")],
    ["an instance pick", (handle) => handle.startPick()],
  ];

for (const [name, call] of [
  ["highlightElements", highlightDesktop],
  ...DESKTOP_CALLS.map(
    ([name, start]) => [name, (host: Host) => start(host.handle())] as const,
  ),
] as const)
  test(`${name} waits for no hidden frame that answers its clear or its pick stop late`, async (t) => {
    const { host, mobile } = await twoFrames(t, async () => {});
    const stop = deferred<void>();
    mobile.mounted.pickElements = async (active) => {
      mobile.record(`pick:${active}`);
      if (!active) await stop.promise;
    };
    await act(() => host.handle().startPick("element"));
    act(() => host.handle().cancelPick());
    hide("mobile");
    const off = holdMode(mobile, "off");
    const outcome = await follow(() => call(host));
    await settle();
    const settled = outcome();
    off.resolve();
    stop.resolve();
    await settle();
    assert.equal(settled, "shown");
    // The hidden frame still got its clear.
    assert.equal(mobile.calls.at(-1), "off");
  });

test("new usage of its own frame that ends a waiting instance highlight keeps the highlight of the other frame", async (t) => {
  const { desktop, host, mobile } = await twoFrames(t, highlightMobile);
  const held = holdMode(desktop, "highlight");
  const outcome = await follow(() => highlightBoth(host));
  await settle();
  assert.equal(outcome(), "pending");
  host.update(readyUpdate());
  await settle();
  assert.equal(outcome(), "disposed");
  held.resolve();
  await settle();
  assert.equal(masks(), 1);
  assert.equal(mobile.calls.at(-1), "highlight");
  assert.equal(desktop.calls.at(-1), "off");
});

test("new usage of the highlighted frame while a newer highlight fails comes back with the highlight", async (t) => {
  const { desktop, host, mobile } = await twoFrames(t, highlightMobile);
  const held = holdMode(desktop, "highlight");
  const outcome = await follow(() =>
    host.handle().highlightInstance({
      screenPath: host.element.screenPath,
      viewport: "desktop",
      colorScheme: "light",
      key: entryInstanceKey("action"),
    }),
  );
  await settle();
  host.update(readyUpdate(), "mobile");
  await settle();
  held.reject(new FrameError("limit"));
  await settle();
  assert.equal(outcome(), undefined);
  assert.equal(masks(), 1);
  assert.deepEqual(mobile.calls, ["off", "update", "highlight"]);
});

test("a highlighted frame that leaves while a newer highlight fails takes its highlight with it", async (t) => {
  const { desktop, host } = await twoFrames(t, highlightMobile);
  const held = holdMode(desktop, "highlight");
  const outcome = await follow(() => highlightBoth(host));
  await settle();
  host.mountMobile(0);
  await settle();
  held.reject(new FrameError("limit"));
  await settle();
  assert.notEqual(outcome(), "pending");
  assert.equal(masks(), 0);
  assert.equal(host.registry().inspection.getSnapshot().active, undefined);
  assert.equal(desktop.calls.at(-1), "off");
});

test("Highlight components stays on, with its mode, when a host call that took over fails", async (t) => {
  const mounted = hostMount();
  const modes: string[] = [];
  mounted.highlight = async (_keys, mode) => {
    modes.push(mode);
    if (mode === "highlight") throw new FrameError("limit");
  };
  const host = await elementHost(t, { mounted });
  const toggle = host.rendered.getByRole("switch", {
    name: "Highlight components",
  });
  assert.ok(toggle instanceof HTMLInputElement);
  fireEvent.click(toggle);
  await act(flush);
  fireEvent.click(host.rendered.getByRole("tab", { name: "Inspect" }));
  await act(flush);
  assert.equal(modes.at(-1), "pick");
  await act(async () => {
    await assert.rejects(host.handle().highlightInstances([host.instance]));
  });
  await act(flush);
  assert.equal(modes.includes("highlight"), true);
  assert.equal(modes.at(-1), "pick");
  fireEvent.click(host.rendered.getByRole("tab", { name: "Browse" }));
  await act(flush);
  const shown = host.rendered.getByRole("switch", {
    name: "Highlight components",
  });
  assert.ok(shown instanceof HTMLInputElement);
  assert.equal(shown.checked, true);
});
