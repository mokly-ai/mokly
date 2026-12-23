import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";

import { inTextField, matchesShellKey } from "@mokly/frame/internal";
import type { CanvasCommand } from "@mokly/ui/canvas-stage";

import {
  routeShellKeyDown,
  type ShellKeyDown,
} from "../src/shell/shell_keys.js";

import { unregisterDom } from "./dom_teardown.js";
import { keyEvent as key, keyTarget as field } from "./shell_key_fixture.js";

before(() => GlobalRegistrator.register());
after(unregisterDom);

function canvasKeyCommand(event: ShellKeyDown): CanvasCommand | undefined {
  let zoom: CanvasCommand | undefined;
  routeShellKeyDown(event, {
    zoom: (command) => {
      zoom = command;
      return true;
    },
  });
  return zoom;
}

test("+ and = zoom in, - zooms out, Shift+0 shows 100% and Shift+1 fits", () => {
  const cases: readonly [Partial<ShellKeyDown>, string | undefined][] = [
    [{ key: "+", code: "Equal", shiftKey: true }, "zoom-in"],
    [{ key: "=", code: "Equal" }, "zoom-in"],
    [{ key: "+", code: "NumpadAdd" }, "zoom-in"],
    [{ key: "-", code: "Minus" }, "zoom-out"],
    [{ key: ")", code: "Digit0", shiftKey: true }, "actual-size"],
    [{ key: "!", code: "Digit1", shiftKey: true }, "fit"],
    // A layout whose Shift+0 types "=" still shows 100%.
    [{ key: "=", code: "Digit0", shiftKey: true }, "actual-size"],
    [{ key: "0", code: "Digit0" }, undefined],
    [{ key: "1", code: "Digit1" }, undefined],
    [{ key: "_", code: "Minus", shiftKey: true }, undefined],
    [{ key: "f", code: "KeyF" }, undefined],
  ];
  for (const [fields, command] of cases)
    assert.equal(
      canvasKeyCommand(key(fields)),
      command,
      JSON.stringify(fields),
    );
});

test("zoom does nothing with ⌘, Ctrl or Alt, during composition, or once handled", () => {
  for (const modifier of ["metaKey", "ctrlKey", "altKey"] as const) {
    assert.equal(
      canvasKeyCommand(key({ key: "=", code: "Equal", [modifier]: true })),
      undefined,
      modifier,
    );
    assert.equal(
      canvasKeyCommand(
        key({ key: "!", code: "Digit1", shiftKey: true, [modifier]: true }),
      ),
      undefined,
      modifier,
    );
  }
  assert.equal(
    canvasKeyCommand(key({ key: "-", code: "Minus", defaultPrevented: true })),
    undefined,
  );
  assert.equal(
    canvasKeyCommand(key({ key: "-", isComposing: true })),
    undefined,
  );
});

test("the keys stay a text field's own, and act from a button or a switch", () => {
  for (const markup of [
    "<input>",
    '<input type="search">',
    '<input type="number">',
    "<textarea></textarea>",
    "<select><option>One</option></select>",
    '<div contenteditable="true"></div>',
  ])
    assert.equal(
      canvasKeyCommand(key({ key: "-", code: "Minus", target: field(markup) })),
      undefined,
      markup,
    );
  for (const markup of [
    "<button>Fit</button>",
    '<input type="checkbox">',
    '<input type="radio">',
  ])
    assert.equal(
      canvasKeyCommand(key({ key: "-", code: "Minus", target: field(markup) })),
      "zoom-out",
      markup,
    );
});

test("typing in a shadow input keeps the key when the event targets its host", () => {
  const host = field("<div></div>");
  const shadow = host.attachShadow({ mode: "open" });
  const input = document.createElement("input");
  shadow.append(input);
  const ran: string[] = [];
  const event = Object.assign(key({ key: "n", code: "KeyN", target: host }), {
    // happy-dom does not retarget key events that leave a shadow root.
    composedPath: () => [input, shadow, host, document.body],
    preventDefault: () => ran.push("prevented"),
  });
  routeShellKeyDown(event, {
    nextEntry: () => {
      ran.push("next entry");
      return true;
    },
  });
  assert.deepEqual(ran, []);
});

test("a button in the composed path keeps Enter and Space across shadow roots", () => {
  const host = field("<div></div>");
  const outer = host.attachShadow({ mode: "open" });
  const button = document.createElement("button");
  const wrapper = document.createElement("span");
  outer.append(button);
  button.append(wrapper);
  const inner = wrapper.attachShadow({ mode: "open" });
  const target = document.createElement("span");
  target.tabIndex = 0;
  inner.append(target);
  const ran: string[] = [];
  const record = () => {
    ran.push("acted");
    return true;
  };
  for (const value of ["Enter", " "]) {
    const event = Object.assign(key({ key: value, target: host }), {
      composedPath: () => [target, inner, wrapper, button, outer, host],
      preventDefault: () => ran.push("prevented"),
    });
    routeShellKeyDown(event, { firstChild: record, holdHand: record });
    assert.deepEqual(ran, [], JSON.stringify(value));
  }
});

test("text entry includes select and editable content and excludes controls that type nothing", () => {
  for (const markup of [
    "<input>",
    '<input type="email">',
    '<input type="number">',
    '<input type="date">',
    "<textarea></textarea>",
    "<select></select>",
    '<div contenteditable="true"></div>',
  ])
    assert.equal(inTextField(key({ target: field(markup) })), true, markup);
  for (const type of [
    "button",
    "checkbox",
    "color",
    "file",
    "hidden",
    "image",
    "radio",
    "range",
    "reset",
    "submit",
  ])
    assert.equal(
      inTextField(key({ target: field(`<input type="${type}">`) })),
      false,
      type,
    );
  assert.equal(
    inTextField(key({ target: field('<div contenteditable="false"></div>') })),
    false,
  );
  for (const target of [document, null])
    assert.equal(inTextField(key({ target })), false);
});

test("the matcher distinguishes named modifiers and uses the typed letter before its physical key", () => {
  const cases: readonly [string, Partial<ShellKeyDown>, boolean][] = [
    ["Shift+n", { key: "N", code: "KeyB", shiftKey: true }, true],
    ["n", { key: "N", code: "KeyB", shiftKey: true }, false],
    ["Shift+n", { key: "B", code: "KeyN", shiftKey: true }, false],
    ["Shift+n", { key: "Т", code: "KeyN", shiftKey: true }, true],
    ["Ctrl+k", { key: "k", metaKey: true }, false],
    ["Ctrl+k", { key: "k", ctrlKey: true }, true],
    ["Mod+k", { key: "k", metaKey: true }, true],
    ["Mod+k", { key: "k", metaKey: true, ctrlKey: true }, false],
    ["Shift+0", { key: ")", code: "Numpad0", shiftKey: true }, false],
    ["Escape", { key: "Escape", altKey: true }, false],
    ["Escape", { key: "Escape", shiftKey: true }, true],
  ];
  for (const [name, fields, expected] of cases)
    assert.equal(
      matchesShellKey(name, key(fields)),
      expected,
      `${name} ${JSON.stringify(fields)}`,
    );
});

test("letter shortcuts keep punctuation and Latin letters and accept other scripts by position", () => {
  const cases: readonly [string, string, string, boolean][] = [
    ["m", ",", "KeyM", false],
    ["n", "'", "KeyN", false],
    ["i", "ı", "KeyI", false],
    ["m", "ь", "KeyM", true],
    ["m", "่", "KeyM", true],
    ["m", "لا", "KeyM", true],
  ];
  for (const [name, typed, code, matches] of cases)
    assert.equal(
      matchesShellKey(name, key({ key: typed, code })),
      matches,
      `${typed} at ${code}`,
    );
});

test("a held key repeats zoom steps and does not refit, reset the zoom, search, escape, or select a mode", () => {
  const ran: string[] = [];
  const record = (command: string): boolean => {
    ran.push(command);
    return true;
  };
  for (const fields of [
    { key: "=" },
    { key: "-" },
    { key: "=", code: "Digit0", shiftKey: true },
    { key: "!", code: "Digit1", shiftKey: true },
    { key: "/" },
    { key: "Escape" },
    { key: "2" },
  ])
    routeShellKeyDown(key({ ...fields, repeat: true }), {
      zoom: record,
      search: () => record("search"),
      escape: () => record("escape"),
      compare: record,
    });
  assert.deepEqual(ran, ["zoom-in", "zoom-out"]);
});
