import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import {
  folder,
  story,
  storyMain,
  storyProject,
  storySource,
} from "./fixtures/storybook_vite.js";
import { consumer } from "./helpers/mokly_serve.js";
import { link } from "./helpers/native_resolution.js";
import {
  build,
  git,
  staticComparisonRoots,
  write,
} from "./helpers/static_changes.js";
import { command } from "./helpers/static_publication.js";

test("Changes loads each checkout's optional Vite file through its CLI configuration", async (context) => {
  const file = "tools/mokly.config.json";
  const config = (setup: string) =>
    JSON.stringify({
      repoRoot: "..",
      roots: [
        { dir: `../${path.posix.dirname(story)}`, storybook: `../${folder}` },
      ],
      review: { base: "fixture-base" },
      compiler: { name: "vite", config: setup },
    });
  const root = await storyProject(context, {
    [file]: config("../unused/../base.vite.config.ts"),
    "base.vite.config.ts": `import { defineMoklyVite } from '@mokly/mokly/vite';
      export default defineMoklyVite(({ app }) => app());`,
    "packages/ui/vite.config.mjs": `export default { define: { __OPTIONAL_SETUP__: '"base app"' } };`,
    "tools/mokly.vite.config.ts": `import { defineMoklyVite } from '@mokly/mokly/vite';
      import label from './head-label.ts';
      export default defineMoklyVite(async ({ storybook }) => {
        const config = await storybook();
        if (!config.plugins.some(plugin => plugin.name === 'fixture-copy'))
          throw new Error('expected the Storybook plugin');
        return { ...config, plugins: config.plugins.filter(plugin => plugin.name !== 'fixture-copy'),
          define: { __OPTIONAL_SETUP__: JSON.stringify(label) } };
      });`,
    "tools/head-label.ts": 'export default "head Storybook override";',
    [`${folder}/main.ts`]:
      "throw new Error('the base must load the app setup');",
    [story]: storySource('"__STORYBOOK_SETUP__|" + __OPTIONAL_SETUP__'),
  });
  for (const args of [
    ["init", "-q"],
    ["config", "user.name", "Mokly Test"],
    ["config", "user.email", "test@example.com"],
    ["add", "."],
    ["commit", "-qm", "base optional Vite setup"],
    ["branch", "fixture-base"],
  ])
    await git(root, ...args);
  const base = await git(root, "rev-parse", "HEAD");
  await write(root, file, config("mokly.vite.config.ts"));
  await write(root, `${folder}/main.ts`, storyMain("head"));
  await git(root, "commit", "-qam", "select the head optional Vite setup");

  const { index, output, stderr } = await build(
    path.join(root, path.dirname(file)),
    ["--strict"],
    "plain",
    context.signal,
  );
  assert.equal(index.baseCommit, base, stderr);
  assert.ok(index.comparisonUrl, stderr);
  const roots = staticComparisonRoots(index.comparisonUrl);
  for (const [side, label] of [
    ["before", "base app"],
    ["after", "head Storybook override"],
  ] as const) {
    const html: string = await fs.readFile(
      path.join(output, roots[side], "card/index.mobile.html"),
      "utf8",
    );
    assert.ok(
      html.includes(`<output>__STORYBOOK_SETUP__|${label}</output>`),
      html,
    );
  }
});

for (const [name, setup, message] of [
  [
    "a lexical escape",
    "../outside.ts",
    /compiler\.config: \.\.\/outside\.ts is outside repoRoot/,
  ],
  [
    "a symlink escape",
    "linked.ts",
    /compiler\.config: linked\.ts is outside repoRoot/,
  ],
  [
    "a missing file",
    "missing.ts",
    /compiler\.config: missing\.ts does not exist/,
  ],
] as const) {
  test(`the CLI rejects ${name} in compiler.config`, async (context) => {
    const root = await consumer(context, {
      "repo/mokly.config.json": JSON.stringify({
        compiler: { name: "vite", config: setup },
      }),
      "repo/specs/home.screen.html": "---\ntitle: Home\n---\n<p>Home</p>",
      "outside.ts": "export default {};",
    });
    if (setup === "linked.ts")
      await link(
        path.join(root, "outside.ts"),
        path.join(root, "repo/linked.ts"),
      );
    const result = await command(
      root,
      "build",
      [
        "--config=repo/mokly.config.json",
        "--no-changes",
        "--out=.context/site",
      ],
      "plain",
      {},
      context.signal,
    ).result;
    assert.equal(result.code, 1, result.stderr);
    assert.match(result.stderr, /\[mokly\/config-invalid\]/);
    assert.match(result.stderr, message);
  });
}
