/**
 * The key hints while single-key shortcuts are off: a hint names only the
 * keys that still act, and a control whose keys all stop shows its first key
 * dimmed.
 */
import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, render, screen } from "@testing-library/react";

import { CanvasZoomPill } from "../src/canvas-zoom-pill/canvas-zoom-pill.js";
import { KeysButton } from "../src/keys-button/keys-button.js";
import { PanelTabs } from "../src/panel-tabs/panel-tabs.js";

/** The shown tooltip's text, and whether its key dims. */
function tooltip(): [string, boolean] | undefined {
  const tip = document.querySelector(".mbk-key-tip");
  if (!tip) return undefined;
  return [
    [...tip.childNodes].map((node) => node.textContent).join("|"),
    tip.hasAttribute("data-key-off"),
  ];
}

test("with the switch off, Zoom in names no key and its tooltip dims its key", () => {
  render(
    <CanvasZoomPill
      keyHints={{
        keys: { zoomIn: ["+", "="] },
        platform: "other",
        singleKeys: false,
      }}
      onFit={() => {}}
      onZoomIn={() => {}}
      onZoomOut={() => {}}
      zoom={1}
    />,
  );
  const zoomIn = screen.getByRole("button", { name: "Zoom in" });
  assert.equal(zoomIn.getAttribute("aria-keyshortcuts"), null);
  fireEvent.pointerEnter(zoomIn, { pointerType: "mouse" });
  assert.deepEqual(tooltip(), ["Zoom in|+", true]);
});

test("with the switch off, the Keyboard shortcuts button shows and names its chord that still acts", () => {
  const keyHints = {
    keys: { keys: ["?", "Ctrl+Shift+?"] },
    platform: "other" as const,
    singleKeys: true,
  };
  const { rerender } = render(
    <KeysButton keyHints={keyHints} onPress={() => {}} presentation="pill" />,
  );
  const button = screen.getByRole("button", { name: "Keyboard shortcuts" });
  assert.equal(button.getAttribute("aria-keyshortcuts"), "? Control+Shift+?");
  rerender(
    <KeysButton
      keyHints={{ ...keyHints, singleKeys: false }}
      onPress={() => {}}
      presentation="pill"
    />,
  );
  assert.equal(button.getAttribute("aria-keyshortcuts"), "Control+Shift+?");
  act(() => button.focus());
  assert.deepEqual(tooltip(), ["Keyboard shortcuts|CtrlShift?", false]);
});

test("with the switch off, a host tab names no single key, and its chord spells plus as Plus", () => {
  const tabs = [
    { id: "browse" as const, label: "Browse" },
    { id: "agent", label: "Agent", keyNames: ["a", "Ctrl++"] },
  ];
  const props = {
    onSelect: () => {},
    panelId: (tab: string) => `panel-${tab}`,
    selected: "browse" as const,
    tabId: (tab: string) => `tab-${tab}`,
    tabs,
  };
  const { rerender } = render(
    <PanelTabs
      {...props}
      keyHints={{
        keys: { browse: ["b"] },
        platform: "other",
        singleKeys: true,
      }}
    />,
  );
  const agent = screen.getByRole("tab", { name: "Agent" });
  assert.equal(agent.getAttribute("aria-keyshortcuts"), "a Control+Plus");
  rerender(
    <PanelTabs
      {...props}
      keyHints={{
        keys: { browse: ["b"] },
        platform: "other",
        singleKeys: false,
      }}
    />,
  );
  assert.equal(agent.getAttribute("aria-keyshortcuts"), "Control+Plus");
  assert.equal(
    screen
      .getByRole("tab", { name: "Browse" })
      .getAttribute("aria-keyshortcuts"),
    null,
  );
  fireEvent.pointerEnter(agent, { pointerType: "mouse" });
  assert.deepEqual(tooltip(), ["Agent|Ctrl+", false]);
});
