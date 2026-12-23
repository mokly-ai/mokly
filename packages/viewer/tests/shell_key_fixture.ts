import assert from "node:assert/strict";

import type { ShellKeyDown } from "../src/shell/shell_keys.js";

/** A key pressed on the page with no modifier, unless the case sets one. */
export function keyEvent(fields: Partial<ShellKeyDown>): ShellKeyDown {
  return {
    altKey: false,
    code: "",
    composedPath: () => [],
    ctrlKey: false,
    defaultPrevented: false,
    isComposing: false,
    key: "",
    metaKey: false,
    shiftKey: false,
    repeat: false,
    target: document.body,
    preventDefault() {},
    ...fields,
  };
}

/** The first element of some markup, placed in the page. */
export function keyTarget(markup: string): Element {
  const holder = document.createElement("div");
  holder.innerHTML = markup;
  document.body.append(holder);
  const first = holder.firstElementChild;
  assert.ok(first);
  return first;
}
