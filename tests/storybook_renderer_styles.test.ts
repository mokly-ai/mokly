import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { currentDocumentPath } from "../packages/model/dist/index.js";
import { entryDetailRequest } from "../packages/viewer/src/catalogue/detail_fences.js";

import {
  assetRoute,
  legacyRoute,
  moduleRoute,
  previewRoute,
  renderer,
  rendererClass,
  rendererRouteFiles,
  rendererStyleFiles,
  replayRendererClasses,
  stylesheetAsset,
  stylesheetLinks,
  ui,
  uiInk,
  uiRoute,
  uiScreen,
  uiStory,
  web,
  webScreen,
} from "./fixtures/storybook_renderer_styles.js";
import { generated } from "./fixtures/vite_stylesheets.js";
import { currentDetail } from "./helpers/detail_files.js";
import { consumer } from "./helpers/mokly_serve.js";
import {
  build,
  git,
  staticComparisonRoots,
  write,
} from "./helpers/static_changes.js";
import { command } from "./helpers/static_publication.js";

const noChanges = ["--no-changes", "--strict", "--sidecars=1"];
const view = (entry: string) => `${entry}/index.mobile.html`;
const scopedFolder = "packages/@acme/ui/.storybook";
const scopedPrefix = "packages/x~4061636d65/ui/dot-storybook";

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

for (const [description, folder, prefix] of [
  ["a scope directory", scopedFolder, scopedPrefix],
  [
    "a space",
    "packages/my ui/.storybook",
    "packages/x~6d79207569/dot-storybook",
  ],
] as const) {
  test(`a later renderer stylesheet and its links escape ${description}`, async (context) => {
    const root = await consumer(
      context,
      rendererRouteFiles({ web: `${web}/.storybook`, ui: folder }),
    );
    await build(root, noChanges, "plain", context.signal);

    const route = moduleRoute(`${prefix}/${renderer}`);
    assert.match(await generated(root, route), /color: maroon/u);
    assert.deepEqual(stylesheetLinks(await generated(root, view("ui"))), [
      route,
    ]);
  });
}

test("two renderer folders whose escaped routes match fail with the stylesheet collision diagnostic", async (context) => {
  const root = await consumer(
    context,
    rendererRouteFiles({
      web: `${web}/.storybook`,
      scoped: scopedFolder,
      literal: "packages/x~4061636d65/ui/.storybook",
    }),
  );
  const result = await command(
    root,
    "build",
    noChanges,
    "plain",
    {},
    context.signal,
  ).result;
  assert.equal(result.code, 1, result.stderr);
  const route = moduleRoute(`${scopedPrefix}/${renderer}`);
  assert.ok(
    result.stderr.includes(
      `stylesheet route collision: ${route}; rename one of the files whose stylesheets share this route`,
    ),
    result.stderr,
  );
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
  const route = view("ui");
  const beforeHtml = await fs.readFile(
    path.join(before.output, currentDocumentPath(route)),
    "utf8",
  );
  const keys = async ({ index, output }: typeof before) =>
    new Map(
      await Promise.all(
        [...index.screens, ...index.components].map(async (entry) => {
          const detail = await currentDetail(
            output,
            entry.path,
            entryDetailRequest(entry, true).path,
          );
          return [
            entry.path,
            detail.views.map(({ documentKey }) => documentKey),
          ] as const;
        }),
      ),
    );
  const beforeKeys = await keys(before);
  await write(root, uiInk, ".renderer-ink { color: olive }");
  await git(root, "commit", "-qam", "edit UI renderer CSS");
  const after = await build(
    root,
    ["--strict", "--sidecars=1"],
    "plain",
    context.signal,
  );
  assert.deepEqual(
    [...(await keys(after))]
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
  const roots = staticComparisonRoots(index.comparisonUrl);
  const detail = await currentDetail(output, "ui");
  assert.equal(
    detail.views.find(({ viewport }) => viewport === "mobile")?.sameDocument,
    true,
  );
  await assert.rejects(fs.stat(path.join(output, roots.before, route)), {
    code: "ENOENT",
  });
  const afterHtml = await fs.readFile(
    path.join(output, roots.after, route),
    "utf8",
  );
  for (const [side, html, color] of [
    ["before", beforeHtml, "maroon"],
    ["after", afterHtml, "olive"],
  ] as const) {
    const directory = path.join(output, roots[side]);
    assert.deepEqual(stylesheetLinks(html), [uiRoute, moduleRoute(uiScreen)]);
    const css = await fs.readFile(path.join(directory, uiRoute), "utf8");
    assert.ok(css.includes(`.${rendererClass(html)} {`), css);
    assert.match(css, new RegExp(`color: ${color}`, "u"));
  }
});
