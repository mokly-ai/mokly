import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { ReadStorybookReply } from "../packages/mokly/src/generated/sidecar/ReadStorybookReply.js";
import type { ViteCssResult } from "../packages/mokly/src/generated/sidecar/ViteCssResult.js";
import { storyIds } from "../packages/mokly/src/sidecar/story-ids.js";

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

test("Next.js Storybook repairs the Tailwind PostCSS config in memory and tracks its inputs", async (context) => {
  const config = "packages/ui/postcss/postcss.config.mjs";
  const options = "packages/ui/postcss/postcss-options.mjs";
  const stylesheet = "packages/ui/specs/theme.css";
  const source = `import options from './postcss-options.mjs';
export default { ...options, plugins: ["@tailwindcss/postcss"] };
`;
  const optionsSource = "export default { map: false };\n";
  const fixture = await storySidecar(context, {
    [`${folder}/main.ts`]: storyMain("next", "@storybook/nextjs-vite"),
    "packages/ui/vite.config.mjs": `import { fileURLToPath } from 'node:url';
      export default { css: { postcss: fileURLToPath(new URL('./postcss', import.meta.url)) } };`,
    [config]: source,
    [options]: optionsSource,
    [stylesheet]: `@theme { --color-mokly: #123456; }
@source inline("text-mokly");
@tailwind utilities;`,
  });
  await privateModules(fixture.root);
  const before = await viteFiles(fixture.root);
  const transform = () =>
    fixture.worker.sidecar.call<ViteCssResult>("transformViteCss", {
      setup: fixture.params,
      storybookFolder: folder,
      stylesheet,
      file: path.join(fixture.root, stylesheet),
    });

  assert.match((await transform()).text, /\.text-mokly\s*\{/);
  const first = await fixture.compile();
  for (const [file, text] of [
    [config, source],
    [options, optionsSource],
  ] as const) {
    assert.equal(
      await fs.readFile(path.join(fixture.root, file), "utf8"),
      text,
    );
    assert.equal(
      first.compiled.metadataInputs[file],
      createHash("sha256").update(text).digest("hex"),
      file,
    );
  }
  assert.deepEqual(await viteFiles(fixture.root), before);
  const edited = source + "// PostCSS setup edit\n";
  await fixture.write(config, edited);
  await assert.rejects(fixture.compile(), { code: "fresh-worker-required" });
  await fixture.worker.replaceWorker();
  assert.match((await transform()).text, /\.text-mokly\s*\{/);
  const second = await fixture.compile();
  assert.equal(
    second.compiled.metadataInputs[config],
    createHash("sha256").update(edited).digest("hex"),
  );
  assert.equal(
    await fs.readFile(path.join(fixture.root, config), "utf8"),
    edited,
  );
  assert.deepEqual(await viteFiles(fixture.root), before);

  const unmatched = source.replace(
    '"@tailwindcss/postcss"',
    "'@tailwindcss/postcss'",
  );
  await fixture.write(config, unmatched);
  await fixture.worker.replaceWorker();
  await assert.rejects(transform(), {
    code: "bundle-failed",
    message: /Invalid PostCSS Plugin found at: plugins\[0\]/,
  });
  assert.equal(
    await fs.readFile(path.join(fixture.root, config), "utf8"),
    unmatched,
  );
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
  assert.equal(reply.entries.length, 1);
  const [entry] = reply.entries;
  assert.ok(entry);
  const { matchSource, matchFlags, ...selection } = entry;
  assert.deepEqual(selection, {
    directory: "./specs",
    files: "*.stories.tsx",
    titlePrefix: "",
  });
  assert.equal(
    new RegExp(matchSource, matchFlags).test("./specs/card.stories.tsx"),
    true,
  );
  await sidecar.call("shutdown");

  assert.deepEqual(await viteFiles(cwd), []);
  assert.deepEqual(await viteFiles(root), before);
});

test("indexing a published story ID leaves the Storybook cache directory empty", async (context) => {
  const cache = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-story-ids-"));
  context.after(() => fs.rm(cache, { recursive: true, force: true }));
  const previous = process.env.CACHE_DIR;
  context.after(() => {
    if (previous === undefined) delete process.env.CACHE_DIR;
    else process.env.CACHE_DIR = previous;
  });
  process.env.CACHE_DIR = cache;

  const ids = storyIds(
    createRequire(import.meta.url),
    {
      path: "specs/card.stories.tsx",
      source: "export default {}; export const Primary = {};",
    },
    {
      entries: [
        {
          directory: "./specs",
          files: "*.stories.tsx",
          titlePrefix: "Examples",
          matchSource: "^\\./specs/.*\\.stories\\.tsx$",
          matchFlags: "",
        },
      ],
      observedInputs: {},
    },
  );

  assert.deepEqual([...ids], [["Primary", "examples-card--primary"]]);
  assert.deepEqual(await fs.readdir(cache), []);
});
