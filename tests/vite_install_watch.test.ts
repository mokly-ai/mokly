import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { serialize } from "node:v8";
import { gzipSync } from "node:zlib";

import { withSetupWatch } from "./fixtures/vite_setup_watch.js";
import { component } from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";

const inner = "node_modules/inner/index.js";
const version = (value: string) => `exports.version = "${value}";`;

/** An app whose page shows a text that only the package `outer` loads. */
async function app(context: TestContext) {
  const root = await consumer(context, {
    "app/mokly.config.json": JSON.stringify({
      compiler: "vite",
      repoRoot: "..",
      roots: [{ dir: "src" }],
    }),
    "app/package.json": '{"private":true}',
    "app/src/card.mockup.tsx": component(
      'import { version } from "outer";',
      "<p>{version}</p>",
    ),
    "app/node_modules/outer/package.json":
      '{"name":"outer","version":"1.0.0","main":"index.js"}',
    "app/node_modules/outer/index.js":
      'exports.version = require("inner").version;',
    "app/node_modules/inner/package.json":
      '{"name":"inner","version":"1.0.0","main":"index.js"}',
    [`app/${inner}`]: version("first"),
  });
  return path.join(root, "app");
}

test("Serve shows a transitive package after an install of each package manager", async (context) => {
  const root = await app(context);
  await withSetupWatch(context, root, async ({ publish, read, write }) => {
    const card = () => read("card/index.mobile.html");
    assert.match(await card(), /<p>first<\/p>/);
    const install = async (value: string, file: string, state: string) => {
      await publish(async () => {
        await write(inner, version(value));
        await write(file, state);
      });
      assert.match(await card(), new RegExp(`<p>${value}</p>`), file);
    };
    await install("npm", "node_modules/.package-lock.json", '{"packages":{}}');
    await install("again", "node_modules/.package-lock.json", "{}");
    await install("pnpm", "node_modules/.pnpm/lock.yaml", "packages: {}");
    await install("classic", "node_modules/.yarn-integrity", "{}");
    await install("berry", "node_modules/.yarn-state.yml", "inner: 1");
    await publish(async () => {
      await write(inner, version("script"));
      await fs.mkdir(path.join(root, ".yarn"));
      await fs.writeFile(
        path.join(root, ".yarn/install-state.gz"),
        gzipSync(serialize({ storedBuildState: new Map([["inner", ""]]) })),
      );
    });
    assert.match(await card(), /<p>script<\/p>/);
  });
});
