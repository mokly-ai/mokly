import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, renderHook } from "@testing-library/react";

import { useDrafts } from "../../../viewer/comments/drafts";

test("a write of an earlier screen leaves the drafts of the shown one", () => {
  const { result, rerender } = renderHook(({ scope }) => useDrafts(scope), {
    initialProps: { scope: "home" },
  });
  act(() => result.current.set("new", "On home"));
  const late = result.current;
  rerender({ scope: "settings" });
  assert.equal(result.current.text("new"), "");
  act(() => result.current.set("new", "On settings"));
  act(() => late.set("new", ""));
  assert.equal(result.current.text("new"), "On settings");
  assert.equal(result.current.unsent, true);
});

test("the drafts outlive the viewer, for its own screen alone", () => {
  const first = renderHook(() => useDrafts("maya home"));
  act(() => first.result.current.set("thread", "Half a reply"));
  first.unmount();
  const other = renderHook(() => useDrafts("sam home"));
  assert.equal(other.result.current.text("thread"), "");
  other.unmount();
  const again = renderHook(() => useDrafts("maya home"));
  assert.equal(again.result.current.text("thread"), "Half a reply");
});
