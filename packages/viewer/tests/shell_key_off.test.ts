import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";

import { shellKeySheetGroups } from "../src/shell/shell_key_sheet_rows.js";
import type { ShellKeyActions } from "../src/shell/shell_key_table.js";
import {
  routeFrameKey,
  routeShellKeyDown,
  type ShellKeyDown,
} from "../src/shell/shell_keys.js";

import { unregisterDom } from "./dom_teardown.js";
import { keyEvent as key, keyTarget as element } from "./shell_key_fixture.js";

before(() => GlobalRegistrator.register());
after(unregisterDom);

/** Every action, each recording its name and acting. */
function recorder(ran: string[]): ShellKeyActions {
  const act = (name: string) => () => {
    ran.push(name);
    return true;
  };
  return {
    appearance: act("appearance"),
    browse: act("browse"),
    compare: (mode) => {
      ran.push(`compare-${mode}`);
      return true;
    },
    escape: act("escape"),
    firstChild: act("firstChild"),
    holdHand: act("holdHand"),
    keySheet: act("keySheet"),
    nextEntry: act("nextEntry"),
    nextPane: act("nextPane"),
    previousEntry: act("previousEntry"),
    previousPane: act("previousPane"),
    search: act("search"),
    zoom: (command) => {
      ran.push(command);
      return true;
    },
  };
}

/** The action that a keydown runs, with single-key shortcuts on or off. */
function ranBy(fields: Partial<ShellKeyDown>, singleKeys: boolean): string[] {
  const ran: string[] = [];
  routeShellKeyDown(key(fields), recorder(ran), singleKeys);
  return ran;
}

test("while single-key shortcuts are off, no key without Ctrl or Command acts", () => {
  const cases: readonly [Partial<ShellKeyDown>, string][] = [
    [{ key: "b", code: "KeyB" }, "browse"],
    [{ key: "N", code: "KeyN", shiftKey: true }, "previousEntry"],
    [{ key: "/", code: "Slash" }, "search"],
    [{ key: "?", code: "Slash", shiftKey: true }, "keySheet"],
    [{ key: "+", code: "Equal", shiftKey: true }, "zoom-in"],
    [{ key: "=", code: "Equal" }, "zoom-in"],
    [{ key: "-", code: "Minus" }, "zoom-out"],
    [{ key: ")", code: "Digit0", shiftKey: true }, "actual-size"],
    [{ key: "3", code: "Digit3" }, "compare-overlay"],
    [{ key: "t", code: "KeyT" }, "appearance"],
  ];
  for (const [fields, action] of cases) {
    assert.deepEqual(ranBy(fields, true), [action], `${fields.key} on`);
    assert.deepEqual(ranBy(fields, false), [], `${fields.key} off`);
  }
});

test("while single-key shortcuts are off, the keys that type no character keep acting", () => {
  const cases: readonly [Partial<ShellKeyDown>, string][] = [
    [{ key: "Escape", code: "Escape" }, "escape"],
    [{ key: "Enter", code: "Enter" }, "firstChild"],
    [{ key: " ", code: "Space" }, "holdHand"],
    [{ key: "F6", code: "F6" }, "nextPane"],
    [{ key: "F6", code: "F6", shiftKey: true }, "previousPane"],
    [{ key: "k", code: "KeyK", metaKey: true }, "search"],
    [{ key: "k", code: "KeyK", ctrlKey: true }, "search"],
    [{ key: "?", code: "Slash", ctrlKey: true, shiftKey: true }, "keySheet"],
  ];
  for (const [fields, action] of cases)
    assert.deepEqual(ranBy(fields, false), [action], JSON.stringify(fields));
});

test("? opens the key sheet, and Ctrl+Shift+? opens it also from a text field", () => {
  const field = element("<input>");
  assert.deepEqual(ranBy({ key: "?", code: "Slash", shiftKey: true }, true), [
    "keySheet",
  ]);
  assert.deepEqual(
    ranBy({ key: "?", code: "Slash", shiftKey: true, target: field }, true),
    [],
  );
  assert.deepEqual(
    ranBy(
      {
        key: "?",
        code: "Slash",
        ctrlKey: true,
        shiftKey: true,
        target: field,
      },
      true,
    ),
    ["keySheet"],
  );
});

test("a frame's forwarded zoom keys stop while single-key shortcuts are off, and search and Escape keep acting", () => {
  const forwarded = (singleKeys: boolean) => {
    const ran: string[] = [];
    for (const value of [
      "zoom-in",
      "zoom-out",
      "zoom-100",
      "fit",
      "search",
      "escape",
    ] as const)
      routeFrameKey(value, recorder(ran), singleKeys);
    return ran;
  };
  assert.deepEqual(forwarded(true), [
    "zoom-in",
    "zoom-out",
    "actual-size",
    "fit",
    "search",
    "escape",
  ]);
  assert.deepEqual(forwarded(false), ["search", "escape"]);
});

/** Each group of a sheet as its title and its rows' labels and keys. */
function sheet(standalone: boolean) {
  return shellKeySheetGroups(standalone).map(({ rows, title }) => [
    title,
    rows.map(({ keys, label }) => `${label}: ${keys.join(" ")}`),
  ]);
}

test("the standalone sheet lists every key in the order of the key table", () => {
  assert.deepEqual(sheet(true), [
    [
      "General",
      [
        "Search: Mod+k /",
        "Keyboard shortcuts: ? Ctrl+Shift+?",
        "Next pane: F6",
        "Previous pane: Shift+F6",
        "Appearance: t",
      ],
    ],
    [
      "Canvas",
      [
        "Zoom in: +",
        "Zoom out: -",
        "Zoom to 100%: Shift+0",
        "Fit: Shift+1",
        "Zoom to selection: Shift+2",
        "Hold and drag to pan: Space",
        "Select parent or deselect: Escape",
        "Select first child: Enter",
      ],
    ],
    [
      "Frames",
      [
        "Mobile frames: m",
        "Desktop frames: d",
        "Light and dark: l",
        "Highlight components: h",
      ],
    ],
    ["Panel", ["Browse: b", "Inspect: i", "Changes: c"]],
    [
      "Catalogue",
      ["Next entry: n", "Previous entry: Shift+n", "All or Changes: Shift+c"],
    ],
    [
      "Changes",
      [
        "Current: 1",
        "Side by side: 2",
        "Overlay: 3",
        "Difference: 4",
        "Swipe: 5",
        "Next change: n",
        "Previous change: Shift+n",
        "Scroll together: s",
        "Refresh comparison: r",
      ],
    ],
  ]);
});

test("an embedded viewer's sheet leaves out Appearance, which its host sets", () => {
  const general = shellKeySheetGroups(false)[0];
  assert.deepEqual(
    general?.rows.map(({ label }) => label),
    ["Search", "Keyboard shortcuts", "Next pane", "Previous pane"],
  );
});
