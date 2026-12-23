import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, within } from "@testing-library/react";

import { SINGLE_KEYS_STORAGE_KEY } from "../src/shell/shell_key_sheet.js";

import { HOME, renderHostedViewer, tab } from "./host_tab_fixture.js";
import { press } from "./shell_command_fixture.js";

const defaultSelection = { screenPath: HOME };

function switchIn(container: HTMLElement) {
  return within(container).getByRole<HTMLInputElement>("switch", {
    name: "Single-key shortcuts",
  });
}

function open(container: HTMLElement) {
  press("?", { ctrlKey: true, shiftKey: true }, tab(container, "Browse"));
  return within(container).getByRole("dialog", { name: "Keyboard shortcuts" });
}

test("the viewer applies the host's switch value, shows changes at once, and takes the next value", async (t) => {
  const ran: string[] = [];
  const hostKeys = [
    {
      id: "letter",
      key: "Shift+a",
      label: "Project action",
      run: () => ran.push("letter"),
    },
    {
      id: "chord",
      key: "Ctrl+a",
      label: "Check project",
      run: () => ran.push("chord"),
    },
  ];
  const onSingleKeyShortcutsChange = t.mock.fn<(on: boolean) => void>();
  const props = {
    defaultSelection,
    hostKeys,
    onSingleKeyShortcutsChange,
    singleKeyShortcuts: false,
  };
  const viewer = await renderHostedViewer(t, props);
  const browse = tab(viewer.container, "Browse");
  const letter = { code: "KeyA", shiftKey: true };
  assert.equal(press("A", letter, browse), false);
  assert.equal(press("a", { code: "KeyA", ctrlKey: true }, browse), true);
  const dialog = open(viewer.container);
  const toggle = switchIn(viewer.container);
  assert.equal(toggle.checked, false);
  fireEvent.click(toggle);
  assert.equal(toggle.checked, true);
  await viewer.rerender({ ...props, theme: "dark" });
  assert.equal(toggle.checked, true);
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  assert.equal(press("A", letter, browse), true);
  assert.deepEqual(ran, ["chord", "letter"]);

  await viewer.rerender({ ...props, singleKeyShortcuts: true });
  await viewer.rerender(props);
  assert.equal(press("A", letter, browse), false);
  open(viewer.container);
  assert.equal(switchIn(viewer.container).checked, false);
  assert.deepEqual(
    onSingleKeyShortcutsChange.mock.calls.map((call) => call.arguments),
    [[true]],
  );
});

test("without a host value, the switch starts on and keeps the reader's choice for the mount", async (t) => {
  const onSingleKeyShortcutsChange = t.mock.fn<(on: boolean) => void>();
  const viewer = await renderHostedViewer(t, {
    defaultSelection,
    onSingleKeyShortcutsChange,
  });
  localStorage.setItem(SINGLE_KEYS_STORAGE_KEY, "off");
  const dialog = open(viewer.container);
  const toggle = switchIn(viewer.container);
  assert.equal(toggle.checked, true);
  localStorage.setItem(SINGLE_KEYS_STORAGE_KEY, "on");
  fireEvent.click(toggle);
  assert.equal(localStorage.getItem(SINGLE_KEYS_STORAGE_KEY), "on");
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  await viewer.rerender({
    defaultSelection,
    onSingleKeyShortcutsChange,
    theme: "light",
  });
  open(viewer.container);
  assert.equal(switchIn(viewer.container).checked, false);
  assert.deepEqual(
    onSingleKeyShortcutsChange.mock.calls.map((call) => call.arguments),
    [[false]],
  );
});
