import assert from "node:assert/strict";
import test from "node:test";

import {
  composeStory,
  setProjectAnnotations,
  type Meta,
  type StoryObj,
} from "@storybook/react";
import { combineParameters } from "storybook/preview-api";

import { composeMoklyParameter } from "../packages/mokly/src/sidecar/story-parameter-merge.js";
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

test("Storybook merges a mokly parameter without reading its ignored getters", () => {
  const compose = (preview: object, meta: Meta, story: StoryObj) => {
    const project = setProjectAnnotations([{ parameters: preview }]);
    const { parameters } = project;
    const composed = composeMoklyParameter(
      combineParameters,
      [project, meta],
      story,
      () => composeStory(story, meta, undefined, "Primary"),
    );
    assert.equal(project.parameters, parameters);
    return composed.parameters;
  };
  const ignored = Object.defineProperty(
    { viewports: { mobile: { density: "compact" } }, note: { preview: 1 } },
    "toString",
    unread,
  );
  const story = {
    parameters: {
      layout: "centered",
      mokly: {
        viewports: { desktop: { density: "wide" } },
        note: { story: 2 },
      },
    },
  };
  const merged = compose({ docs: "kept", mokly: ignored }, {}, story);
  assert.deepEqual(merged.mokly, {
    viewports: { mobile: { density: "compact" }, desktop: { density: "wide" } },
    note: { preview: 1, story: 2 },
    toString: null,
  });
  assert.deepEqual([merged.docs, merged.layout], ["kept", "centered"]);
  const alone = compose({}, {}, { parameters: { mokly: ignored } });
  assert.equal(alone.mokly, ignored);
  const viewports = Object.defineProperty({}, "tablet", unread);
  const parameters = { mokly: { viewports } };
  for (const [level, meta, story] of [
    ["meta", { parameters }, {}],
    ["story", {}, { parameters }],
    ["deprecated story", {}, { story: { parameters } }],
  ] as const)
    assert.deepEqual(
      compose({ mokly: { viewports: {} } }, meta, story).mokly,
      { viewports: { tablet: null } },
      level,
    );
});
