import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { StrictMode } from "react";

import { CanvasDock } from "../src/canvas-dock/canvas-dock.js";
import { KeySheet, type KeySheetGroup } from "../src/key-sheet/key-sheet.js";
import { KeysButton } from "../src/keys-button/keys-button.js";

import { assertSameElement } from "./dom-assertions.js";

const GROUPS: readonly KeySheetGroup[] = [
  {
    id: "general",
    title: "General",
    rows: [
      { id: "search", label: "Search", keys: ["Mod+k", "/"] },
      { id: "next-pane", label: "Next pane", keys: ["F6"] },
    ],
  },
  {
    id: "canvas",
    title: "Canvas",
    rows: [{ id: "zoom-in", label: "Zoom in", keys: ["+"] }],
  },
  {
    id: "panel",
    title: "Panel",
    rows: [{ id: "browse", label: "Browse", keys: ["b"] }],
  },
];

const PROJECT: KeySheetGroup = {
  id: "project",
  title: "Project",
  rows: [{ id: "agent", label: "Agent", keys: ["a"] }],
};

/** The headings of each column, in order. */
function columns(dialog: HTMLElement): string[][] {
  return [...dialog.querySelectorAll(".mbk-keys-column")].map((column) =>
    [...column.querySelectorAll("h3")].map((heading) => heading.textContent),
  );
}

test("the sheet lists each group's rows with their keys in two columns, extra groups last", () => {
  render(
    <KeySheet
      extraGroups={[PROJECT]}
      groups={GROUPS}
      onClose={() => {}}
      platform="other"
      singleKeys
    />,
  );
  const dialog = screen.getByRole("dialog", { name: "Keyboard shortcuts" });
  assert.deepEqual(columns(dialog), [
    ["General"],
    ["Canvas", "Panel", "Project"],
  ]);
  const general = within(dialog).getByRole("region", { name: "General" });
  const search = within(general).getByText("Search").parentElement;
  assert.equal(search?.querySelector("dd")?.textContent, "CtrlKor/");
  // A row whose keys are all single-character keys dims as a whole.
  assert.deepEqual(
    [...dialog.querySelectorAll(".mbk-keys-row")].map((row) => [
      row.querySelector("dt")?.textContent,
      row.hasAttribute("data-key-single"),
    ]),
    [
      ["Search", false],
      ["Next pane", false],
      ["Zoom in", true],
      ["Browse", true],
      ["Agent", true],
    ],
  );
});

test("the switch reports each change, and Close and the dialog's cancel reach onClose", () => {
  const changes: boolean[] = [];
  let closed = 0;
  render(
    <KeySheet
      groups={GROUPS}
      onClose={() => (closed += 1)}
      onSingleKeysChange={(on) => changes.push(on)}
      platform="apple"
      singleKeys
    />,
  );
  const toggle = screen.getByRole("switch", { name: "Single-key shortcuts" });
  assert.equal((toggle as HTMLInputElement).checked, true);
  fireEvent.click(toggle);
  assert.deepEqual(changes, [false]);
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  assert.equal(closed, 1);
  // Escape asks the native dialog to close, whose cancel event reaches onClose.
  const dialog = screen.getByRole("dialog");
  fireEvent(dialog, new Event("cancel"));
  assert.equal(closed, 2);
});

test("under StrictMode the sheet stays open, and only the reader's close reaches onClose", () => {
  let closed = 0;
  render(
    <StrictMode>
      <KeySheet
        groups={GROUPS}
        onClose={() => (closed += 1)}
        platform="apple"
        singleKeys
      />
    </StrictMode>,
  );
  // StrictMode runs the effect's cleanup, whose close() fires `close`.
  const dialog = screen.getByRole("dialog") as HTMLDialogElement;
  assert.equal(dialog.open, true);
  assert.equal(closed, 0);
  fireEvent(dialog, new Event("cancel"));
  assert.equal(closed, 1);
});

test("the open sheet is modal, keeps its keys from the page, and returns focus when it closes", () => {
  const opener = document.createElement("button");
  document.body.append(opener);
  opener.focus();
  const heard: string[] = [];
  const listener = (event: KeyboardEvent) => heard.push(event.key);
  document.addEventListener("keydown", listener);
  try {
    const { unmount } = render(
      <KeySheet
        groups={GROUPS}
        onClose={() => {}}
        platform="apple"
        singleKeys
      />,
    );
    const dialog = screen.getByRole("dialog") as HTMLDialogElement;
    assert.equal(dialog.open, true);
    fireEvent.keyDown(dialog, { key: "b" });
    assert.deepEqual(heard, []);
    act(() => screen.getByRole("button", { name: "Close" }).focus());
    unmount();
    assertSameElement(document.activeElement, opener);
  } finally {
    document.removeEventListener("keydown", listener);
    opener.remove();
  }
});

test("a static sheet links Close and keeps its switch native, so the keys dim in place", () => {
  render(
    <KeySheet
      closeHref="/overview"
      groups={GROUPS}
      platform="apple"
      singleKeys={false}
    />,
  );
  const dialog = screen.getByRole("dialog", { name: "Keyboard shortcuts" });
  assert.equal(dialog.localName, "section");
  assert.equal(
    screen.getByRole("link", { name: "Close" }).getAttribute("href"),
    "/overview",
  );
  const toggle = screen.getByRole("switch") as HTMLInputElement;
  assert.equal(toggle.checked, false);
  fireEvent.click(toggle);
  assert.equal(toggle.checked, true);
});

test("the Keyboard shortcuts button opens the sheet and names its key", () => {
  let pressed = 0;
  render(
    <KeysButton
      keyHints={{ keys: { keys: ["?"] }, platform: "apple", singleKeys: true }}
      onPress={() => (pressed += 1)}
      presentation="pill"
    />,
  );
  const button = screen.getByRole("button", { name: "Keyboard shortcuts" });
  assert.equal(button.getAttribute("aria-keyshortcuts"), "?");
  fireEvent.click(button);
  assert.equal(pressed, 1);
});

test("the dock ends with the Keyboard shortcuts button only when the host opens the sheet", () => {
  let pressed = 0;
  const { rerender } = render(<CanvasDock onCatalogue={() => {}} />);
  const dock = screen.getByRole("group", { name: "Canvas controls" });
  assertSameElement(
    within(dock).queryByRole("button", { name: "Keyboard shortcuts" }),
    null,
  );
  rerender(
    <CanvasDock
      onCatalogue={() => {}}
      onFit={() => {}}
      onKeys={() => (pressed += 1)}
    />,
  );
  const buttons = within(dock).getAllByRole("button");
  const last = buttons.at(-1);
  assert.ok(last);
  assert.equal(last.getAttribute("aria-label"), "Keyboard shortcuts");
  assert.equal(last.getAttribute("data-keys-button"), "dock");
  fireEvent.click(last);
  assert.equal(pressed, 1);
});
