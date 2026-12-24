import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { link, write } from "./helpers/native_resolution.js";

/** The base reads `envDir` through an absolute path that ends in the working checkout. */
async function absoluteEnvDirectory(
  context: TestContext,
  envDirectory: (working: string, parent: string) => Promise<string>,
) {
  const fixture = await reviewFixture(context, "base");
  const [repository] = fixture.params.repositoryRoots;
  assert.ok(repository);
  const working = await fs.realpath(repository);
  const env = (name: string) => path.join(working, "env", name);
  await fixture.write("env/.env", "VITE_TRACKED=base\n");
  await write(env(".env"), "VITE_TRACKED=head\n");
  await write(env(".env.development"), "VITE_STAGED=index\n");
  await write(env(".env.local"), "VITE_LOCAL=ignored\n");
  fixture.params.viteInputs = {
    rebuildFiles: [],
    baseEnv: {
      workingRoot: repository,
      pinned: ["env/.env"],
      indexed: ["env/.env", "env/.env.development"],
      links: {},
    },
  };
  const envDir = await envDirectory(working, fixture.parent);
  await fixture.write(
    "vite.config.mjs",
    `import { loadEnv } from "vite";
     const envDir = ${JSON.stringify(envDir)};
     const { VITE_TRACKED, VITE_STAGED = "absent", VITE_LOCAL } =
       loadEnv("development", envDir);
     export default { envDir, define: { __CONFIG__:
       JSON.stringify([VITE_TRACKED, VITE_STAGED, VITE_LOCAL].join(",")) } };`,
  );
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage(
      `__CONFIG__ + "|" + [import.meta.env.VITE_TRACKED,
        import.meta.env.VITE_STAGED ?? "absent",
        import.meta.env.VITE_LOCAL].join(",")`,
    ),
  );
  const bundle = await fixture.compile();
  const { html } = await fixture.render(bundle);
  await fixture.sidecar.call("shutdown");
  const inputs = (bundle.compiled.vite?.envInputs ?? [])
    .map(({ name, file, working }) => ({ name, file, working }))
    .sort((left, right) => (left.name < right.name ? -1 : 1));
  return { html, inputs, root: await fs.realpath(fixture.root), env };
}

for (const [scenario, envDirectory] of [
  [
    "an absolute envDir in the checkout",
    async (working: string) => path.join(working, "env"),
  ],
  [
    "an envDir link from outside into the checkout",
    async (working: string, parent: string) => {
      const directory = path.join(parent, "shared-env");
      await link(path.join(working, "env"), directory);
      return directory;
    },
  ],
] as const) {
  test(`Vite base applies the base env rules to ${scenario}`, async (context) => {
    const { html, inputs, root, env } = await absoluteEnvDirectory(
      context,
      envDirectory,
    );
    assert.equal(
      html,
      "<html><head></head><body>base,absent,ignored|base,absent,ignored</body></html>",
    );
    assert.deepEqual(inputs, [
      { name: "env/.env", file: path.join(root, "env/.env"), working: false },
      { name: "env/.env.development", file: null, working: false },
      {
        name: "env/.env.development.local",
        file: env(".env.development.local"),
        working: true,
      },
      { name: "env/.env.local", file: env(".env.local"), working: true },
    ]);
  });
}
