import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen, within } from "@testing-library/react";

import {
  CompareModes,
  type CompareMode,
} from "../src/compare-modes/compare-modes.js";

import { assertSameList } from "./dom-assertions.js";

/** The props of a modes panel; every callback records into `calls`. */
function props(mode: CompareMode, calls: unknown[][] = []) {
  return {
    loaded: true,
    mode,
    onMode: (value: CompareMode) => calls.push(["mode", value]),
    onRefresh: () => calls.push(["refresh"]),
    onTogether: (on: boolean) => calls.push(["together", on]),
    together: true,
  };
}

test("a mode with an address is a link, and the shown mode's link is the current page", () => {
  render(
    <CompareModes {...props("difference")} modeHref={(mode) => `#${mode}`} />,
  );
  const group = screen.getByRole("group", { name: "Comparison mode" });
  assert.deepEqual(
    within(group)
      .getAllByRole("link")
      .map((link) => [
        link.getAttribute("data-diff-mode"),
        link.getAttribute("href"),
        link.getAttribute("aria-current"),
      ]),
    [
      ["current", "#current", null],
      ["side", "#side", null],
      ["overlay", "#overlay", null],
      ["difference", "#difference", "page"],
      ["swipe", "#swipe", null],
    ],
  );
  assertSameList(within(group).queryAllByRole("button"), []);
});

test("a panel that is not interactive draws a mode without an address and Refresh as pictures, and keeps the switch native", () => {
  const calls: unknown[][] = [];
  render(
    <CompareModes
      {...props("swipe", calls)}
      interactive={false}
      modeHref={(mode) => (mode === "swipe" ? undefined : `#${mode}`)}
    />,
  );
  assertSameList(screen.queryAllByRole("button"), []);
  const group = screen.getByRole("group", { name: "Comparison mode" });
  assert.deepEqual(
    [...group.children].map((item) => [
      item.tagName,
      item.getAttribute("aria-label"),
      item.getAttribute("href"),
      item.getAttribute("aria-current"),
    ]),
    [
      ["A", "Current", "#current", null],
      ["A", "Side by side", "#side", null],
      ["A", "Overlay", "#overlay", null],
      ["A", "Difference", "#difference", null],
      ["SPAN", "Swipe", null, "page"],
    ],
  );
  const refresh = screen.getByRole("img", { name: "Refresh comparison" });
  assert.equal(refresh.tagName, "SPAN");
  assert.equal(refresh.getAttribute("data-diff-refresh"), "");
  fireEvent.click(refresh);
  fireEvent.click(screen.getByRole("img", { name: "Swipe" }));
  assert.deepEqual(calls, []);
  fireEvent.click(screen.getByRole("switch", { name: "Scroll together" }));
  assert.deepEqual(calls, [["together", false]]);
});
