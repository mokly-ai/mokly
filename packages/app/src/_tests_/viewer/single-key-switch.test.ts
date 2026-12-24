import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, renderHook } from "@testing-library/react";

import {
  singleKeySwitchKey,
  useSingleKeySwitch,
} from "../../viewer/single-key-switch";
import type { TestPage } from "../page-window";
import { memoryStorage, withWindow } from "../page-window";

/*
 * The embedded viewer uses no storage, so the app keeps its Single-key
 * shortcuts switch on this device: the stored value when the viewer mounts,
 * and each change that the reader makes in the key sheet.
 */

/** The switch's value at mount, under a page with the given storage. */
function mounted(on: TestPage | undefined): boolean {
  let value: boolean | undefined;
  withWindow(on, () => {
    const view = renderHook(() => useSingleKeySwitch());
    value = view.result.current.singleKeyShortcuts;
    view.unmount();
  });
  assert.notEqual(value, undefined);
  return value === true;
}

test("the switch is on until the reader turns it off", () => {
  const localStorage = memoryStorage();
  assert.equal(mounted({ localStorage }), true);
  assert.equal(localStorage.length, 0);
});

test("a change applies at once and the next mount on the device keeps it", () => {
  const localStorage = memoryStorage();
  withWindow({ localStorage }, () => {
    const view = renderHook(() => useSingleKeySwitch());
    act(() => view.result.current.onSingleKeyShortcutsChange(false));
    assert.equal(view.result.current.singleKeyShortcuts, false);
    assert.equal(localStorage.getItem(singleKeySwitchKey), "off");
    view.unmount();
  });
  assert.equal(mounted({ localStorage }), false);
  withWindow({ localStorage }, () => {
    const view = renderHook(() => useSingleKeySwitch());
    act(() => view.result.current.onSingleKeyShortcutsChange(true));
    assert.equal(view.result.current.singleKeyShortcuts, true);
    view.unmount();
  });
  assert.equal(localStorage.getItem(singleKeySwitchKey), "on");
  assert.equal(mounted({ localStorage }), true);
});

test("a stored value that names neither state leaves the switch on", () => {
  for (const value of ["", "false", "0", "Off"]) {
    const localStorage = memoryStorage();
    localStorage.setItem(singleKeySwitchKey, value);
    assert.equal(mounted({ localStorage }), true, JSON.stringify(value));
  }
});

test("storage that refuses the read or the write leaves the switch on and still applies a change", () => {
  withWindow({ localStorage: memoryStorage(true) }, () => {
    const view = renderHook(() => useSingleKeySwitch());
    assert.equal(view.result.current.singleKeyShortcuts, true);
    act(() => view.result.current.onSingleKeyShortcutsChange(false));
    assert.equal(view.result.current.singleKeyShortcuts, false);
    view.unmount();
  });
  // A browser that blocks storage throws from `window.localStorage` itself.
  const blocked = {
    get localStorage(): Storage {
      throw new Error("storage blocked");
    },
  };
  assert.equal(mounted(blocked), true);
});
