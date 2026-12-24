import assert from "node:assert/strict";
import { once } from "node:events";
import fs from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import test from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { PageResult } from "../packages/mokly/src/generated/sidecar/PageResult.js";
import type { ViteCssResult } from "../packages/mokly/src/generated/sidecar/ViteCssResult.js";

import {
  app,
  appStory,
  central,
  folderGraphSidecar,
  renderGraphStory,
  uiStory,
} from "./fixtures/storybook_folder_graphs.js";
import {
  folder,
  renderStory,
  story,
  storyMain,
  storyProject,
  storySidecar,
  storySource,
} from "./fixtures/storybook_vite.js";
import {
  bundleParams,
  installBindings,
  startSidecar,
} from "./helpers/sidecar.js";

const paramsFor = (sourceRoot: string) =>
  bundleParams({
    sourceRoot,
    vite: true,
    entryFiles: [],
    parts: [{ storybook: folder }],
    storiesFiles: [story],
  });

test("import, require and createRequire use the same disabled Storybook telemetry module", async (context) => {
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

  const telemetry = "storybook/internal/telemetry";
  const force = `{}, { force: true, notify: false, stripMetadata: true }`;
  const root = await storyProject(context, {
    [`${folder}/main.ts`]: `import { createRequire } from 'node:module';
      import { telemetry, setTelemetryEnabled, getSessionId } from '${telemetry}';
      const required = createRequire(import.meta.url)('${telemetry}');
      export default {
        framework: '@storybook/react-vite',
        presets: [new URL('./telemetry.cjs', import.meta.url).pathname],
        async viteFinal(config) {
          await telemetry('fixture-import', ${force});
          await required.telemetry('fixture-create-require', ${force});
          return { ...config, define: { ...config.define,
            __TELEMETRY_SHARED__: JSON.stringify(telemetry === required.telemetry &&
              setTelemetryEnabled === required.setTelemetryEnabled &&
              getSessionId === required.getSessionId &&
              telemetry === globalThis.fixtureRequireTelemetry) } };
        },
      };`,
    [`${folder}/telemetry.cjs`]: `const { telemetry, setTelemetryEnabled } = require('${telemetry}');
      module.exports = { async viteFinal(config) {
        setTelemetryEnabled(true);
        await telemetry('fixture-require', ${force});
        globalThis.fixtureRequireTelemetry = telemetry;
        return config;
      } };`,
    [story]: storySource("String(__TELEMETRY_SHARED__)"),
  });
  const sidecar = startSidecar(context, root, {
    ...process.env,
    STORYBOOK_DISABLE_TELEMETRY: "false",
    STORYBOOK_TELEMETRY_URL: `http://127.0.0.1:${address.port}/`,
  });
  await sidecar.call("hello");
  const result = await sidecar.call<BundleResult>("bundle", paramsFor(root));
  const output = await renderStory(sidecar, result);
  await sidecar.call("shutdown");
  assert.equal(requests, 0, "telemetry requests");
  assert.equal(output, "<output>true</output>");
});

test("a nested Next.js preset repairs PostCSS in memory", async (context) => {
  const framework = "packages/ui/node_modules/fixture-next-framework";
  const config = "packages/ui/postcss.config.mjs";
  const stylesheet = "packages/ui/specs/theme.css";
  const original = 'export default { plugins: ["@tailwindcss/postcss"] };\n';
  const fixture = await storySidecar(context, {
    [`${folder}/main.ts`]: storyMain("nested", "fixture-next-framework"),
    [`${framework}/package.json`]:
      '{"name":"fixture-next-framework","exports":{"./preset":"./preset.cjs"}}',
    [`${framework}/preset.cjs`]: `module.exports = { presets: [require.resolve('@storybook/nextjs-vite/preset')] };`,
    [config]: original,
    [stylesheet]:
      '@theme { --color-mokly: #123456; }\n@source inline("text-mokly");\n@tailwind utilities;',
  });
  try {
    const { text } = await fixture.worker.sidecar.call<ViteCssResult>(
      "transformViteCss",
      {
        setup: fixture.params,
        owner: { kind: "graph", name: folder },
        stylesheet,
        file: path.join(fixture.root, stylesheet),
      },
    );
    assert.match(text, /\.text-mokly\s*\{/);
  } finally {
    assert.equal(
      await fs.readFile(path.join(fixture.root, config), "utf8"),
      original,
    );
  }
});

test("the common env preset keeps framework addon values, including a folder dotenv override", async (context) => {
  const framework = "packages/ui/node_modules/fixture-env-framework";
  const fixture = await storySidecar(context, {
    [`${folder}/main.ts`]: storyMain("env", "fixture-env-framework"),
    [`${framework}/package.json`]:
      '{"name":"fixture-env-framework","type":"module","exports":{"./preset":"./preset.mjs"}}',
    [`${framework}/preset.mjs`]: `export { core } from '@storybook/react-vite/preset';
      export const addons = [new URL('./addon.mjs', import.meta.url).pathname];`,
    [`${framework}/addon.mjs`]: `export const env = (values) => ({
      ...values, STORYBOOK_MOKLY_OVERRIDE: 'addon', STORYBOOK_MOKLY_NEW: 'new',
    });`,
    ".env": "STORYBOOK_MOKLY_FOREIGN=root\n",
    "packages/ui/.env":
      "STORYBOOK_MOKLY_OVERRIDE=folder\nSTORYBOOK_MOKLY_LOCAL=local\n",
    [story]:
      storySource(`[import.meta.env.STORYBOOK_MOKLY_OVERRIDE, import.meta.env.STORYBOOK_MOKLY_NEW,
      import.meta.env.STORYBOOK_MOKLY_LOCAL, String(import.meta.env.STORYBOOK_MOKLY_FOREIGN)].join('|')`),
  });
  const result = await fixture.compile();
  assert.equal(
    await renderStory(fixture.worker.sidecar, result),
    "<output>addon|new|local|undefined</output>",
  );
});

test("Vite keeps the Node environment through transforms, evaluation and rendering after restore", async (context) => {
  const liveMode = "String(process.env[['NODE', 'ENV'].join('_')])";
  const page = "mode.mockup.ts";
  const root = await storyProject(context, {
    [`${folder}/main.ts`]: `const mode = process.env.NODE_ENV;
      export default { framework: '@storybook/nextjs-vite',
        viteFinal: (config) => ({ ...config,
          define: { ...config.define, __MAIN_MODE__: JSON.stringify(String(mode)) },
          plugins: [...config.plugins, { name: 'fixture-node-mode', transform(code, id) {
            if (id.endsWith('.stories.tsx'))
              return code.replaceAll('__TRANSFORM_MODE__', JSON.stringify(String(process.env.NODE_ENV)));
          } }],
        }) };`,
    "next.config.mjs": `export default (phase) => ({ env: { MOKLY_NEXT_PHASE: phase } });`,
    [story]: storySource(
      `[__MAIN_MODE__, process.env.MOKLY_NEXT_PHASE, import.meta.env.MODE,
        __TRANSFORM_MODE__, evaluationMode, ${liveMode}].join('|')`,
      `const evaluationMode = ${liveMode};`,
    ),
    [page]: `import { definePage } from '@mokly/mokly';
      export default definePage({ title: 'Mode', description: '',
        render: () => '<p>' + ${liveMode} + '</p>' });`,
  });
  const params = paramsFor(root);
  for (const [NODE_ENV, phase] of [
    [undefined, "phase-development-server"],
    ["test", "phase-test"],
  ]) {
    const env = { ...process.env, NODE_ENV };
    const sidecar = startSidecar(context, root, env);
    await sidecar.call("hello");
    const result = await sidecar.call<BundleResult>("bundle", params);
    const fresh = await renderStory(sidecar, result);
    await sidecar.call("shutdown");

    const restored = startSidecar(context, root, env);
    await restored.call("hello");
    const { generation, compiled, modules } = result;
    await restored.call("restoreGeneration", {
      generation,
      params,
      compiled,
      modules,
    });
    const replayed = await renderStory(restored, result);
    const esbuild = await restored.call<BundleResult>("bundle", {
      ...params,
      vite: false,
      entryFiles: [page],
      storiesFiles: [],
    });
    await installBindings(restored, esbuild.generation);
    const plain = await restored.call<PageResult>("renderPage", {
      generation: esbuild.generation,
      handle: `${page}#default`,
    });
    await restored.call("shutdown");

    const mode = NODE_ENV ?? "development";
    const expected = `<output>${mode}|${phase}|development|${mode}|${mode}|${mode}</output>`;
    assert.deepEqual(
      { fresh, restored: replayed, esbuild: plain.html },
      {
        fresh: expected,
        restored: expected,
        esbuild: `<p>${NODE_ENV}</p>`,
      },
    );
  }
});

test("Next.js defines each folder's dotenv values and restores the process environment before other hooks", async (context) => {
  const nextConfig = `export default () => ({ env: { MOKLY_NEXT_CONFIG: process.env.NEXT_PUBLIC_MOKLY_LABEL } });`;
  const main = `import { createRequire } from 'node:module';
  const label = () => String(process.env.NEXT_PUBLIC_MOKLY_LABEL);
  export default {
    framework: { name: '@storybook/nextjs-vite', options: { nextConfigPath: new URL('../next.config.mjs', import.meta.url).pathname } },
    viteFinal(config) { return { ...config, plugins: [...config.plugins, {
      name: 'fixture-restored-env', config() {
        const restored = label();
        createRequire(import.meta.url)('@next/env').resetEnv();
        return { define: { __NEXT_ENV_RESTORED__: JSON.stringify(restored + ':' + label()) } };
      },
    }] }; },
  };`;
  const source =
    storySource(`[process.env.MOKLY_NEXT_CONFIG, process.env.NEXT_PUBLIC_MOKLY_LABEL,
    String(process.env.NEXT_PUBLIC_MOKLY_FIRST), __NEXT_ENV_RESTORED__, String(process.env[['NEXT_PUBLIC', 'MOKLY_LABEL'].join('_')])].join('|')`);
  const fixture = await folderGraphSidecar(context, {
    "packages/app/.env": "NEXT_PUBLIC_MOKLY_LABEL=app\n",
    "packages/app/config/.env":
      "NEXT_PUBLIC_MOKLY_LABEL=central\nNEXT_PUBLIC_MOKLY_FIRST=first\n",
    "packages/app/next.config.mjs": nextConfig,
    "packages/app/config/next.config.mjs": nextConfig,
    [`${app}/main.ts`]: main,
    [`${central}/main.ts`]: main,
    [appStory]: source,
    [uiStory]: source,
  });
  const { generation } = await fixture.compile({
    ...fixture.params,
    entryFiles: [],
  });
  const sidecar = fixture.worker.sidecar;
  await sidecar.call("cssModules", { generation, classMaps: {} });
  await installBindings(sidecar, generation);
  assert.equal(
    await renderGraphStory(sidecar, generation, uiStory),
    "<output>central|central|first|undefined:undefined|undefined</output>",
  );
  assert.equal(
    await renderGraphStory(sidecar, generation, appStory),
    "<output>app|app|undefined|undefined:undefined|undefined</output>",
  );
});

test("a relative builder viteConfigPath uses the Storybook working directory", async (context) => {
  const config = "custom-vite.mjs";
  const fixture = await storySidecar(context, {
    [`${folder}/main.ts`]: `export default { framework: { name: '@storybook/react-vite', options: {
      builder: { viteConfigPath: './${config}' },
    } } };`,
    [config]: `export default { define: { __CONFIG__: '"checkout"' } };`,
    [`packages/ui/${config}`]: `export default { define: { __CONFIG__: '"folder"' } };`,
    [story]: storySource("__CONFIG__"),
  });
  const result = await fixture.compile();
  assert.equal(
    await renderStory(fixture.worker.sidecar, result),
    "<output>folder</output>",
  );
});
