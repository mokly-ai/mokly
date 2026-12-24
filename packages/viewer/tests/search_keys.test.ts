import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";

import { searchShortcut } from "../src/shell/search_shortcut.js";
import {
  routeShellKeyDown,
  type ShellKeyDown,
} from "../src/shell/shell_keys.js";

import { unregisterDom } from "./dom_teardown.js";
import { keyEvent as key, keyTarget as element } from "./shell_key_fixture.js";

before(() => GlobalRegistrator.register());
after(unregisterDom);

function isSearchKey(event: ShellKeyDown): boolean {
  let searched = false;
  routeShellKeyDown(event, {
    search: () => {
      searched = true;
      return true;
    },
  });
  return searched;
}

test("⌘K and Ctrl+K ask for the search, also from a text field", () => {
  const cases: readonly [Partial<ShellKeyDown>, boolean][] = [
    [{ key: "k", code: "KeyK", metaKey: true }, true],
    [{ key: "k", code: "KeyK", ctrlKey: true }, true],
    [{ key: "K", code: "KeyK", ctrlKey: true }, true],
    // A Cyrillic layout types another letter on the K key.
    [{ key: "л", code: "KeyK", ctrlKey: true }, true],
    // Dvorak types k on the V key, and t on the K key.
    [{ key: "k", code: "KeyV", metaKey: true }, true],
    [{ key: "t", code: "KeyK", metaKey: true }, false],
    [{ key: "k", code: "KeyK" }, false],
    [{ key: "j", code: "KeyJ", ctrlKey: true }, false],
  ];
  for (const [fields, asks] of cases)
    assert.equal(isSearchKey(key(fields)), asks, JSON.stringify(fields));
  for (const markup of ["<input>", "<textarea></textarea>"])
    assert.equal(
      isSearchKey(
        key({ key: "k", code: "KeyK", ctrlKey: true, target: element(markup) }),
      ),
      true,
      markup,
    );
});

test("⌘K and Ctrl+K act on nothing with Shift, Alt, or ⌘ and Ctrl together", () => {
  for (const modifiers of [
    { metaKey: true, shiftKey: true },
    { ctrlKey: true, shiftKey: true },
    { ctrlKey: true, altKey: true },
    { metaKey: true, altKey: true },
    { metaKey: true, ctrlKey: true },
  ])
    assert.equal(
      isSearchKey(key({ key: "k", code: "KeyK", ...modifiers })),
      false,
      JSON.stringify(modifiers),
    );
});

test("/ asks for the search outside a text field, with or without Shift", () => {
  for (const markup of [
    "<button>Fit</button>",
    '<a href="/view/home/">Home</a>',
    '<input type="checkbox">',
  ])
    assert.equal(
      isSearchKey(key({ key: "/", code: "Slash", target: element(markup) })),
      true,
      markup,
    );
  // A German layout types / with Shift+7.
  assert.equal(
    isSearchKey(key({ key: "/", code: "Digit7", shiftKey: true })),
    true,
  );
  for (const modifier of ["metaKey", "ctrlKey", "altKey"] as const)
    assert.equal(
      isSearchKey(key({ key: "/", code: "Slash", [modifier]: true })),
      false,
      modifier,
    );
});

test("/ stays a text field's own", () => {
  for (const markup of [
    "<input>",
    '<input type="search">',
    '<input type="number">',
    "<textarea></textarea>",
    "<select><option>One</option></select>",
    '<div contenteditable="true"></div>',
  ])
    assert.equal(
      isSearchKey(key({ key: "/", code: "Slash", target: element(markup) })),
      false,
      markup,
    );
});

test("the search's tooltip names ⌘K on Apple's platforms and Ctrl K on the others", () => {
  const cases: readonly [string, string][] = [
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
      "command",
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
      "command",
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      "control",
    ],
    [
      "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0",
      "control",
    ],
  ];
  for (const [userAgent, shortcut] of cases)
    assert.equal(searchShortcut(userAgent), shortcut, userAgent);
});

test("a handled key or a key of a composition asks for nothing", () => {
  for (const fields of [{ defaultPrevented: true }, { isComposing: true }]) {
    assert.equal(
      isSearchKey(key({ key: "k", code: "KeyK", ctrlKey: true, ...fields })),
      false,
      JSON.stringify(fields),
    );
    assert.equal(
      isSearchKey(key({ key: "/", code: "Slash", ...fields })),
      false,
      JSON.stringify(fields),
    );
  }
});
