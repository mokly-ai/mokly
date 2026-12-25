import assert from "node:assert/strict";
import test from "node:test";

import { readStoryParameters } from "../packages/mokly/src/sidecar/story-parameters.js";

const unread = {
  enumerable: true,
  get(): never {
    throw new Error("read a value under an ignored name");
  },
};

test("the mokly parameter ignores unknown names without reading their values", () => {
  const viewports = Object.defineProperty(
    { mobile: { density: "compact" } },
    "tablet",
    unread,
  );
  const colorSchemes = Object.defineProperty(
    { dark: { theme: "night" } },
    "sepia",
    unread,
  );
  const parameter = Object.defineProperty({ viewports }, "layout", unread);
  assert.deepEqual(readStoryParameters({ colorSchemes }), {
    viewports: new Map(),
    colorSchemes: new Map([["dark", { theme: "night" }]]),
    contentSlots: true,
    ignoredParameters: [
      { path: "mokly.colorSchemes.sepia", reason: "unknown-color-scheme" },
    ],
  });
  assert.deepEqual(readStoryParameters(parameter), {
    viewports: new Map([["mobile", { density: "compact" }]]),
    colorSchemes: new Map(),
    contentSlots: true,
    ignoredParameters: [
      { path: "mokly.viewports.tablet", reason: "unknown-viewport" },
      { path: "mokly.layout", reason: "unknown-field" },
    ],
  });
});
