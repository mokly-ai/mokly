import "../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";

import { assertSameElement } from "../../../../../tests/helpers/dom_assertions";

// Expo Router cannot load outside its runtime, so the router resolves to the
// press doubles. The hook belongs to this file's own process.
const doubles = new URL("../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: doubles, shortCircuit: true };
    return next(specifier, context);
  },
});

// happy-dom lays nothing out, so the app would draw its touch boxes. The bar
// draws History only on a wide document.
Object.defineProperty(document.documentElement, "clientWidth", { value: 1280 });
window.dispatchEvent(new Event("resize"));

/*
 * History in the bar, as `folio-viewer.md` gives it: the clock alone, its
 * name, and the key tooltip that names the key only while the key can act.
 */

/** History with single-key shortcuts on, off, or outside the package viewer. */
async function drawHistory(singleKeys: boolean | undefined) {
  const { HistoryControl } = await import("../../viewer/history-control");
  const { SingleKeysContext } = await import("../../viewer/single-key-switch");
  let opened = 0;
  const view = render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(SingleKeysContext.Provider, {
        value: singleKeys,
        children: createElement(HistoryControl, {
          testID: "viewer-history",
          onPress: () => (opened += 1),
        }),
      }),
    }),
  );
  return { view, opened: () => opened };
}

/** The shown key tooltip's words, and whether its key is dimmed. */
function tooltip() {
  const tip = document.querySelector(".mbk-key-tip");
  return tip && [tip.textContent, tip.hasAttribute("data-key-off")];
}

test("History draws its clock alone, and its hover names it and its key while the key can act", async () => {
  for (const [singleKeys, shortcut, shown] of [
    [true, "Shift+H", ["HistoryShiftH", false]],
    [false, null, ["HistoryShiftH", true]],
    [undefined, null, ["History", false]],
  ] as const) {
    const at = "single keys " + String(singleKeys);
    const { view, opened } = await drawHistory(singleKeys);
    const control = screen.getByRole("button", { name: "History" });
    assert.equal(control.textContent, "", at);
    // The clock is 18px wide, in the bar's own 30px box.
    assert.equal(control.querySelector("svg")?.getAttribute("width"), "18");
    const { width, height } = getComputedStyle(control);
    assert.deepEqual([width, height], ["30px", "30px"], at);
    assert.equal(control.getAttribute("aria-keyshortcuts"), shortcut, at);
    assertSameElement(control.closest("[title]"), null, at);
    assert.equal(tooltip(), null, at);

    fireEvent.pointerEnter(control, { pointerType: "mouse" });
    assert.deepEqual(tooltip(), shown, at);
    fireEvent.click(control);
    assert.equal(opened(), 1, at);
    view.unmount();
  }
});
