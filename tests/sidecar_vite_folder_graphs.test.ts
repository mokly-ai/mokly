import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { RenderResult } from "../packages/mokly/src/generated/sidecar/RenderResult.js";

import {
  app,
  appStory,
  central,
  folderGraphFiles,
  folderGraphSidecar,
  loose,
  renderGraphStory,
  shared,
  uiStory,
} from "./fixtures/storybook_folder_graphs.js";
import { mockPreview } from "./fixtures/storybook_mocks.js";
import { storySource } from "./fixtures/storybook_vite.js";
import { viteFixtureWorker } from "./fixtures/vite/support.js";
import { installBindings } from "./helpers/sidecar.js";
import { write } from "./helpers/static_changes.js";

test("uses each folder's compile, mocks and preview setup for its stories, including on replay", async (context) => {
  const files = folderGraphFiles();
  const preview = `${central}/preview.ts` as const;
  const fixture = await folderGraphSidecar(context, {
    [preview]: `${files[preview]}\nimport { sb } from 'storybook/test';
      sb.mock(import('../../../../shared/extra.ts'));`,
    "shared/extra.ts": `export const extra = () => 'real extra';`,
    "shared/__mocks__/extra.ts": `export const extra = () => 'central mock';`,
    [loose]: `import { extra } from '../shared/extra';\n${files[loose].replace("{label()}", "{label() + '|' + extra()}")}`,
  });
  const bundle = fixture.compile();
  await assert.doesNotReject(bundle);
  const { generation, compiled, modules } = await bundle;
  const exercise = async (sidecar: typeof fixture.worker.sidecar) => {
    await sidecar.call("cssModules", { generation, classMaps: {} });
    await installBindings(sidecar, generation);
    assert.equal(
      await renderGraphStory(sidecar, generation, appStory),
      "<output>app|app plugin|app env|app-preset|app mock|1|initial|setup:app</output>",
    );
    assert.equal(
      await renderGraphStory(sidecar, generation, uiStory),
      "<output>central|central plugin|central env|central-preset|real|1|initial|setup:app,cleanup:app,setup:central</output>",
    );
    assert.equal(
      await renderGraphStory(sidecar, generation, appStory),
      "<output>app|app plugin|app env|app-preset|app mock|1|initial|setup:app,cleanup:app,setup:central,cleanup:central,setup:app</output>",
    );
    const screen = await sidecar.call<RenderResult>("renderScreen", {
      generation,
      handle: `${loose}#default`,
      props: {},
      viewport: "mobile",
      colorScheme: "light",
      entry: { path: "loose", title: "Loose" },
    });
    assert.equal(
      screen.html,
      "<output>central|central plugin|central env|central-preset|real|1|initial|central mock</output>",
    );
  };
  await exercise(fixture.worker.sidecar);
  assert.deepEqual(
    compiled.vite?.folderGraphs?.map((graph) => ({
      folder: graph.folder,
      imports: graph.moduleGraph.find(({ path }) => path === shared)?.imports,
    })),
    [
      {
        folder: central,
        imports: [
          `${central}/plugin.ts`,
          `${central}/selection.ts`,
          "shared/mocked.ts",
        ],
      },
      {
        folder: app,
        imports: [
          `${app}/plugin.ts`,
          `${app}/selection.ts`,
          "shared/mocked.ts",
        ],
      },
    ],
  );
  await fixture.worker.sidecar.call("shutdown");
  await fs.rm(path.join(fixture.root, "packages/app"), { recursive: true });
  await fs.rm(path.join(fixture.root, "shared"), { recursive: true });
  const replay = await viteFixtureWorker(context, fixture.root);
  await replay.sidecar.call("restoreGeneration", {
    generation,
    compiled,
    modules,
    params: fixture.params,
  });
  await exercise(replay.sidecar);
  assert.deepEqual(replay.sidecar.operations, []);
});

test("each optional setup runs once and receives a watched change from the other graph", async (context) => {
  const config = "mokly.vite.ts";
  const fixture = await folderGraphSidecar(context, {
    [config]: `import { defineMoklyVite } from '@mokly/mokly/vite';
      export default defineMoklyVite(({ storybookFolder, storybook }) => {
        (globalThis.fixtureSetups ??= []).push(storybookFolder.split('/packages/')[1]);
        return storybook();
      });`,
    [uiStory]: storySource(`globalThis.fixtureSetups.join(',') + '|' +
      (globalThis.fixtureWatch ?? []).join(',') + '|' + (process.env.MOKLY_FIXTURE_PRESET_SCOPE ?? 'restored')`),
  });
  const params = {
    ...fixture.params,
    viteInputs: { ...fixture.params.viteInputs!, config },
  };
  const sidecar = fixture.worker.sidecar;
  const read = async () => {
    const { generation } = await fixture.compile(params);
    await sidecar.call("cssModules", { generation, classMaps: {} });
    await installBindings(sidecar, generation);
    return renderGraphStory(sidecar, generation, uiStory);
  };
  assert.equal(
    await read(),
    "<output>app/config/.storybook,app/.storybook||restored</output>",
  );
  await write(
    fixture.root,
    `${app}/plugin.ts`,
    'export default "edited app plugin";',
  );
  assert.equal(
    await read(),
    "<output>app/config/.storybook,app/.storybook|central,app|restored</output>",
  );
});

test("clearAllMocks in one graph clears a spy made in the other graph", async (context) => {
  const fixture = await folderGraphSidecar(context, {
    [`${app}/preview.ts`]: mockPreview(
      "sb.mock(import('../../../shared/app-spy.ts'), { spy: true });",
    ),
    [`${central}/preview.ts`]: mockPreview(
      "sb.mock(import('../../../../shared/ui-spy.ts'), { spy: true });",
    ),
    "shared/app-spy.ts": `export const spy = () => 'app';`,
    "shared/ui-spy.ts": `export const spy = () => 'ui';`,
    [appStory]: storySource(
      `(globalThis.fixtureAppSpy = spy, spy() + '|' + spy.mock.calls.length)`,
      `import { spy } from '../../../shared/app-spy';`,
    ),
    [uiStory]: storySource(
      `(() => { const value = spy(); clearAllMocks(); return [value, spy.mock.calls.length, globalThis.fixtureAppSpy.mock.calls.length].join('|'); })()`,
      `import { spy } from '../../../shared/ui-spy'; import { clearAllMocks } from 'storybook/test';`,
    ),
  });
  const { generation } = await fixture.compile();
  const sidecar = fixture.worker.sidecar;
  await sidecar.call("cssModules", { generation, classMaps: {} });
  await installBindings(sidecar, generation);
  assert.equal(
    await renderGraphStory(sidecar, generation, appStory),
    "<output>app|1</output>",
  );
  assert.equal(
    await renderGraphStory(sidecar, generation, uiStory),
    "<output>ui|0|0</output>",
  );
});
