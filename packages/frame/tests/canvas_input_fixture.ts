import type { TestContext } from "node:test";

import { withMembers } from "../../../tests/helpers/document_members.js";

import { runtimeFixture } from "./probe_runtime_fixture.js";

export function canvasInputFixture(
  t: TestContext,
  beforeStart?: (doc: Document) => void,
) {
  const fixture = runtimeFixture(
    t,
    undefined,
    undefined,
    undefined,
    false,
    beforeStart,
  );
  const { doc, win } = fixture;
  const button = doc.createElement("button");
  doc.body.append(button);
  let focused = false;
  let focusVisible = false;
  let focusReads = 0;
  withMembers(doc, {
    activeElement: button,
    hasFocus() {
      focusReads++;
      return focused;
    },
  });
  Object.defineProperty(button, "matches", {
    value: (selector: string) => selector === ":focus-visible" && focusVisible,
  });

  function dispatch(event: Event, target: EventTarget) {
    target.dispatchEvent(event);
    return event.defaultPrevented;
  }
  return {
    ...fixture,
    button,
    focusReads: () => focusReads,
    focus(
      type: "focus" | "blur",
      isFocused: boolean,
      visible = false,
      target: EventTarget = win,
    ) {
      focused = isFocused;
      focusVisible = visible;
      return dispatch(new win.FocusEvent(type, { cancelable: true }), target);
    },
    wheel(init: WheelEventInit) {
      // Happy DOM's WheelEvent omits the mouse fields that browsers supply.
      return dispatch(
        Object.assign(
          new win.MouseEvent("wheel", {
            bubbles: true,
            cancelable: true,
            ...init,
          }),
          {
            deltaMode: init.deltaMode ?? 0,
            deltaX: init.deltaX ?? 0,
            deltaY: init.deltaY ?? 0,
          },
        ),
        button,
      );
    },
    gesture(
      type: "gesturestart" | "gesturechange" | "gestureend",
      scale: number,
      clientX = 10,
      clientY = 20,
    ) {
      return dispatch(
        Object.assign(
          new win.MouseEvent(type, {
            bubbles: true,
            cancelable: true,
            clientX,
            clientY,
          }),
          { scale },
        ),
        button,
      );
    },
    press(init: PointerEventInit) {
      // Happy DOM's PointerEvent keeps the pointer type of its init.
      return dispatch(
        new win.PointerEvent("pointerdown", {
          bubbles: true,
          cancelable: true,
          ...init,
        }),
        button,
      );
    },
    key(init: KeyboardEventInit, target: EventTarget = button) {
      return dispatch(
        new win.KeyboardEvent("keydown", {
          bubbles: true,
          cancelable: true,
          ...init,
        }),
        target,
      );
    },
  };
}
