import assert from "node:assert/strict";
import { test } from "node:test";

import type { ShellFrameSession } from "../src/shell/frame_registry.js";
import {
  sheetPanReady,
  type PendingSheetPan,
} from "../src/shell/sheet_pan_request.js";

const BOX = { x: 12, y: 340, width: 316, height: 68 };
const INSTANCE = {
  kind: "instance",
  frame: "mobile-light",
  key: "member",
  copy: undefined,
} as const;
const SCROLL = {
  done: Promise.resolve(),
  session: {} as ShellFrameSession,
};

/** A request for the instance, with the page scroll or without it. */
function pending(
  scrolled: PendingSheetPan["scrolled"],
  scroll: "scroll" | "none" = "scroll",
): PendingSheetPan {
  const request = {
    target: INSTANCE,
    ...(scroll === "scroll" ? { scroll: SCROLL } : {}),
  };
  return { id: 1, request, scrolled };
}

test("a request waits for its own selection", () => {
  const request = pending(undefined, "none");
  assert.equal(sheetPanReady(request, INSTANCE, BOX), true);
  assert.equal(
    sheetPanReady(request, { ...INSTANCE, key: "owner" }, BOX),
    false,
  );
  assert.equal(
    sheetPanReady(request, { kind: "frame", frame: "mobile-light" }, BOX),
    false,
  );
  assert.equal(sheetPanReady(request, undefined, BOX), false);
  // A route's instance can land on a later frame than the route named.
  assert.equal(
    sheetPanReady(request, { ...INSTANCE, frame: "desktop-light" }, BOX),
    true,
  );
  // A page scroll in one frame waits for the instance on that frame.
  assert.equal(
    sheetPanReady(
      pending({ box: BOX }),
      { ...INSTANCE, frame: "desktop-light" },
      BOX,
    ),
    false,
  );
});

test("a request with a page scroll waits until the scroll ends and the drawn box is the box read after it", () => {
  assert.equal(sheetPanReady(pending(undefined), INSTANCE, BOX), false);
  assert.equal(
    sheetPanReady(pending({ box: { ...BOX } }), INSTANCE, BOX),
    true,
  );
  assert.equal(
    sheetPanReady(pending({ box: { ...BOX, y: 200 } }), INSTANCE, BOX),
    false,
  );
  // A scroll whose read gave no box waits for nothing more.
  assert.equal(sheetPanReady(pending({ box: undefined }), INSTANCE, BOX), true);
});
