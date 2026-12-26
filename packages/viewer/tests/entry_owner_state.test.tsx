/**
 * The state of one entry under a workspace that stays mounted between two
 * screens: it starts again in the render in which the entry's owner
 * changes, as a remount started it, and it stays through every other
 * render. A setter that the old owner's late work calls changes nothing. Each
 * hook of the workspace and its stage that holds such state resets by its
 * owner.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, cleanup, renderHook } from "@testing-library/react";
import { StrictMode, type ReactNode } from "react";

import { SWIPE_START } from "@mokly/ui/swipe-divider";

import {
  useComparisonSyncs,
  useSwipeSplit,
} from "../src/shell/comparison_canvas_parts.js";
import { useComparedFrameChoice } from "../src/shell/comparison_compared_frame.js";
import {
  useOwnedReducer,
  useOwnedState,
  useOwnerChange,
} from "../src/shell/entry_owner.js";
import { useFocusAfter } from "../src/shell/focus_after.js";
import { useRetryFocus } from "../src/shell/retry_focus.js";
import { useCanvasSelectionState } from "../src/shell/use_canvas_selection.js";

import { unregisterDom } from "./dom_teardown.js";

/** A document for the hooks, and a record of React's console errors. */
function registerDocument(t: TestContext): unknown[][] {
  GlobalRegistrator.register({ url: "https://catalogue.test/" });
  const errors: unknown[][] = [];
  t.mock.method(console, "error", (...args: unknown[]) => errors.push(args));
  t.after(async () => {
    cleanup();
    await unregisterDom();
  });
  return errors;
}

const strict = ({ children }: { children: ReactNode }) => (
  <StrictMode>{children}</StrictMode>
);

test("owned state stays through a render of the same owner and starts again in the render in which the owner changes", (t) => {
  const errors = registerDocument(t);
  const seen: [string, number][] = [];
  let resets = 0;
  const hook = renderHook(
    ({ owner }: { owner: string }) => {
      const [value, setValue] = useOwnedState(owner, 0);
      const [count, dispatch] = useOwnedReducer(
        owner,
        (state: number, step: number) => state + step,
        () => 10,
      );
      useOwnerChange(owner, () => (resets += 1));
      seen.push([owner, value + count]);
      return { dispatch, setValue, value, count };
    },
    { initialProps: { owner: "home" }, wrapper: strict },
  );
  const { dispatch, setValue } = hook.result.current;
  act(() => {
    setValue((value) => value + 1);
    dispatch(5);
  });
  hook.rerender({ owner: "home" });
  assert.deepEqual(
    [hook.result.current.value, hook.result.current.count],
    [1, 15],
  );
  assert.equal(resets, 0);
  // The setters keep their identity while the owner stays.
  assert.equal(hook.result.current.setValue === setValue, true);
  assert.equal(hook.result.current.dispatch === dispatch, true);

  seen.length = 0;
  hook.rerender({ owner: "empty" });
  // No render of the new owner sees the old owner's values.
  assert.deepEqual(new Set(seen.map(([, sum]) => sum)), new Set([10]));
  assert.deepEqual(
    [hook.result.current.value, hook.result.current.count],
    [0, 10],
  );
  assert.equal(resets, 1);
  // The setters of the old owner, which its late work still holds, change
  // nothing. The new owner's setters change its state.
  act(() => {
    setValue(7);
    dispatch(3);
  });
  assert.deepEqual(
    [hook.result.current.value, hook.result.current.count],
    [0, 10],
  );
  act(() => {
    hook.result.current.setValue(4);
    hook.result.current.dispatch(1);
  });
  assert.deepEqual(
    [hook.result.current.value, hook.result.current.count],
    [4, 11],
  );
  assert.deepEqual(errors, []);
});

test("each hook of one entry's state resets when the owner changes and stays for the same owner", (t) => {
  const errors = registerDocument(t);
  const hook = renderHook(
    ({ owner }: { owner: string }) => ({
      choice: useComparedFrameChoice(owner),
      focusAfter: useFocusAfter("heading", owner),
      retry: useRetryFocus(owner),
      selection: useCanvasSelectionState(owner, undefined),
      split: useSwipeSplit("swipe", owner),
      syncs: useComparisonSyncs(true, owner),
    }),
    { initialProps: { owner: "home" }, wrapper: strict },
  );
  const first = hook.result.current;
  const sync = first.syncs("frame");
  act(() => {
    first.choice.setComparedFrame("mobile");
    first.selection[1]({ type: "editing", editing: true });
    first.split[1](0.2);
  });
  const state = () => {
    const now = hook.result.current;
    return {
      chosen: now.choice.chosen,
      editing: now.selection[0].editing,
      focusAfter: now.focusAfter === first.focusAfter,
      retry: now.retry === first.retry,
      split: now.split[0],
      sync: now.syncs("frame") === sync,
    };
  };
  hook.rerender({ owner: "home" });
  assert.deepEqual(state(), {
    chosen: "mobile",
    editing: true,
    focusAfter: true,
    retry: true,
    split: 0.2,
    sync: true,
  });

  hook.rerender({ owner: "product/browse/home/empty" });
  assert.deepEqual(state(), {
    chosen: undefined,
    editing: false,
    focusAfter: false,
    retry: false,
    split: SWIPE_START,
    sync: false,
  });
  assert.deepEqual(errors, []);
});
