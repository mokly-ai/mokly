import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { link, write } from "./helpers/native_resolution.js";

interface Scenario {
  title: string;
  /** Create the absolute `envDir`, which enters the working checkout. */
  envDirectory(working: string, parent: string): Promise<string>;
  /** The repository directory that `envDir` names, and the links of the base. */
  name?: string;
  links?: Record<string, string>;
}

async function absoluteEnvDirectory(
  context: TestContext,
  { envDirectory, links = {} }: Scenario,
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
      links,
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

const scenarios: Scenario[] = [
  {
    title: "an absolute envDir in the checkout",
    envDirectory: async (working) => path.join(working, "env"),
  },
  {
    title: "an envDir link from outside into the checkout",
    async envDirectory(working, parent) {
      await link(path.join(working, "env"), path.join(parent, "shared-env"));
      return path.join(parent, "shared-env");
    },
  },
  {
    title:
      "a relative envDir link that leaves another link before the checkout",
    async envDirectory(working, parent) {
      await fs.mkdir(path.join(parent, "actual/nested"), { recursive: true });
      await link(path.join(parent, "actual/nested"), path.join(parent, "nest"));
      await link(working, path.join(parent, "actual/checkout"));
      await fs.symlink(
        "nest/../checkout/env",
        path.join(parent, "shared-env"),
        "dir",
      );
      return path.join(parent, "shared-env");
    },
  },
  {
    title: "an outside envDir link to a directory that only the base links",
    async envDirectory(working, parent) {
      await link(
        path.join(working, "settings"),
        path.join(parent, "shared-env"),
      );
      return path.join(parent, "shared-env");
    },
    name: "settings",
    links: { settings: "env" },
  },
  {
    title: "an envDir link of a workspace package in node_modules",
    async envDirectory(working) {
      await fs.unlink(path.join(working, "node_modules"));
      const directory = path.join(working, "node_modules/env-package");
      await link(path.join(working, "env"), directory);
      return directory;
    },
  },
];

for (const scenario of scenarios) {
  test(`Vite base applies the base env rules to ${scenario.title}`, async (context) => {
    const { html, inputs, root, env } = await absoluteEnvDirectory(
      context,
      scenario,
    );
    const { name = "env" } = scenario;
    assert.equal(
      html,
      "<html><head></head><body>base,absent,ignored|base,absent,ignored</body></html>",
    );
    assert.deepEqual(inputs, [
      {
        name: `${name}/.env`,
        file: path.join(root, "env/.env"),
        working: false,
      },
      { name: `${name}/.env.development`, file: null, working: false },
      {
        name: `${name}/.env.development.local`,
        file: env(".env.development.local"),
        working: true,
      },
      { name: `${name}/.env.local`, file: env(".env.local"), working: true },
    ]);
  });
}
