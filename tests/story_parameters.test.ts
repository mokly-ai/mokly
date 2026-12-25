import assert from "node:assert/strict";
import test from "node:test";

import { storyInput } from "../packages/mokly/src/sidecar/story-input.js";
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

test("composition gets a story without an ignored getter unchanged and unread", () => {
  const settings = { viewports: { mobile: { density: "compact" } }, note: {} };
  const story = Object.defineProperty(
    { parameters: { mokly: settings }, story: { parameters: {} } },
    "beforeEach",
    unread,
  );
  assert.equal(storyInput(story), story);
  const lazy = Object.defineProperties(
    {},
    { parameters: unread, story: unread },
  );
  assert.equal(storyInput(lazy), lazy);
});

test("a story copy without its ignored getters keeps its other annotations", () => {
  const parameters = {
    mokly: Object.defineProperty({ viewports: {} }, "layout", unread),
  };
  const story = {
    parameters,
    get name() {
      return this === story ? "Authored" : "Copied";
    },
    story: Object.assign(Object.create({ args: { label: "Inherited" } }), {
      parameters,
    }) as { args: unknown; parameters: unknown },
  };
  const copy = storyInput(story) as typeof story;
  const masked = { mokly: { viewports: {}, layout: null } };
  assert.deepEqual(copy.parameters, masked);
  assert.deepEqual(copy.story.parameters, masked);
  assert.equal(copy.name, "Authored");
  assert.deepEqual(copy.story.args, { label: "Inherited" });
});
