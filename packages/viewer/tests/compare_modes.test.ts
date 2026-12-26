import assert from "node:assert/strict";
import { test } from "node:test";

import { compareFrames } from "../src/shell/compare_modes.js";

test("Side by side has a chip for each shown frame whose row compares, in the canvas's order, named by the frame and drawn by its kind, and a removed entry one for each of its views", () => {
  const plans = new Map([
    [
      "home:desktop:light",
      { key: "home:desktop:light", kind: "desktop", name: "Desktop · Light" },
    ],
    // The routed row's frame, which does not compare, as on a set whose
    // routed row is unmodified.
    [
      "action:light",
      { key: "action:light", kind: "component", name: "Action · Light" },
    ],
    [
      "home:mobile:light",
      { key: "home:mobile:light", kind: "mobile", name: "Mobile · Light" },
    ],
    [
      "action/default:dark",
      { key: "action/default:dark", kind: "component", name: "Default · Dark" },
    ],
  ] as const);
  const compared = [
    { key: "home:desktop:light" },
    { key: "home:mobile:light" },
    { key: "action/default:dark" },
  ];
  assert.deepEqual(compareFrames(plans, compared), [
    { key: "home:desktop:light", kind: "desktop", label: "Desktop · Light" },
    { key: "home:mobile:light", kind: "mobile", label: "Mobile · Light" },
    {
      key: "action/default:dark",
      kind: "component",
      label: "Default · Dark",
    },
  ]);
  // A removed component or variant has no live frames, so it passes no
  // compared frames, and each of its own views compares.
  const removed = new Map([
    [
      "action/retired:light",
      {
        key: "action/retired:light",
        kind: "component",
        name: "Retired · Light",
      },
    ],
    [
      "action/retired:dark",
      { key: "action/retired:dark", kind: "component", name: "Retired · Dark" },
    ],
  ] as const);
  assert.deepEqual(compareFrames(removed, undefined), [
    {
      key: "action/retired:light",
      kind: "component",
      label: "Retired · Light",
    },
    { key: "action/retired:dark", kind: "component", label: "Retired · Dark" },
  ]);
});
