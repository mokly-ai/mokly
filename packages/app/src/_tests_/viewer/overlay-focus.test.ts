import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render } from "@testing-library/react";
import { createElement } from "react";

import { viewerHostProps } from "../../layout/drag-covers";
import { addressPlace, useOverlayFocus } from "../../viewer/focus";

/**
 * The viewer's root with one control of its bar. The control has the focus as
 * the overlay ends, because the dialog's frame gives it back.
 */
function Viewer({ open, search }: { open: boolean; search: string }) {
  useOverlayFocus(
    open ? "switcher" : undefined,
    addressPlace("/acme/shop/branches", search),
    () => null,
  );
  return createElement(
    "div",
    viewerHostProps,
    createElement(
      "div",
      { id: "viewer", tabIndex: -1 },
      createElement("button", { id: "pill" }),
    ),
  );
}

/** Open the switcher from the pill, then end it at another address. */
function focusedAfter(search: string): string | undefined {
  const at = "?branch=main&commit=a1";
  const view = render(createElement(Viewer, { open: false, search: at }));
  const pill = document.querySelector<HTMLElement>("#pill");
  pill?.focus();
  const panel = at + "&panel=switcher";
  view.rerender(createElement(Viewer, { open: true, search: panel }));
  view.rerender(createElement(Viewer, { open: false, search }));
  return document.activeElement?.id;
}

test("a dismissed switcher leaves the focus on its control", () => {
  assert.equal(focusedAfter("?commit=a1&branch=main"), "pill");
});

test("a branch chosen in the switcher moves the focus to the viewer", () => {
  assert.equal(focusedAfter("?branch=topic"), "viewer");
});
