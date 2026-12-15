import assert from "node:assert/strict";
import { test } from "node:test";

import { compactFrames } from "../src/shell/canvas_compact.js";
import { EVERY_FRAME, workspaceFrames } from "../src/shell/canvas_frames.js";
import { routeSelection } from "../src/shell/canvas_selection_frames.js";

import { workspace } from "./canvas_workspace_fixture.js";

const ROUTE = { view: { kind: "home" }, instance: "k" } as const;
const ROUTED = {
  compact: false,
  path: "product/browse/home",
  preview: "dark",
  savedVariant: false,
  scheme: "light",
} as const;
const dual = workspaceFrames(
  workspace("product/browse/home", true),
  EVERY_FRAME,
);

test("a linked instance tries the route's frame, then the shown frames of its scheme, then of its viewport", () => {
  const light = workspaceFrames(
    workspace("product/browse/home", false),
    EVERY_FRAME,
  );
  assert.deepEqual(
    routeSelection(
      { ...ROUTE, colorScheme: "dark", viewport: "desktop" },
      light,
      { ...ROUTED, preview: "light" },
    ),
    // The screen has no dark view, so its Light frame takes the instance.
    {
      instance: {
        frame: "desktop-light",
        key: "k",
        next: ["mobile-light"],
        hidden: [],
      },
    },
  );
  assert.equal(
    routeSelection({ view: { kind: "home" } }, light, ROUTED),
    undefined,
  );
  // A link that names no view starts on the reader's preview scheme.
  assert.deepEqual(routeSelection(ROUTE, dual, ROUTED), {
    instance: {
      frame: "mobile-dark",
      key: "k",
      next: ["desktop-dark", "mobile-light", "desktop-light"],
      hidden: [],
    },
  });
});

test("a linked instance starts on a shown frame while the Frames filter hides the preview scheme", () => {
  const lightHidden = dual.map((plan) =>
    plan.scheme === "light" ? { ...plan, hidden: true } : plan,
  );
  assert.deepEqual(
    routeSelection(ROUTE, lightHidden, { ...ROUTED, preview: "light" }),
    {
      instance: {
        frame: "mobile-dark",
        key: "k",
        next: ["desktop-dark"],
        hidden: [],
      },
    },
  );
});

test("a linked instance falls back to the hidden screen frames of a shown scheme", () => {
  // The Frames filter shows Mobile alone: the Desktop frames follow last.
  const mobile = dual.map((plan) =>
    plan.viewport === "desktop" ? { ...plan, hidden: true } : plan,
  );
  assert.deepEqual(routeSelection(ROUTE, mobile, ROUTED), {
    instance: {
      frame: "mobile-dark",
      key: "k",
      next: ["mobile-light"],
      hidden: ["desktop-dark", "desktop-light"],
    },
  });
  // The compact layout shows the picked frame alone, so only the other
  // viewport's frame of its scheme can follow.
  assert.deepEqual(
    routeSelection(ROUTE, compactFrames(dual, "mobile-dark"), {
      ...ROUTED,
      compact: true,
      scheme: "dark",
    }),
    {
      instance: {
        frame: "mobile-dark",
        key: "k",
        next: [],
        hidden: ["desktop-dark"],
      },
    },
  );
});
