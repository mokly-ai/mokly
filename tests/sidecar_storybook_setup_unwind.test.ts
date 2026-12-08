import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { RenderStoryResult } from "../packages/mokly/src/generated/sidecar/RenderStoryResult.js";

import { consumer } from "./helpers/mokly_serve.js";
import {
  bundleParams,
  installBindings,
  startSidecar,
} from "./helpers/sidecar.js";
import { expectRenderedStory } from "./helpers/storybook_setup.js";

const projectStory = "project.stories.tsx";
const nextStory = "next/entry.stories.tsx";
const story = `export default { render: () => <output>{globalThis.fixtureTrace.join(",")}</output> };
  export const Primary = {};`;

async function setupFixture(context: TestContext, projectHook: string) {
  const root = await consumer(context, {
    [projectStory]: story,
    [nextStory]: story,
    ".storybook/preview.ts": `import { __definePreview } from "@storybook/react";
      const trace = globalThis.fixtureTrace ??= [];
      export default __definePreview({
        addons: [{ beforeAll() {
          trace.push("addon setup");
          return () => { trace.push("addon cleanup"); };
        } }],
        beforeAll() {
          trace.push("project setup");
          ${projectHook}
        },
      });`,
    "next/.storybook/preview.ts": `export function beforeAll() {
      globalThis.fixtureTrace.push("next setup");
    }`,
  });
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const { generation } = await sidecar.call<BundleResult>(
    "bundle",
    bundleParams({
      sourceRoot: root,
      entryFiles: [],
      parts: [{ storybook: ".storybook" }, { storybook: "next/.storybook" }],
      storiesFiles: [projectStory, nextStory],
      fileParts: { [projectStory]: 0, [nextStory]: 1 },
    }),
  );
  await sidecar.call("cssModules", { generation, classMaps: {} });
  await installBindings(sidecar, generation);
  return (file: string) =>
    sidecar.call<RenderStoryResult>("renderStory", {
      generation,
      storyId: `${file}#Primary`,
      props: {},
      viewport: "mobile",
      colorScheme: "light",
    });
}

test("the addon cleanup runs when the project beforeAll throws", async (context) => {
  const render = await setupFixture(
    context,
    'throw new Error("project setup failed");',
  );
  const failure = {
    storyId: `${projectStory}#Primary`,
    name: "Primary",
    reason: "project setup failed",
  };
  assert.deepEqual(await render(projectStory), failure);
  assert.deepEqual(await render(projectStory), failure);
  assert.equal(
    expectRenderedStory(await render(nextStory)).html,
    "<output>addon setup,project setup,addon cleanup,next setup</output>",
  );
});

test("the addon cleanup runs after a throwing project cleanup on a folder switch", async (context) => {
  const render = await setupFixture(
    context,
    `return () => {
    trace.push("project cleanup");
    throw new Error("project cleanup failed");
  };`,
  );
  assert.equal(
    expectRenderedStory(await render(projectStory)).html,
    "<output>addon setup,project setup</output>",
  );
  assert.deepEqual(await render(nextStory), {
    storyId: `${nextStory}#Primary`,
    name: "Primary",
    reason: "project cleanup failed",
  });
  assert.equal(
    expectRenderedStory(await render(nextStory)).html,
    "<output>addon setup,project setup,project cleanup,addon cleanup,next setup</output>",
  );
});
