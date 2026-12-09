import assert from "node:assert/strict";
import test from "node:test";

import type { EntryDetailV4 } from "../packages/model/dist/index.js";

import { viteFixture } from "./fixtures/vite/support.js";
import { build, git, json, write } from "./helpers/static_changes.js";

function story(component: "Badge" | "Pill") {
  return `import { Badge, Pill } from "./components.js";
    export default { title: "Status", component: ${component} };
    export const Primary = { render: () => <Badge /> };`;
}

const functions = `
  export function Badge() { return <b>Status</b>; }
  export function Pill() { return <b>Status</b>; }`;
const reassigned = `
  export let Pill = () => <b>Status</b>;
  export const Badge = Pill;
  Pill = () => <b>Status</b>;`;

for (const [name, vite, components] of [
  [
    "esbuild Changes removes a use when the story registration targets another component",
    false,
    functions,
  ],
  [
    "Vite Changes removes a use when the story registration targets another component",
    true,
    functions,
  ],
  [
    "esbuild Changes removes a use when a story retargets between retained values of one mutable binding",
    false,
    reassigned,
  ],
] as const) {
  test(name, async (context) => {
    const { root } = await viteFixture(context);
    await write(root, ".gitignore", "node_modules/\n.context/\n");
    await write(
      root,
      "mokly.config.json",
      JSON.stringify({
        compiler: vite ? "vite" : "mokly",
        roots: [{ dir: "usage" }],
        review: { base: "fixture-base" },
      }),
    );
    await write(root, "usage/components.tsx", components);
    const storyFile = "usage/Status.stories.tsx";
    await write(root, storyFile, story("Badge"));
    await write(
      root,
      "usage/consumer.mockup.tsx",
      `
      import { defineScreen } from "@mokly/mokly";
      import { Badge } from "./components.js";
      export default defineScreen({ title: "Consumer", description: "", relatedDocs: [],
        render: () => <Badge /> });`,
    );
    for (const args of [
      ["init", "-q"],
      ["config", "user.name", "Mokly Test"],
      ["config", "user.email", "test@example.com"],
      ["add", "."],
      ["commit", "-qm", "base catalogue"],
      ["branch", "fixture-base"],
    ])
      await git(root, ...args);

    const instances = async (output: string) => {
      const detail = await json<EntryDetailV4>(
        output,
        "mokly-viewer/entries/consumer.json",
      );
      const usage = detail.views[0]?.usage;
      assert.equal(usage?.status, "ready");
      return usage.instances.map(({ componentId }) => componentId);
    };
    const before = await build(root, ["--no-changes"], "plain");
    assert.deepEqual(await instances(before.output), ["Status"]);
    await write(root, storyFile, story("Pill"));
    const after = await build(root, [], "plain");
    assert.deepEqual(await instances(after.output), []);
    assert.deepEqual(
      after.index.screens.find(({ path }) => path === "consumer")?.changes,
      {
        status: "ready",
        included: true,
        kind: "changed",
      },
    );
  });
}
