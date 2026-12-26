import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, within } from "@testing-library/react";

import { assertSameElement } from "../../../tests/helpers/dom_assertions.js";
import { EntryRightPanel } from "../src/shell/right_panel.js";
import { useShellKeyAction } from "../src/shell/shell_key_bindings.js";
import {
  ShellKeySheet,
  ShellKeysProvider,
  SINGLE_KEYS_STORAGE_KEY,
} from "../src/shell/shell_key_sheet.js";

import { commandView, press } from "./shell_command_fixture.js";

/** A command owner that records each Browse key. */
function BrowseKey({ ran }: { ran: string[] }) {
  useShellKeyAction("browse", () => {
    ran.push("browse");
    return true;
  });
  useShellKeyAction("nextPane", () => {
    ran.push("nextPane");
    return true;
  });
  return null;
}

function keys(embedded: boolean, ran: string[], name = "keys") {
  return (
    <ShellKeysProvider embedded={embedded} key={name}>
      <ShellKeySheet />
      <BrowseKey ran={ran} />
    </ShellKeysProvider>
  );
}

function sheet(): HTMLDialogElement | null {
  return document.querySelector("dialog");
}

/** Close the open sheet as the reader's Escape does: with its cancel event. */
function escapeSheet(): void {
  const dialog = sheet();
  assert.ok(dialog);
  fireEvent(dialog, new Event("cancel"));
}

test("? opens the key sheet, which takes every key until it closes", (t) => {
  const show = commandView(t);
  const ran: string[] = [];
  show(keys(false, ran));
  assertSameElement(sheet(), null);
  assert.equal(press("?", { shiftKey: true, code: "Slash" }), true);
  const dialog = within(document.body).getByRole("dialog", {
    name: "Keyboard shortcuts",
  });
  assert.equal(
    within(document.body)
      .getByRole("region", { name: "General" })
      .textContent?.includes("Appearance"),
    true,
  );
  assert.equal(press("b", { code: "KeyB" }), false);
  assert.equal(press("b", { code: "KeyB" }, dialog), false);
  assert.deepEqual(ran, []);
  // Escape asks the native dialog to close, whose cancel event the shell hears.
  fireEvent(dialog, new Event("cancel"));
  assertSameElement(sheet(), null);
  assert.equal(press("b", { code: "KeyB" }), true);
  assert.deepEqual(ran, ["browse"]);
});

test("the switch turns single-key shortcuts off for the origin, and the keys without a character keep acting", (t) => {
  const show = commandView(t);
  localStorage.removeItem(SINGLE_KEYS_STORAGE_KEY);
  const ran: string[] = [];
  show(keys(false, ran));
  press("?", { shiftKey: true, code: "Slash" });
  fireEvent.click(
    within(document.body).getByRole("switch", { name: "Single-key shortcuts" }),
  );
  assert.equal(localStorage.getItem(SINGLE_KEYS_STORAGE_KEY), "off");
  escapeSheet();
  assert.equal(press("b", { code: "KeyB" }), false);
  assert.equal(press("F6", { code: "F6" }), true);
  assert.deepEqual(ran, ["nextPane"]);
  // A new shell of the origin keeps the choice, and Ctrl+Shift+? still
  // opens the sheet, whose switch shows it.
  show(keys(false, ran, "reloaded"));
  assert.equal(press("b", { code: "KeyB" }), false);
  assert.equal(
    press("?", { code: "Slash", ctrlKey: true, shiftKey: true }),
    true,
  );
  const toggle = within(document.body).getByRole("switch") as HTMLInputElement;
  assert.equal(toggle.checked, false);
  escapeSheet();
  // An embedded viewer keeps its own choice and never reads the storage.
  show(keys(true, ran, "embedded"));
  assert.equal(press("b", { code: "KeyB" }), true);
  assert.deepEqual(ran, ["nextPane", "browse"]);
});

test("the right panel's tabs name their keys", (t) => {
  const show = commandView(t);
  show(
    <ShellKeysProvider embedded={false}>
      <EntryRightPanel browse="Entry" changes="Review" inspect="Layers" />
    </ShellKeysProvider>,
  );
  assert.deepEqual(
    within(document.body)
      .getAllByRole("tab")
      .map((tab) => [tab.textContent, tab.getAttribute("aria-keyshortcuts")]),
    [
      ["Browse", "b"],
      ["Inspect", "i"],
      ["Changes", "c"],
    ],
  );
});
