import assert from "node:assert/strict";
import test from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { Definitions } from "../packages/mokly/src/generated/sidecar/Definitions.js";
import type { ReadStorybookReply } from "../packages/mokly/src/generated/sidecar/ReadStorybookReply.js";

import { consumer } from "./helpers/mokly_serve.js";
import { bundleParams, startSidecar } from "./helpers/sidecar.js";

test("Storybook links use source-indexed IDs for story exports", async (context) => {
  const stories = {
    "specs/spread-id.stories.ts": `
      const shared = { id: "shared-control" };
      export default { ...shared, title: "Controls/Button", render: () => null };
      export const Primary = {};`,
    "specs/spread-title.stories.ts": `
      const shared = { title: "Evaluated/Title" };
      export default { title: "Literal/Title", ...shared, render: () => null };
      export const Primary = {};`,
    "specs/unindexed.stories.ts": `
      const shared = { title: "Evaluated/Title" };
      export default { ...shared, render: () => null };
      export const Primary = {};`,
    "specs/factory.stories.ts": `
      import preview from "../.storybook/preview";
      const meta = preview.meta({ title: "Factory/Control", render: () => null });
      export default meta;
      export const Primary = meta.story({});
      export const Custom = meta.story({ parameters: { __id: "published--custom" } });
      Custom.test("keeps the parent ID", () => {});`,
  };
  const root = await consumer(context, {
    ".storybook/main.ts": `export default { stories: [
      { directory: "../specs", files: "spread-id.stories.ts", titlePrefix: "Library" },
      { directory: "../specs", files: "factory.stories.ts" },
    ] };`,
    ".storybook/preview.ts": `import { __definePreview } from "@storybook/react";
      export default __definePreview({ addons: [] });`,
    ...stories,
  });
  const sidecar = startSidecar(context, root);
  await sidecar.call("hello");
  const params = bundleParams({
    sourceRoot: root,
    renderer: null,
    entryFiles: [],
    storiesFiles: Object.keys(stories),
  });
  const main = await sidecar.call<ReadStorybookReply>("readStorybook", {
    sourceRoot: root,
    configurationDirectory: ".",
    repositoryRoots: [],
    moduleResolution: params.moduleResolution,
    folder: ".storybook",
  });
  assert.ok("entries" in main, JSON.stringify(main));
  const { generation } = await sidecar.call<BundleResult>("bundle", {
    ...params,
    storybookFolders: Object.fromEntries(
      Object.keys(stories).map((file) => [file, ".storybook"]),
    ),
  });
  const unlinked = await sidecar.call<Definitions>("describe", { generation });
  assert.deepEqual(
    unlinked.stories.map(({ storybookId }) => storybookId),
    [undefined, undefined, undefined, undefined, undefined],
  );
  const definitions = await sidecar.call<Definitions>("describe", {
    generation,
    storybookEntries: { ".storybook": main.entries },
  });
  assert.deepEqual(
    Object.fromEntries(
      definitions.stories.map(({ id, storybookId }) => [id, storybookId]),
    ),
    {
      "specs/spread-id.stories.ts#Primary": "library-controls-button--primary",
      "specs/spread-title.stories.ts#Primary": "literal-title--primary",
      "specs/unindexed.stories.ts#Primary": undefined,
      "specs/factory.stories.ts#Primary": "factory-control--primary",
      "specs/factory.stories.ts#Custom": "published--custom",
    },
  );
  assert.deepEqual(
    await sidecar.call<Definitions>("describe", { generation }),
    unlinked,
  );
  await sidecar.call("shutdown");
});
