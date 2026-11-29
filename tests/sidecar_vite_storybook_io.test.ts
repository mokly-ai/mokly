import assert from "node:assert/strict";
import { once } from "node:events";
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { ReadStorybookReply } from "../packages/mokly/src/generated/sidecar/ReadStorybookReply.js";

import {
  mockPreview,
  preview,
  realModule,
  realSession,
} from "./fixtures/storybook_mocks.js";
import {
  folder,
  renderStory,
  story,
  storyMain,
  storyProject,
  storySidecar,
  storySource,
} from "./fixtures/storybook_vite.js";
import { viteFiles } from "./fixtures/vite/support.js";
import { consumer } from "./helpers/mokly_serve.js";
import { bundleParams, startSidecar } from "./helpers/sidecar.js";

test("Storybook compiles and renders a mock without file writes or telemetry requests", async (context) => {
  let requests = 0;
  const endpoint = createServer((_request, response) => {
    requests += 1;
    response.writeHead(204).end();
  });
  context.after(() => {
    endpoint.close();
    endpoint.closeAllConnections();
  });
  endpoint.listen(0, "127.0.0.1");
  await once(endpoint, "listening");
  const address = endpoint.address();
  assert.ok(address && typeof address !== "string");
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    STORYBOOK_DISABLE_TELEMETRY: "false",
    STORYBOOK_TELEMETRY_URL: `http://127.0.0.1:${address.port}/`,
  };
  const selection =
    "[process.env.CACHE_DIR, process.env.STORYBOOK_DISABLE_TELEMETRY]";
  const inherited = JSON.stringify([
    env.CACHE_DIR,
    env.STORYBOOK_DISABLE_TELEMETRY,
  ]);
  const root = await storyProject(context, {
    [`${folder}/main.ts`]: `import { telemetry } from 'storybook/internal/telemetry';
    export default {
      framework: '@storybook/react-vite',
      core: { disableTelemetry: false },
      async viteFinal(config) {
        await telemetry('fixture-preset', {}, { force: true, notify: false, stripMetadata: true });
        return { ...config, define: { ...config.define,
          __FIXTURE_PRESET_ENV__: JSON.stringify(JSON.stringify(${selection})) } };
      },
    };`,
    [preview]: mockPreview("sb.mock(import('../session.ts'));"),
    [realModule]: realSession,
    [story]: storySource(
      `[String(session()), __FIXTURE_PRESET_ENV__ === ${JSON.stringify(inherited)},
        JSON.stringify(${selection}) === ${JSON.stringify(inherited)}].join('|')`,
      "import { session } from '../session';",
    ),
  });
  await privateModules(root);
  const before = await viteFiles(root);
  const sidecar = startSidecar(context, root, env);

  await sidecar.call("hello");
  const result = await sidecar.call<BundleResult>(
    "bundle",
    bundleParams({
      sourceRoot: root,
      vite: true,
      entryFiles: [],
      renderer: null,
      storiesFiles: [story],
      storybookFolders: { [story]: folder },
    }),
  );
  assert.equal(
    await renderStory(sidecar, result),
    "<output>undefined|true|true</output>",
  );
  await sidecar.call("shutdown");

  assert.equal(requests, 0, "telemetry requests");
  assert.deepEqual(await viteFiles(root), before);
});

test("the Next.js Storybook preset leaves the PostCSS config file untouched", async (context) => {
  const config = "packages/ui/postcss.config.mjs";
  const source = 'export default { plugins: ["@tailwindcss/postcss"] };\n';
  const fixture = await storySidecar(context, {
    [`${folder}/main.ts`]: storyMain("next", "@storybook/nextjs-vite"),
    "packages/ui/vite.config.mjs":
      "export default { css: { postcss: { plugins: [] } } };",
    [config]: source,
  });
  await privateModules(fixture.root);
  const before = await viteFiles(fixture.root);
  const result = await fixture.compile();
  assert.equal(
    await renderStory(fixture.worker.sidecar, result),
    "<output>next:DEVELOPMENT</output>",
  );
  assert.equal(
    await fs.readFile(path.join(fixture.root, config), "utf8"),
    source,
  );
  await fixture.worker.sidecar.call("shutdown");
  assert.deepEqual(await viteFiles(fixture.root), before);
});

async function privateModules(root: string): Promise<void> {
  const modules = path.join(root, "node_modules");
  await fs.unlink(modules);
  await fs.mkdir(modules);
}

test("reading Storybook main leaves the fixture and a package-free working directory untouched", async (context) => {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-storybook-cwd-"));
  context.after(() => fs.rm(cwd, { recursive: true, force: true }));
  for (let directory = cwd; ; directory = path.dirname(directory)) {
    const manifest = path.join(directory, "package.json");
    assert.equal(existsSync(manifest), false, manifest);
    if (path.dirname(directory) === directory) break;
  }
  const root = await consumer(context, {
    ".storybook/main.mjs":
      "export default { stories: ['../specs/*.stories.tsx'] };",
    "specs/card.stories.tsx": storySource(),
  });
  await privateModules(root);
  const before = await viteFiles(root);
  const sidecar = startSidecar(context, cwd, {
    ...process.env,
    CACHE_DIR: undefined,
  });
  await sidecar.call("hello");
  const reply = await sidecar.call<ReadStorybookReply>("readStorybook", {
    sourceRoot: root,
    configurationDirectory: ".",
    folder: ".storybook",
    repositoryRoots: [],
    moduleResolution: bundleParams().moduleResolution,
  });
  assert.ok("entries" in reply, JSON.stringify(reply));
  assert.deepEqual(reply.entries, [
    { directory: "./specs", files: "*.stories.tsx" },
  ]);
  await sidecar.call("shutdown");

  assert.deepEqual(await viteFiles(cwd), []);
  assert.deepEqual(await viteFiles(root), before);
});
