import assert from "node:assert/strict";
import { once } from "node:events";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import postcss from "postcss";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { RenderResult } from "../packages/mokly/src/generated/sidecar/RenderResult.js";
import type { RenderStoryResult } from "../packages/mokly/src/generated/sidecar/RenderStoryResult.js";

import { folder, story } from "./fixtures/storybook_vite.js";
import {
  fontEnvironment,
  fontFixture,
  fontSources,
  screen,
} from "./fixtures/storybook_vite_fonts.js";
import { viteFiles } from "./fixtures/vite/support.js";
import { generated } from "./fixtures/vite_stylesheets.js";
import {
  bundleParams,
  installBindings,
  startSidecar,
} from "./helpers/sidecar.js";
import { command } from "./helpers/static_publication.js";

function fontFaces(css: string) {
  const faces = [];
  for (const node of postcss.parse(css).nodes) {
    if (node.type !== "atrule" || node.name !== "font-face") continue;
    const properties: Record<string, string> = {};
    node.walkDecls(({ prop, value }) => {
      properties[prop] = value.replace(/^['"]|['"]$/gu, "");
    });
    faces.push({ family: properties["font-family"], source: properties.src });
  }
  return faces;
}

function checkFonts(
  html: string,
  css: string,
  asset: (file: string) => string,
) {
  assert.match(html, /class="open-sans-normal-400">Google<\/p>/u);
  const local =
    /class="(font-[\da-f]+) __variable_\1" style="font-family:\1">Local<\/p>/u.exec(
      html,
    )?.[1];
  assert.ok(local, html);
  const sheet = postcss.parse(css);
  const classes = new Map<string, string[]>();
  sheet.walkRules((rule) => {
    classes.set(
      rule.selector,
      rule.nodes.map((node) => node.toString()),
    );
  });
  assert.deepEqual(
    [...classes.keys()],
    [".open-sans-normal-400", `.${local}`, `.__variable_${local}`],
  );
  assert.deepEqual(classes.get(".open-sans-normal-400"), [
    "font-family: Open Sans",
    "font-style: normal",
    "font-weight: 400",
  ]);
  assert.deepEqual(classes.get(`.${local}`), [`font-family: ${local}`]);
  assert.deepEqual(classes.get(`.__variable_${local}`), [
    `--fixture-font: '${local}'`,
  ]);
  assert.deepEqual(fontFaces(css), [
    {
      family: "Open Sans",
      source: "url(https://fonts.gstatic.com/open-sans-latin.woff2)",
    },
    {
      family: "Open Sans",
      source: "url(https://fonts.gstatic.com/open-sans-cyrillic.woff2)",
    },
    ...Object.keys(fontSources).map((file) => ({
      family: local,
      source: `url(${asset(file)})`,
    })),
  ]);
}

async function stopSidecar(worker: ReturnType<typeof startSidecar>) {
  const exited = once(worker.child, "exit");
  assert.equal(await worker.call("shutdown"), null);
  worker.child.kill("SIGKILL");
  await exited;
}

test("Next.js fonts follow the rendered classes and inline family through recipe replay without sidecar writes", async (context) => {
  const root = await fontFixture(context);
  const modules = path.join(root, "node_modules");
  await fs.unlink(modules);
  await fs.mkdir(modules);
  const snapshot = async () => {
    const files = [".", ...(await viteFiles(root))];
    return Promise.all(
      files.map(async (file) => {
        const absolute = path.join(root, file);
        const stat = await fs.stat(absolute, { bigint: true });
        return [
          file,
          stat.mtimeNs,
          stat.isFile() ? await fs.readFile(absolute) : null,
        ];
      }),
    );
  };
  const before = await snapshot();
  const sidecar = startSidecar(context, root, {
    ...process.env,
    ...fontEnvironment(root),
  });
  const params = bundleParams({
    sourceRoot: root,
    vite: true,
    entryFiles: [screen],
    renderer: null,
    storiesFiles: [story],
    storybookFolders: { [story]: folder },
  });
  await sidecar.call("hello");
  const bundle = await sidecar.call<BundleResult>("bundle", params);
  const { generation } = bundle;
  async function render(worker: typeof sidecar) {
    await worker.call("cssModules", { generation, classMaps: {} });
    await installBindings(worker, generation);
    const view = {
      generation,
      props: {},
      viewport: "mobile",
      colorScheme: "light",
    };
    const renderStory = async (name: string) => {
      const result = await worker.call<RenderStoryResult>("renderStory", {
        ...view,
        storyId: `${story}#${name}`,
      });
      assert.ok("html" in result, JSON.stringify(result));
      return result;
    };
    return {
      primary: await renderStory("Primary"),
      plain: await renderStory("WithoutFonts"),
      inline: await renderStory("InlineStyle"),
      plainAgain: await renderStory("WithoutFonts"),
      screen: await worker.call<RenderResult>("renderScreen", {
        ...view,
        handle: `${screen}#default`,
        entry: { path: "fonts", title: "Fonts" },
      }),
    };
  }
  const rendering = render(sidecar);
  await assert.doesNotReject(rendering);
  const first = await rendering;
  const css = (result: RenderResult) =>
    result.styles.map((style) => style.css).join("\n");
  for (const rendered of [first.primary, first.screen])
    checkFonts(rendered.html, css(rendered), (file) => `mokly-asset:[${file}]`);
  assert.match(first.inline.html, /style="font-family:Roboto Mono[;"]/u);
  assert.deepEqual(fontFaces(css(first.inline)), [
    {
      family: "Roboto Mono",
      source: "url(https://fonts.gstatic.com/roboto-mono.woff2)",
    },
  ]);
  assert.doesNotMatch(css(first.inline), /\.roboto-mono/u);
  assert.deepEqual(first.plain.styles, []);
  assert.deepEqual(first.plainAgain, first.plain);
  await stopSidecar(sidecar);
  assert.deepEqual(await snapshot(), before);

  await fs.rm(path.join(root, "packages"), { recursive: true });
  const replayBefore = await snapshot();
  const replay = startSidecar(context, root, {
    ...process.env,
    NEXT_FONT_GOOGLE_MOCKED_RESPONSES: path.join(root, "missing.cjs"),
  });
  await replay.call("hello");
  await replay.call("restoreGeneration", { ...bundle, params });
  assert.deepEqual(await render(replay), first);
  assert.deepEqual(replay.operations, []);
  await stopSidecar(replay);
  assert.deepEqual(await snapshot(), replayBefore);
});

async function buildFontDocuments(context: TestContext, root: string) {
  const result = await command(
    root,
    "build",
    ["--no-changes", "--strict", "--sidecars=1", "--out=.context/site"],
    "plain",
    fontEnvironment(root),
    context.signal,
  ).result;
  assert.equal(result.code, 0, result.stderr);
  const documents = [];
  for (const entry of ["card", "fonts"]) {
    const html = await generated(root, `${entry}/index.mobile.html`);
    const head = /<head>([\s\S]+?)<\/head>/u.exec(html)?.[1];
    assert.ok(head, html);
    const css = [...head.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gu)]
      .map((match) => match[1])
      .join("\n");
    checkFonts(html, css, (file) => `../assets/${file}`);
    assert.doesNotMatch(html, /\/@fs\/|mokly-asset:/u);
    documents.push({ html, css });
  }
  for (const [file, contents] of Object.entries(fontSources))
    assert.equal(await generated(root, `assets/${file}`), contents);
  return documents;
}

test("Next.js stories and screens deliver local fonts and produce equal documents across checkouts", async (context) => {
  const first = await buildFontDocuments(context, await fontFixture(context));
  const second = await buildFontDocuments(context, await fontFixture(context));
  assert.deepEqual(
    second.map(({ css }) => css),
    first.map(({ css }) => css),
  );
  assert.deepEqual(
    second.map(({ html }) => html),
    first.map(({ html }) => html),
  );
});
