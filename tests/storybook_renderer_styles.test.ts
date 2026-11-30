import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { RenderResult } from "../packages/mokly/src/generated/sidecar/RenderResult.js";
import type { ViteCssResult } from "../packages/mokly/src/generated/sidecar/ViteCssResult.js";

import {
  assetRoute,
  legacyRoute,
  moduleRoute,
  previewRoute,
  renderer,
  rendererClass,
  rendererModule,
  rendererStyleFiles,
  stylesheetAsset,
  stylesheetLinks,
  ui,
  uiInk,
  uiRoute,
  uiScreen,
  uiStory,
  web,
  webScreen,
  webStory,
} from "./fixtures/storybook_renderer_styles.js";
import { viteFixtureWorker } from "./fixtures/vite/support.js";
import { generated } from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";
import { bundleParams, installBindings } from "./helpers/sidecar.js";
import { build, git, write } from "./helpers/static_changes.js";
import { command } from "./helpers/static_publication.js";

const noChanges = ["--no-changes", "--strict", "--sidecars=1"];
const view = (entry: string) => `${entry}/index.mobile.html`;

async function replayRendererClasses(context: TestContext, root: string) {
  const folders = [`${web}/.storybook`, `${ui}/.storybook`];
  const params = bundleParams({
    vite: true,
    sourceRoot: root,
    renderer,
    entryFiles: [webScreen, uiScreen],
    storiesFiles: [webStory, uiStory],
    storybookFolders: { [webStory]: folders[0]!, [uiStory]: folders[1]! },
    viteInputs: {
      storybookFolders: folders,
      entryFolders: { [webScreen]: folders[0]!, [uiScreen]: folders[1]! },
      rebuildFiles: [],
    },
  });
  const worker = await viteFixtureWorker(context, root);
  const { generation, compiled, modules } =
    await worker.sidecar.call<BundleResult>("bundle", params);
  const folderGraphs = {};
  for (const folder of folders) {
    const { classMap, namedExports } = await worker.sidecar.call<ViteCssResult>(
      "transformViteCss",
      {
        setup: { ...params, entryFiles: [], storiesFiles: [] },
        storybookFolder: folder,
        stylesheet: rendererModule,
        file: path.join(root, rendererModule),
      },
    );
    Object.assign(folderGraphs, {
      [folder]: {
        classMaps: { [rendererModule]: classMap },
        namedExports: { [rendererModule]: namedExports },
      },
    });
  }
  await worker.replaceWorker();
  await fs.rm(path.join(root, "src"), { recursive: true });
  const { sidecar } = worker;
  await sidecar.call("restoreGeneration", {
    generation,
    compiled,
    modules,
    params,
  });
  await sidecar.call("cssModules", { generation, classMaps: {}, folderGraphs });
  await installBindings(sidecar, generation);
  const classes = [];
  for (const [file, entry, title] of [
    [webScreen, "web", "Web"],
    [uiScreen, "ui", "UI"],
  ] as const) {
    const { html } = await sidecar.call<RenderResult>("renderScreen", {
      generation,
      handle: `${file}#default`,
      props: {},
      viewport: "mobile",
      colorScheme: "light",
      entry: { path: entry, title },
    });
    classes.push(rendererClass(html));
  }
  assert.deepEqual(sidecar.operations, []);
  return classes;
}

test("each screen links its folder renderer CSS and replay uses the same class maps", async (context) => {
  const root = await consumer(context, rendererStyleFiles());
  await build(root, noChanges, "plain", context.signal);

  const classes = [];
  for (const [entry, screen, route, color] of [
    ["web", webScreen, legacyRoute, "teal"],
    ["ui", uiScreen, uiRoute, "maroon"],
  ] as const) {
    const html = await generated(root, view(entry));
    const screenRoute = moduleRoute(screen);
    assert.deepEqual(stylesheetLinks(html), [route, screenRoute], entry);
    const scoped = rendererClass(html);
    classes.push(scoped);
    const rendererCss = await generated(root, route);
    assert.match(
      rendererCss,
      new RegExp(`\\.renderer-ink\\s*\\{\\s*color: ${color}`, "u"),
    );
    assert.equal([...rendererCss.matchAll(/\.renderer-ink\s*\{/gu)].length, 1);
    assert.ok(rendererCss.includes(`.${scoped} {`), rendererCss);
    assert.equal(stylesheetAsset(route, rendererCss), assetRoute);
    const screenCss = await generated(root, screenRoute);
    assert.match(screenCss, /\.entry-only\s*\{/u);
    assert.doesNotMatch(screenCss, /\.renderer-ink\s*\{/u);
  }
  assert.notEqual(classes[0], classes[1]);
  assert.deepEqual(await replayRendererClasses(context, root), classes);
});

test("a story retains renderer files in its preview and entry stylesheets without a renderer link", async (context) => {
  const root = await consumer(context, rendererStyleFiles());
  await build(root, noChanges, "plain", context.signal);
  const storyRoute = moduleRoute(uiStory);
  assert.deepEqual(stylesheetLinks(await generated(root, view("preview"))), [
    previewRoute,
    storyRoute,
  ]);
  assert.match(
    await generated(root, previewRoute),
    /\.mokly_[\w-]+_frame\s*\{/u,
  );
  assert.match(await generated(root, storyRoute), /\.renderer-shared\s*\{/u);
});

test("a first graph with only stories leaves the renderer route for the next graph", async (context) => {
  const files = rendererStyleFiles();
  delete files[webScreen];
  const root = await consumer(context, files);
  await build(root, noChanges, "plain", context.signal);

  assert.deepEqual(stylesheetLinks(await generated(root, view("all"))), []);
  assert.deepEqual(stylesheetLinks(await generated(root, view("ui"))), [
    legacyRoute,
    moduleRoute(uiScreen),
  ]);
  assert.match(await generated(root, legacyRoute), /color: maroon/u);
  await assert.rejects(generated(root, uiRoute), { code: "ENOENT" });
});

test("one Storybook folder keeps the renderer link in screens and stories", async (context) => {
  const root = await consumer(context, rendererStyleFiles([ui]));
  await build(root, noChanges, "plain", context.signal);

  assert.deepEqual(stylesheetLinks(await generated(root, view("ui"))), [
    legacyRoute,
    moduleRoute(uiScreen),
  ]);
  assert.deepEqual(stylesheetLinks(await generated(root, view("preview"))), [
    legacyRoute,
    previewRoute,
  ]);
  assert.equal(await generated(root, previewRoute), "\n");
  await assert.rejects(generated(root, uiRoute), { code: "ENOENT" });
});

test("a later renderer stylesheet collides with an entry whose route has the same path", async (context) => {
  const files = rendererStyleFiles();
  const config: unknown = JSON.parse(files["mokly.config.json"]!);
  assert.ok(
    config &&
      typeof config === "object" &&
      "roots" in config &&
      Array.isArray(config.roots),
  );
  config.roots.push({
    dir: `${ui}/dot-storybook`,
    files: [renderer],
    storybook: `${ui}/.storybook`,
  });
  files["mokly.config.json"] = JSON.stringify(config);
  files[`${ui}/dot-storybook/${renderer}`] = `import React from 'react';
    import { defineScreen } from '@mokly/mokly';
    import '../../../../src/entry.css';
    export default defineScreen({ title: 'Collision', description: '', relatedDocs: [], render: () => <p>Collision</p> });`;
  const root = await consumer(context, files);
  const result = await command(
    root,
    "build",
    noChanges,
    "plain",
    {},
    context.signal,
  ).result;
  assert.equal(result.code, 1, result.stderr);
  assert.ok(
    result.stderr.includes(`stylesheet route collision: ${uiRoute}`),
    result.stderr,
  );
});

test("a renderer CSS edit moves only the linked document keys and Changes uses both folder routes", async (context) => {
  const root = await consumer(context, rendererStyleFiles());
  for (const args of [
    ["init", "-q"],
    ["config", "user.name", "Mokly Test"],
    ["config", "user.email", "test@example.com"],
    ["add", "."],
    ["commit", "-qm", "base renderer CSS"],
    ["branch", "fixture-base"],
  ])
    await git(root, ...args);
  const before = await build(root, noChanges, "plain", context.signal);
  await write(root, uiInk, ".renderer-ink { color: olive }");
  await git(root, "commit", "-qam", "edit UI renderer CSS");
  const after = await build(
    root,
    ["--strict", "--sidecars=1"],
    "plain",
    context.signal,
  );
  const keys = (buildResult: typeof before) =>
    new Map(
      [...buildResult.index.screens, ...buildResult.index.components].map(
        ({ path, views }) => [
          path,
          views.map(({ documentKey }) => documentKey),
        ],
      ),
    );
  const beforeKeys = keys(before);
  assert.deepEqual(
    [...keys(after)]
      .filter(([entry, current]) =>
        current.some((key, index) => key !== beforeKeys.get(entry)?.[index]),
      )
      .map(([entry]) => entry),
    ["ui"],
  );

  const { index, output, stderr } = after;
  assert.equal(index.changesStatus, "ready", stderr);
  assert.deepEqual(
    [...index.screens, ...index.components].flatMap(({ path, changes }) =>
      changes?.status === "ready" && changes.included
        ? [[path, changes.kind]]
        : [],
    ),
    [["ui", "changed"]],
  );
  assert.ok(index.comparisonUrl, stderr);
  for (const [side, color] of [
    ["before", "maroon"],
    ["after", "olive"],
  ] as const) {
    const snapshot = path.join(
      output,
      index.comparisonUrl,
      "snapshots",
      side,
      "mokly-generated",
    );
    const html = await fs.readFile(path.join(snapshot, view("ui")), "utf8");
    assert.deepEqual(stylesheetLinks(html), [uiRoute, moduleRoute(uiScreen)]);
    const css = await fs.readFile(path.join(snapshot, uiRoute), "utf8");
    assert.ok(css.includes(`.${rendererClass(html)} {`), css);
    assert.match(css, new RegExp(`color: ${color}`, "u"));
  }
});
