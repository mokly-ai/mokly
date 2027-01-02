import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";

import { theme } from "./pill-render";

/*
 * The publication pill's frame draws the hover and the press of its Button,
 * so it marks the states that CSS alone does not give it.
 */

/** Draw one pill, and read the states that its frame marks. */
async function pill() {
  const { PublicationTrigger } = await import("../../viewer/pill");
  render(
    createElement(SharedUiThemeProvider, {
      theme,
      children: createElement(PublicationTrigger, {
        label: "main",
        kind: "branch",
        status: { sha: "72d6047" },
        open: false,
        onOpen: () => {},
      }),
    }),
  );
  const button = screen.getByRole("button");
  const frame = button.closest(".fo-canvas-pill")!;
  const states = () => ({
    hovered: frame.hasAttribute("data-hovered"),
    pressed: frame.hasAttribute("data-pressed"),
  });
  return { button, frame, states };
}

const rest = { hovered: false, pressed: false };

test("a held Enter, which makes no element active, presses the pill's frame until it ends", async () => {
  const { button, states } = await pill();
  assert.deepEqual(states(), rest);
  fireEvent.keyDown(button, { key: "Enter" });
  assert.deepEqual(states(), { ...rest, pressed: true });
  fireEvent.keyUp(button, { key: "Enter" });
  await waitFor(() => assert.deepEqual(states(), rest));
});

test("a mouse hovers the pill's frame until it leaves, and a touch does not", async () => {
  const { frame, states } = await pill();
  fireEvent.pointerEnter(frame, { pointerType: "touch" });
  assert.deepEqual(states(), rest);
  fireEvent.pointerEnter(frame, { pointerType: "mouse" });
  assert.deepEqual(states(), { ...rest, hovered: true });
  // A touch during the hover ends nothing.
  fireEvent.pointerEnter(frame, { pointerType: "touch" });
  fireEvent.pointerLeave(frame, { pointerType: "touch" });
  assert.deepEqual(states(), { ...rest, hovered: true });
  fireEvent.pointerLeave(frame, { pointerType: "mouse" });
  assert.deepEqual(states(), rest);
});
