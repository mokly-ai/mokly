/**
 * The host keys from inside a canvas frame. A script in a page can report a
 * key that the reader did not press, so a host marks the keys that a frame
 * may run, every key needs focus in its frame, and a host key also needs a
 * recent reader action.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { act, within } from "@testing-library/react";

import type { FrameEvent } from "@mokly/frame";

import { assertSameElement } from "../../../tests/helpers/dom_assertions.js";

import { agentTab, HOME, renderHostedViewer, tab } from "./host_tab_fixture.js";
import { press } from "./shell_command_fixture.js";

const defaultSelection = { screenPath: HOME };

/** Set whether the reader acted on the page within the activation window. */
function readerActive(isActive: boolean | undefined): void {
  Object.defineProperty(navigator, "userActivation", {
    configurable: true,
    value:
      isActive === undefined ? undefined : { hasBeenActive: true, isActive },
  });
}

const report = (key: string): FrameEvent => ({
  type: "canvas-key",
  key,
  code: `Key${key.toUpperCase()}`,
  shift: false,
  mod: null,
  repeat: false,
});

async function framedViewer(
  t: Parameters<typeof renderHostedViewer>[0],
  { active }: { active: boolean | undefined } = { active: true },
) {
  const ran: string[] = [];
  const run = (id: string) => () => ran.push(id);
  const viewer = await renderHostedViewer(
    t,
    {
      defaultSelection,
      hostKeys: [
        { id: "marked", key: "a", label: "A", frames: true, run: run("a") },
        { id: "unmarked", key: "w", label: "W", run: run("w") },
        { id: "refused", key: "e", label: "E", frames: false, run: run("e") },
      ],
      slots: { hostTabs: [agentTab] },
    },
    "full",
    () => readerActive(active),
  );
  const mount = viewer.mounts[0];
  assert.ok(mount);
  const { frame, view } = mount;
  const send = (key: string) => act(() => view.onEvent!(report(key)));
  return {
    browse: tab(viewer.container, "Browse"),
    frame,
    ran,
    send,
    view,
    viewer,
  };
}

test("a frame receives only the host keys that the host marks, and runs only those", async (t) => {
  const { frame, ran, send, view } = await framedViewer(t);
  assert.deepEqual(
    ["a", "w", "e", "b"].map((key) => view.canvasKeys?.includes(key)),
    [true, false, false, true],
  );
  frame.focus();
  for (const key of ["a", "w", "e"]) send(key);
  assert.deepEqual(ran, ["a"]);
});

test("a frame keeps a marked host key whose tab the viewer does not offer", async (t) => {
  const key = { frames: true, run: () => {} };
  const { mounts } = await renderHostedViewer(
    t,
    {
      defaultSelection,
      hostKeys: [
        { ...key, id: "agent", key: "a", label: "Agent", tab: "agent" },
        { ...key, id: "notes", key: "Ctrl+f", label: "Notes", tab: "notes" },
      ],
      slots: { hostTabs: [agentTab] },
    },
    "full",
    () => readerActive(true),
  );
  assert.deepEqual(
    ["a", "Ctrl+f"].map((name) => mounts[0]?.view.canvasKeys?.includes(name)),
    [true, false],
  );
});

test("a key of an absent tab leaves its keydown to a later host key in the shell and in a frame", async (t) => {
  const ran: string[] = [];
  const key = (id: string, name: string, tab: string) => ({
    id,
    key: name,
    label: id,
    tab,
    frames: true,
    run: () => ran.push(id),
  });
  const { container, mounts } = await renderHostedViewer(
    t,
    {
      defaultSelection,
      hostKeys: [
        key("notes", "Ctrl+Shift+7", "notes"),
        key("agent", "Ctrl+/", "agent"),
      ],
      slots: { hostTabs: [agentTab] },
    },
    "full",
    () => readerActive(true),
  );
  // A German layout types / with Shift+7.
  const stroke = { code: "Digit7", ctrlKey: true, shiftKey: true };
  assert.equal(press("/", stroke, tab(container, "Browse")), true);
  assert.deepEqual(ran, ["agent"]);
  mounts[0]!.frame.focus();
  act(() =>
    mounts[0]!.view.onEvent!({
      type: "canvas-key",
      key: "/",
      code: "Digit7",
      shift: true,
      mod: "ctrl",
      repeat: false,
    }),
  );
  assert.deepEqual(ran, ["agent", "agent"]);
});

test("a marked key from a frame needs a recent reader action, and a key of the shell does not", async (t) => {
  const { browse, frame, ran, send, viewer } = await framedViewer(t);
  frame.focus();
  for (const active of [false, undefined]) {
    readerActive(active);
    send("a");
  }
  assert.deepEqual(ran, []);
  send("i");
  assert.equal(
    tab(viewer.container, "Inspect").getAttribute("aria-selected"),
    "true",
  );
  assert.equal(browse.getAttribute("aria-selected"), "false");
  readerActive(true);
  frame.focus();
  send("a");
  assert.deepEqual(ran, ["a"]);
});

test("no key acts from a frame that does not have focus", async (t) => {
  const { browse, frame, ran, send, viewer } = await framedViewer(t);
  browse.focus();
  send("a");
  send("i");
  act(() =>
    viewer.mounts[0]!.view.onEvent!({
      ...report("/"),
      code: "Slash",
    } as FrameEvent),
  );
  assert.deepEqual(ran, []);
  assert.equal(browse.getAttribute("aria-selected"), "true");
  assert.equal(document.activeElement === browse, true);
  assertSameElement(
    within(viewer.container).queryByRole("dialog", {
      name: "Keyboard shortcuts",
    }),
    null,
  );
  frame.focus();
  send("a");
  assert.deepEqual(ran, ["a"]);
});

test("no key acts while another window has keyboard focus", async (t) => {
  const { browse, frame, ran, send } = await framedViewer(t);
  frame.focus();
  const focus = t.mock.method(document, "hasFocus", () => false);
  send("a");
  send("i");
  assert.deepEqual(ran, []);
  assert.equal(browse.getAttribute("aria-selected"), "true");
  assert.equal(document.activeElement === frame, true);
  focus.mock.restore();
  send("a");
  assert.deepEqual(ran, ["a"]);
});

test("a frame keeps each host key in a browser without the activation API", async (t) => {
  const { view } = await framedViewer(t, { active: undefined });
  assert.deepEqual(
    ["a", "w", "e", "b"].map((key) => view.canvasKeys?.includes(key)),
    [false, false, false, true],
  );
});
