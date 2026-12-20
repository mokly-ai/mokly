import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render } from "@testing-library/react";

import {
  ariaKeyShortcuts,
  isSingleCharacterKey,
  KeyCap,
} from "../src/key-cap/key-cap.js";

/** Each cap of a key name: its text, or the name of its drawn glyph. */
function caps(name: string, platform: "apple" | "other"): string[] {
  const { container } = render(<KeyCap name={name} platform={platform} />);
  return [...container.querySelectorAll(".mbk-key")].map(
    (cap) =>
      cap.querySelector("svg")?.getAttribute("aria-label") ??
      cap.textContent ??
      "",
  );
}

test("a cap draws the Apple modifiers as glyphs and the other platforms' as words", () => {
  const cases: [string, string[], string[]][] = [
    ["Mod+k", ["Command", "K"], ["Ctrl", "K"]],
    ["Shift+n", ["Shift", "N"], ["Shift", "N"]],
    ["Ctrl+Shift+?", ["Control", "Shift", "?"], ["Ctrl", "Shift", "?"]],
    ["Shift+0", ["Shift", "0"], ["Shift", "0"]],
    ["Escape", ["Esc"], ["Esc"]],
    ["-", ["−"], ["−"]],
    ["+", ["+"], ["+"]],
    ["Space", ["Space"], ["Space"]],
  ];
  for (const [name, apple, other] of cases) {
    assert.deepEqual(caps(name, "apple"), apple, `${name} on Apple`);
    assert.deepEqual(caps(name, "other"), other, `${name} elsewhere`);
  }
});

test("only a key that types a character without Ctrl or Command is a single-character key", () => {
  for (const name of ["n", "Shift+n", "/", "?", "+", "=", "-", "1", "Shift+0"])
    assert.equal(isSingleCharacterKey(name), true, name);
  for (const name of [
    "Mod+k",
    "Ctrl+Shift+?",
    "Escape",
    "Enter",
    "Space",
    "F6",
    "Shift+F6",
  ])
    assert.equal(isSingleCharacterKey(name), false, name);
  const { container } = render(
    <>
      <KeyCap name="Shift+n" platform="apple" />
      <KeyCap name="F6" platform="apple" />
    </>,
  );
  assert.deepEqual(
    [...container.querySelectorAll(".mbk-keycap")].map((cap) =>
      cap.hasAttribute("data-key-single"),
    ),
    [true, false],
  );
});

test("aria-keyshortcuts names each key in that attribute's form", () => {
  assert.equal(ariaKeyShortcuts(["b"], "apple"), "b");
  assert.equal(ariaKeyShortcuts(["Shift+n"], "other"), "Shift+N");
  assert.equal(ariaKeyShortcuts(["Mod+k", "/"], "apple"), "Meta+K /");
  assert.equal(ariaKeyShortcuts(["Mod+k", "/"], "other"), "Control+K /");
  assert.equal(
    ariaKeyShortcuts(["?", "Ctrl+Shift+?"], "apple"),
    "? Control+Shift+?",
  );
  // `+` joins the attribute's keys, so Zoom in names its `=`.
  assert.equal(ariaKeyShortcuts(["+", "="], "apple"), "=");
  assert.equal(ariaKeyShortcuts(["+"], "apple"), undefined);
});
