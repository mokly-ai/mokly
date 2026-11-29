import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import {
  app,
  appStory,
  folderGraphFiles,
  shared,
  sharedSource,
  uiStory,
} from "./fixtures/storybook_folder_graphs.js";
import { mockPreview } from "./fixtures/storybook_mocks.js";
import { storyMain } from "./fixtures/storybook_vite.js";
import { completed, consumer, serve } from "./helpers/mokly_serve.js";
import { build, git, write } from "./helpers/static_changes.js";

test("Serve selects the first default Storybook setup when its folder is added", async (context) => {
  const source = "specs/home.mockup.tsx";
  const root = await consumer(context, {
    "mokly.config.json": '{"vite":true,"roots":[{"dir":"specs"}]}',
    [source]: `import React from 'react'; import { defineScreen } from '@mokly/mokly';
      export default defineScreen({ title: 'Home', description: '', relatedDocs: [],
        render: () => <output>__STORYBOOK_SETUP__</output> });`,
  });
  const running = await serve(context, root, process.env, [], true);
  const url = await running.ready();
  const read = async () =>
    (
      await fetch(`${url}/static/mokly-generated/home/index.mobile.html`, {
        signal: running.signal,
      })
    ).text();
  const initial = await completed(url, running.signal, "home");
  assert.match(await read(), /<output>__STORYBOOK_SETUP__<\/output>/);
  const staged = ".context/first-storybook";
  await write(root, `${staged}/main.ts`, storyMain("added"));
  await fs.rename(path.join(root, staged), path.join(root, ".storybook"));
  await completed(url, running.signal, "home", fetch, {
    afterRevision: initial.index.revision,
  });
  assert.match(await read(), /<output>added:DEVELOPMENT<\/output>/);
  await running.close();
});

test("Serve renders a screen again when its preview changes a spy to an automock", async (context) => {
  const { "shared/__mocks__/mocked.ts": _manual, ...files } =
    folderGraphFiles();
  const preview = `${app}/preview.ts`;
  const root = await consumer(context, {
    ...files,
    [preview]: mockPreview(
      "sb.mock(import('../../../shared/mocked.ts'), { spy: true });",
    ),
    "packages/app/specs/mock-mode.mockup.tsx": `import React from 'react';
      import { defineScreen } from '@mokly/mokly';
      import { value } from '../../../shared/mocked';
      export default defineScreen({ title: 'Mock mode', description: '', relatedDocs: [],
        render: () => <output>{String(value())}</output> });`,
  });
  const running = await serve(context, root, process.env, [], true);
  const url = await running.ready();
  const read = async () =>
    (
      await fetch(`${url}/static/mokly-generated/mock-mode/index.mobile.html`, {
        signal: running.signal,
      })
    ).text();
  const initial = await completed(url, running.signal, "mock-mode");
  assert.match(await read(), /<output>real<\/output>/);
  await write(
    root,
    preview,
    mockPreview("sb.mock(import('../../../shared/mocked.ts'));"),
  );
  await completed(url, running.signal, "mock-mode", fetch, {
    afterRevision: initial.index.revision,
  });
  assert.match(await read(), /<output>undefined<\/output>/);
  await running.close();
});

test("Serve applies one shared input edit to both Storybook folder graphs", async (context) => {
  const root = await consumer(context, folderGraphFiles());
  const running = await serve(context, root, process.env, [], true);
  const url = await running.ready();
  const read = async (entry: string) =>
    (
      await fetch(`${url}/static/mokly-generated/${entry}/index.mobile.html`, {
        signal: running.signal,
      })
    ).text();
  const initial = await completed(url, running.signal, "app");
  assert.match(
    await read("app"),
    /app\|app plugin\|app env\|app-preset\|app mock\|\d+\|initial/,
  );
  assert.match(
    await read("ui"),
    /central\|central plugin\|central env\|central-preset\|real\|\d+\|initial/,
  );
  assert.match(
    await read("loose"),
    /central\|central plugin\|central env\|central-preset\|real\|\d+\|initial/,
  );
  await write(root, shared, sharedSource("edited"));
  await completed(url, running.signal, "app", fetch, {
    afterRevision: initial.index.revision,
  });
  assert.match(
    await read("app"),
    /app\|app plugin\|app env\|app-preset\|app mock\|\d+\|edited/,
  );
  assert.match(
    await read("ui"),
    /central\|central plugin\|central env\|central-preset\|real\|\d+\|edited/,
  );
  await running.close();
});

test("an imported stylesheet uses the transform and class maps of its story's graph", async (context) => {
  const files = folderGraphFiles();
  const story = (name: typeof appStory | typeof uiStory) =>
    `import style from '../../../shared/folder.module.scss';\n${files[name].replace("label() +", "Object.keys(style).sort().join(',') + '|' + label() +")}`;
  const setup = (color: string, convention: string) =>
    `export default { css: { modules: { localsConvention: '${convention}' }, preprocessorOptions: { scss: { additionalData: '$folder-color: ${color};\\n' } } } };`;
  const root = await consumer(context, {
    ...files,
    [appStory]: story(appStory),
    [uiStory]: story(uiStory),
    "shared/folder.module.scss": ".folder-color { color: $folder-color }",
    "packages/app/vite.config.ts": setup("red", "camelCaseOnly"),
    "packages/app/config/vite.config.ts": setup("blue", "dashes"),
  });
  const { output } = await build(
    root,
    ["--no-changes"],
    "plain",
    context.signal,
  );
  for (const [entry, classes, color] of [
    ["app", "folderColor", "red"],
    ["ui", "folder-color,folderColor", "#00f"],
  ] as const) {
    const base = path.join(output, "static/mokly-generated", entry);
    const html = await fs.readFile(
      path.join(base, "index.mobile.html"),
      "utf8",
    );
    assert.match(html, new RegExp(`<output>${classes}\\|`));
    const href =
      /<link rel="stylesheet" href="([^"]*\.stories\.tsx\.css)"/.exec(
        html,
      )?.[1];
    assert.ok(href, html);
    assert.match(
      await fs.readFile(path.resolve(base, href), "utf8"),
      new RegExp(`color:\\s*${color}`),
    );
  }
});

test("Changes uses both base graphs and resolves their working installation", async (context) => {
  const files = folderGraphFiles();
  const pkg = "packages/ui/node_modules/folder-graph-installed";
  const root = await consumer(context, {
    ...files,
    [uiStory]: `import installed from 'folder-graph-installed';\n${files[uiStory].replace("label() +", "installed + '|' + label() +")}`,
    [`${pkg}/package.json`]:
      '{"name":"folder-graph-installed","type":"module","main":"index.js"}',
    [`${pkg}/index.js`]: 'export default "working installation";',
  });
  for (const args of [
    ["init", "-q"],
    ["config", "user.name", "Mokly Test"],
    ["config", "user.email", "test@example.com"],
    ["add", "."],
    ["commit", "-qm", "base"],
    ["branch", "fixture-base"],
  ])
    await git(root, ...args);
  const base = await git(root, "rev-parse", "HEAD");
  await write(root, shared, sharedSource("head"));
  await git(root, "commit", "-qam", "head");
  const { index, output, stderr } = await build(
    root,
    ["--strict"],
    "plain",
    context.signal,
  );
  assert.equal(index.baseCommit, base, stderr);
  assert.ok(index.comparisonUrl, stderr);
  for (const [side, revision] of [
    ["before", "initial"],
    ["after", "head"],
  ] as const) {
    const read = (entry: string) =>
      fs.readFile(
        path.join(
          output,
          index.comparisonUrl!,
          "snapshots",
          side,
          `mokly-generated/${entry}/index.mobile.html`,
        ),
        "utf8",
      );
    assert.match(
      await read("app"),
      new RegExp(
        `app\\|app plugin\\|app env\\|app-preset\\|app mock\\|\\d+\\|${revision}`,
      ),
    );
    assert.match(
      await read("ui"),
      new RegExp(
        `working installation\\|central\\|central plugin\\|central env\\|central-preset\\|real\\|\\d+\\|${revision}`,
      ),
    );
  }
});
