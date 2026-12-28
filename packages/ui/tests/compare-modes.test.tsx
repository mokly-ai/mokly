import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen, within } from "@testing-library/react";

import {
  CompareModes,
  type CompareMode,
} from "../src/compare-modes/compare-modes.js";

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

function modeGroup() {
  return screen.getByRole("group", { name: "Comparison mode" });
}

/** The keys of the row and of the sync controls, as the shell binds them. */
const KEYS = {
  current: ["1"],
  side: ["2"],
  overlay: ["3"],
  difference: ["4"],
  swipe: ["5"],
  refresh: ["r"],
  scrollTogether: ["s"],
};

/** Each mode of the row: its name, its pressed state, and its shortcut. */
function modes() {
  return within(modeGroup())
    .getAllByRole("button")
    .map((button) => [
      button.getAttribute("data-diff-mode"),
      button.getAttribute("aria-label"),
      button.getAttribute("aria-pressed"),
      button.getAttribute("aria-keyshortcuts"),
    ]);
}

test("the row offers every mode in key order, each named by its mode with its key, and presses the shown mode", () => {
  render(
    <CompareModes
      {...props("overlay")}
      keyHints={{ keys: KEYS, platform: "apple", singleKeys: true }}
    />,
  );
  assert.deepEqual(modes(), [
    ["current", "Current", "false", "1"],
    ["side", "Side by side", "false", "2"],
    ["overlay", "Overlay", "true", "3"],
    ["difference", "Difference", "false", "4"],
    ["swipe", "Swipe", "false", "5"],
  ]);
});

test("a hovered mode shows its name and its key", () => {
  render(
    <CompareModes
      {...props("current")}
      keyHints={{ keys: KEYS, platform: "apple", singleKeys: true }}
    />,
  );
  fireEvent.pointerEnter(screen.getByRole("button", { name: "Side by side" }), {
    pointerType: "mouse",
  });
  assert.deepEqual(
    [...(document.querySelector(".mbk-key-tip")?.childNodes ?? [])].map(
      (node) => node.textContent,
    ),
    ["Side by side", "2"],
  );
});

test("a press on a mode reports its mode", () => {
  const calls: unknown[][] = [];
  render(<CompareModes {...props("side", calls)} />);
  for (const name of ["Swipe", "Difference", "Current"])
    fireEvent.click(within(modeGroup()).getByRole("button", { name }));
  assert.deepEqual(calls, [
    ["mode", "swipe"],
    ["mode", "difference"],
    ["mode", "current"],
  ]);
});

test("a comparison mode adds Scroll together and, once loaded, Refresh; Current adds neither", () => {
  const cases = [
    { mode: "current", loaded: true, shown: [false, false] },
    { mode: "swipe", loaded: false, shown: [true, false] },
    { mode: "difference", loaded: true, shown: [true, true] },
  ] as const;
  for (const { mode, loaded, shown } of cases) {
    const { unmount } = render(
      <CompareModes {...props(mode)} loaded={loaded} />,
    );
    assert.deepEqual(
      [
        screen.queryByRole("switch", { name: "Scroll together" }) !== null,
        screen.queryByRole("button", { name: "Refresh comparison" }) !== null,
      ],
      shown,
      `${mode}, loaded: ${loaded}`,
    );
    unmount();
  }
});

test("Scroll together and Refresh report through their callbacks and keep the comparison band's hooks", () => {
  const calls: unknown[][] = [];
  render(<CompareModes {...props("overlay", calls)} />);
  const toggle = screen.getByRole("switch", { name: "Scroll together" });
  assert.ok(toggle instanceof HTMLInputElement);
  assert.equal(toggle.checked, true);
  assert.equal(toggle.getAttribute("data-diff-scroll-together"), "");
  fireEvent.click(toggle);
  const refresh = screen.getByRole("button", { name: "Refresh comparison" });
  assert.equal(refresh.getAttribute("data-diff-refresh"), "");
  fireEvent.click(refresh);
  assert.deepEqual(calls, [["together", false], ["refresh"]]);
});

test("while single-key shortcuts are off, no mode, Scroll together or Refresh names a key", () => {
  render(
    <CompareModes
      {...props("overlay")}
      keyHints={{ keys: KEYS, platform: "apple", singleKeys: false }}
    />,
  );
  assert.deepEqual(
    modes().map((mode) => mode.at(-1)),
    [null, null, null, null, null],
  );
  assert.equal(
    screen
      .getByRole("switch", { name: "Scroll together" })
      .getAttribute("aria-keyshortcuts"),
    null,
  );
  assert.equal(
    screen
      .getByRole("button", { name: "Refresh comparison" })
      .getAttribute("aria-keyshortcuts"),
    null,
  );
});
