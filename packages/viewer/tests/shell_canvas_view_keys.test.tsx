/**
 * The canvas's view keys through the shell's key listener: Shift+2 zooms to
 * the selection that the canvas draws, and Space holds the canvas's hand
 * until its release.
 */
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, fireEvent } from "@testing-library/react";
import { useRef } from "react";

import type { CanvasRect, CanvasStageHandle } from "@mokly/ui/canvas-stage";

import { useCanvasStageKeys } from "../src/shell/canvas_stage_keys.js";
import { useShellRoot } from "../src/shell/root_context.js";

import { commandView, press } from "./shell_command_fixture.js";
import { keyTarget } from "./shell_key_fixture.js";

/** A handle that records the commands of the canvas's keys. */
function recordingHandle(over: { pointer: boolean }) {
  const calls: unknown[] = [];
  const handle: Pick<
    CanvasStageHandle,
    "holdHand" | "releaseHand" | "run" | "zoomToBox"
  > = {
    holdHand: () => {
      calls.push("holdHand");
      return over.pointer;
    },
    releaseHand: () => calls.push("releaseHand"),
    run: (command) => calls.push(command),
    zoomToBox: ({ height, left, top, width }: CanvasRect) =>
      calls.push({ height, left, top, width }),
  };
  return { calls, handle };
}

/**
 * The routed entry's canvas with its keys, which draws the selection inside
 * it, or outside it as another canvas would, or none.
 */
function Canvas({
  drawn,
  handle,
}: {
  drawn: "inside" | "outside" | "none";
  handle: ReturnType<typeof recordingHandle>["handle"];
}) {
  const canvas = useRef<HTMLDivElement>(null);
  const handleRef = useRef(handle);
  useCanvasStageKeys(canvas, handleRef);
  const selection = useShellRoot()?.elements.selection;
  const mark = <div data-testid="selection" ref={selection} />;
  return (
    <>
      <div ref={canvas}>{drawn === "inside" ? mark : null}</div>
      {drawn === "outside" ? mark : null}
    </>
  );
}

/** Give the drawn selection a box, which the unit-test document does not lay out. */
function layOut(t: TestContext, width: number): void {
  const selection = document.querySelector('[data-testid="selection"]');
  assert.ok(selection);
  t.mock.method(selection, "getBoundingClientRect", () =>
    DOMRect.fromRect({ x: 10, y: 20, width, height: 40 }),
  );
}

const SHIFT_2 = { code: "Digit2", shiftKey: true } as const;

test("Shift+2 zooms to the selection that the canvas draws, also where Shift types 2, and nothing else does", (t) => {
  const show = commandView(t);
  const { calls, handle } = recordingHandle({ pointer: false });
  show(<Canvas drawn="inside" handle={handle} />);
  layOut(t, 30);
  assert.equal(press("@", SHIFT_2), true);
  // A layout that types 2 with Shift, such as AZERTY.
  assert.equal(press("2", SHIFT_2), true);
  const box = { left: 10, top: 20, width: 30, height: 40 };
  assert.deepEqual(calls, [box, box]);
  assert.equal(press("2", { code: "Digit2" }), false);
  assert.equal(press("@", { ...SHIFT_2, repeat: true }), false);
  assert.equal(press("@", { ...SHIFT_2, altKey: true }), false);
  assert.equal(press("@", SHIFT_2, keyTarget("<input>")), false);
  assert.equal(calls.length, 2);
});

test("Shift+2 does nothing without a drawn selection, for another canvas's selection, or for an empty box", (t) => {
  const show = commandView(t);
  const { calls, handle } = recordingHandle({ pointer: false });
  show(<Canvas drawn="none" handle={handle} />);
  assert.equal(press("@", SHIFT_2), false, "no selection");
  show(<Canvas drawn="outside" handle={handle} />);
  layOut(t, 30);
  assert.equal(press("@", SHIFT_2), false, "another canvas");
  show(<Canvas drawn="inside" handle={handle} />);
  layOut(t, 0);
  assert.equal(press("@", SHIFT_2), false, "empty box");
  assert.deepEqual(calls, []);
});

test("Space holds the hand while the canvas takes it, keeps it through repeats, and releases it on keyup, blur or unmount", (t) => {
  const show = commandView(t);
  const over = { pointer: false };
  const { calls, handle } = recordingHandle(over);
  show(<Canvas drawn="none" handle={handle} />);
  assert.equal(press(" ", { code: "Space" }), false, "pointer elsewhere");
  over.pointer = true;
  assert.equal(press(" ", { code: "Space" }), true);
  // The repeats of the held key keep the hand and cancel the page's scroll.
  assert.equal(press(" ", { code: "Space", repeat: true }), true);
  fireEvent.keyUp(document.body, { key: "a" });
  assert.deepEqual(calls, ["holdHand", "holdHand"]);
  fireEvent.keyUp(document.body, { key: " " });
  assert.deepEqual(calls, ["holdHand", "holdHand", "releaseHand"]);
  fireEvent.keyUp(document.body, { key: " " });
  assert.equal(calls.length, 3, "released once");

  calls.length = 0;
  assert.equal(press(" ", { code: "Space" }), true);
  act(() => window.dispatchEvent(new Event("blur")));
  assert.equal(press(" ", { code: "Space" }), true);
  show(null);
  assert.deepEqual(calls, [
    "holdHand",
    "releaseHand",
    "holdHand",
    "releaseHand",
  ]);
});

test("Space stays the key of a text field and of a control that it presses, and Shift+Space holds nothing", (t) => {
  const show = commandView(t);
  const { calls, handle } = recordingHandle({ pointer: true });
  show(<Canvas drawn="none" handle={handle} />);
  for (const markup of [
    "<input>",
    "<textarea></textarea>",
    "<button>Fit</button>",
    '<a href="/view">Entry</a>',
    '<div role="tab" tabindex="0">Browse</div>',
    '<input type="checkbox" role="switch">',
    '<div role="treeitem" tabindex="0">Toolbar</div>',
  ])
    assert.equal(
      press(" ", { code: "Space" }, keyTarget(markup)),
      false,
      markup,
    );
  assert.equal(press(" ", { code: "Space", shiftKey: true }), false);
  assert.deepEqual(calls, []);
});
