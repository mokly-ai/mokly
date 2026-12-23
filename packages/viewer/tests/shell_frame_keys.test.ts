import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";

import type { CanvasKeyEvent } from "@mokly/frame";

import { ShellElements } from "../src/shell/root_context.js";
import { routeCanvasFrameKey } from "../src/shell/shell_key_bindings.js";

import { unregisterDom } from "./dom_teardown.js";

before(() => GlobalRegistrator.register());
after(unregisterDom);

test("a reported keydown uses the frame target, repeat rules and newest subscribed keys", () => {
  const elements = new ShellElements();
  const target = document.createElement("iframe");
  const ran: string[] = [];
  const record = (name: string) => () => {
    ran.push(name);
    return true;
  };
  elements.keyActions.mobileFrames = record("mobile");
  elements.keyActions.nextEntry = record("next");
  elements.keyActions.endHighlight = (source) => {
    ran.push(source === target ? "frame" : "other target");
    return true;
  };
  const press = (
    key: string,
    code: string,
    fields: Partial<CanvasKeyEvent> = {},
  ) =>
    routeCanvasFrameKey(
      {
        type: "canvas-key",
        key,
        code,
        shift: false,
        mod: null,
        repeat: false,
        ...fields,
      },
      elements,
      target,
      null,
    );
  press("m", "KeyM");
  press("m", "KeyM", { repeat: true });
  press("n", "KeyN", { repeat: true });
  press("Escape", "Escape");
  press("Escape", "Escape", { repeat: true });
  elements.keyState.frameKeys = ["n", "Escape"];
  press("m", "KeyM");
  assert.deepEqual(ran, ["mobile", "next", "frame"]);
});

test("a frame's Shift+2 can use the typed compare digit when zoom to selection yields", () => {
  const elements = new ShellElements();
  const ran: string[] = [];
  elements.keyActions.compare = (mode) => {
    ran.push(mode);
    return true;
  };
  const press = (key: string, code: string) =>
    routeCanvasFrameKey(
      { type: "canvas-key", key, code, shift: true, mod: null, repeat: false },
      elements,
      document.createElement("iframe"),
      null,
    );
  press("2", "Digit2");
  press("@", "Digit2");
  press("3", "Digit3");
  elements.keyActions.zoomToSelection = () => {
    ran.push("zoom");
    return true;
  };
  press("2", "Digit2");
  assert.deepEqual(ran, ["side", "overlay", "zoom"]);
});
