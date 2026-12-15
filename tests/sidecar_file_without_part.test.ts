import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { defineScreen } from "../packages/mokly/src/authoring/definitions.js";
import type { Renderer } from "../packages/mokly/src/authoring/types.js";
import type { BundleParams } from "../packages/mokly/src/generated/sidecar/BundleParams.js";
import { handleRenderer } from "../packages/mokly/src/sidecar/part-renderers.js";
import { replayViteRenderers } from "../packages/mokly/src/sidecar/vite-renderer.js";
import {
  partSetups,
  reactSetup,
} from "../packages/mokly/src/sidecar/vite-setups.js";

const home = "first/specs/home.mockup.tsx";
const away = "second/specs/away.mockup.tsx";
const firstRenderer = "first/renderer.tsx";
const first: Renderer = ({ node }) => node;
const second: Renderer = ({ node }) => node;

// Two parts with their own renderers and Storybook folders. The request gives
// the screen of the second part its part, and the screen `home` no part, which
// only a hand-built request does.
const params: Pick<
  BundleParams,
  "entryFiles" | "fileParts" | "parts" | "sourceRoot" | "storiesFiles"
> = {
  sourceRoot: path.resolve("repo"),
  entryFiles: [home, away],
  storiesFiles: [],
  parts: [
    { renderer: firstRenderer, storybook: "first/.storybook", dir: "first" },
    {
      renderer: "second/renderer.tsx",
      storybook: "second/.storybook",
      dir: "second",
    },
  ],
  fileParts: { [away]: 1 },
};

test("a file without a part renders with the renderer of the first part", () => {
  const exports = {
    entries: {},
    stories: {},
    renderers: { 0: { default: first }, 1: { default: second } },
  };
  assert.equal(handleRenderer(params, exports, `${home}#default`), first);
});

test("a file without a part makes the setup of the first part select React", () => {
  const setups = partSetups(
    params,
    new Set(["first/.storybook", "second/.storybook"]),
  );
  assert.equal(reactSetup(params, setups), "first/.storybook");
});

test("a replayed graph loads the renderer of the first part for a screen without a part", async () => {
  const module = { default: first };
  const renderers = await replayViteRenderers(
    params,
    {
      entries: {
        [home]: {
          default: defineScreen({
            title: "Home",
            description: "",
            relatedDocs: [],
            render: () => null,
          }),
        },
      },
      stories: {},
      loadRenderers: { [firstRenderer]: async () => module },
    },
    { [firstRenderer]: { status: "ready" } },
  );
  assert.deepEqual(renderers, { 0: module });
});
