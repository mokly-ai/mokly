import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";

import { app, appStory, uiStory } from "./fixtures/storybook_folder_graphs.js";
import {
  localPackage,
  ownerAliasSidecar,
} from "./fixtures/storybook_owner_aliases.js";
import { storySource } from "./fixtures/storybook_vite.js";
import { viteFixtureWorker } from "./fixtures/vite/support.js";
import { write } from "./helpers/static_changes.js";

const buttonImport = `export { default as value } from '@/Button';`;
const stylesheet = "packages/ui/src/button.css";
const palettePackage = "packages/ui/src/node_modules/fixture-palette";
const paletteManifest = `${palettePackage}/package.json`;
const paletteManifestText =
  '{"name":"fixture-palette","exports":"./index.css"}';

test("folder graph uses the workspace owner's path alias with the importing graph's plugins", async (context) => {
  const fixture = await ownerAliasSidecar(context, buttonImport);
  const result = await fixture.compile();
  assert.equal(await fixture.render(result), "<output>ui button</output>");
  assert.equal(
    await fixture.render(result, uiStory),
    "<output>ui plugin button</output>",
  );
});

test("folder graph canonicalizes a symlinked workspace package before owner lookup", async (context) => {
  const fixture = await ownerAliasSidecar(
    context,
    `export { default as value } from 'fixture-linked';`,
    {
      appPlugin: `, { name: 'fixture-linked-package', resolveId(source) {
        if (source === 'fixture-linked')
          return resolve(import.meta.dirname, '../../linked-ui/src/Linked.ts');
      }, async transform(code, id) {
        if (!id.endsWith('/Linked.ts')) return;
        const linked = resolve(import.meta.dirname, '../../linked-ui/src/Linked.ts');
        const button = await this.resolve('@/Button', linked, { skipSelf: true });
        if (!button) throw new Error('linked package could not resolve Button');
        return 'export { default } from ' + JSON.stringify(button.id);
      } }`,
      extraFiles: {
        "packages/ui/src/Linked.ts": `export default "linked";`,
      },
    },
  );
  await fs.symlink(
    path.join(fixture.root, "packages/ui"),
    path.join(fixture.root, "packages/linked-ui"),
    "junction",
  );
  assert.equal(
    await fixture.render(await fixture.compile()),
    "<output>ui button</output>",
  );
});

test("folder graph uses its own alias when two folders share the deepest parent", async (context) => {
  const fixture = await ownerAliasSidecar(context, buttonImport, {
    additionalOwners: ["packages/ui/.storybook-alt"],
  });
  assert.equal(
    await fixture.render(await fixture.compile()),
    "<output>app button</output>",
  );
});

test("a stylesheet request uses the workspace owner's alias on fresh and warm workers", async (context) => {
  const fixture = await ownerAliasSidecar(context, buttonImport);
  const stylesheet = "packages/ui/src/button.css";
  await write(fixture.root, stylesheet, '@import "@/palette.css";');
  const fresh = await fixture.transformStylesheet(stylesheet);
  assert.equal(fresh.text, ".ui { color: teal }");
  const ownerMain = "packages/ui/.storybook/main.ts";
  const ownerDigest = createHash("sha256")
    .update(await fs.readFile(path.join(fixture.root, ownerMain)))
    .digest("hex");
  assert.equal(fresh.metadataInputs[ownerMain], ownerDigest);
  await fixture.compile();
  assert.equal(
    (await fixture.transformStylesheet(stylesheet)).text,
    fresh.text,
  );
});

test("a stylesheet records the absent package manifest that controls its owner alias", async (context) => {
  const fixture = await ownerAliasSidecar(context, buttonImport);
  await write(fixture.root, stylesheet, '@import "fixture-palette";');

  const before = await fixture.transformStylesheet(stylesheet);
  assert.equal(before.text, ".ui { color: teal }");
  assert.equal(before.metadataInputs[paletteManifest], null);

  await write(fixture.root, paletteManifest, paletteManifestText);
  await write(
    fixture.root,
    `${palettePackage}/index.css`,
    ".installed { color: gray }",
  );
  const after = await fixture.transformStylesheet(stylesheet);
  assert.equal(after.text, ".app { color: red }");
  assert.equal(
    after.metadataInputs[paletteManifest],
    createHash("sha256").update(paletteManifestText).digest("hex"),
  );
});

test("a stylesheet records the owner alias package link even when its target stays", async (context) => {
  const fixture = await ownerAliasSidecar(context, buttonImport);
  const target = "packages/installed-palette";
  const link = path.join(fixture.root, palettePackage);
  await write(fixture.root, stylesheet, '@import "fixture-palette";');
  await write(fixture.root, `${target}/package.json`, paletteManifestText);
  await write(
    fixture.root,
    `${target}/index.css`,
    ".installed { color: gray }",
  );
  await fs.mkdir(path.dirname(link), { recursive: true });
  await fs.symlink(path.join(fixture.root, target), link, "junction");

  const linked = await fixture.transformStylesheet(stylesheet);
  assert.equal(linked.text, ".app { color: red }");
  assert.equal(
    linked.metadataInputs[paletteManifest],
    createHash("sha256").update(paletteManifestText).digest("hex"),
  );

  await fs.unlink(link);
  const unlinked = await fixture.transformStylesheet(stylesheet);
  assert.equal(unlinked.text, ".ui { color: teal }");
  assert.equal(unlinked.metadataInputs[paletteManifest], null);
  assert.equal(
    await fs.readFile(path.join(fixture.root, target, "package.json"), "utf8"),
    paletteManifestText,
  );
});

async function installDuringTransform(
  root: string,
  id: string,
  manifest: string,
  contents: string,
) {
  await write(
    root,
    `${path.posix.dirname(app)}/vite.config.mjs`,
    `
    import { mkdirSync, writeFileSync } from 'node:fs';
    import { dirname, resolve } from 'node:path';
    const manifest = resolve(${JSON.stringify(root)}, ${JSON.stringify(manifest)});
    export default { plugins: [{ name: 'fixture-install-package', enforce: 'post',
      transform(code, id) {
        if (!id.replaceAll('\\\\', '/').endsWith(${JSON.stringify(`/${id}`)})) return;
        mkdirSync(dirname(manifest), { recursive: true });
        writeFileSync(manifest, ${JSON.stringify(contents)});
      },
    }] };`,
  );
}

test("a stylesheet rejects an owner alias manifest created after import resolution", async (context) => {
  const fixture = await ownerAliasSidecar(context, buttonImport);
  await write(fixture.root, stylesheet, '@import "fixture-palette";');
  await installDuringTransform(
    fixture.root,
    `${stylesheet}?inline`,
    paletteManifest,
    paletteManifestText,
  );

  await assert.rejects(fixture.transformStylesheet(stylesheet), {
    code: "bundle-failed",
    message: /fixture-palette\/package\.json changed during Vite compilation/u,
  });
  assert.equal(
    await fs.readFile(path.join(fixture.root, paletteManifest), "utf8"),
    paletteManifestText,
  );
  await fixture.replaceWorker();
  const installed = await fixture.transformStylesheet(stylesheet);
  assert.equal(installed.text, ".app { color: red }");
});

test("a bundle rejects an owner alias manifest created after import resolution", async (context) => {
  const fixture = await ownerAliasSidecar(
    context,
    `export { default as value } from 'fixture-local';`,
  );
  const manifest = `${localPackage}/package.json`;
  const contents = '{"name":"fixture-local"}';
  await installDuringTransform(
    fixture.root,
    "packages/ui/src/Button.ts",
    manifest,
    contents,
  );

  await assert.rejects(fixture.compile(), {
    code: "bundle-failed",
    message: /fixture-local\/package\.json changed during Vite compilation/u,
  });
  assert.equal(
    await fs.readFile(path.join(fixture.root, manifest), "utf8"),
    contents,
  );
  await fixture.replaceWorker();
  assert.equal(
    await fixture.render(await fixture.compile()),
    "<output>app button</output>",
  );
});

test("folder graph shares a workspace package's React context across importers", async (context) => {
  const fixture = await ownerAliasSidecar(
    context,
    `import React, { useContext } from 'react';
      import { Value } from '@spike/shared';
      export function Reader() { return useContext(Value); }`,
    {
      story: storySource(
        "<Value.Provider value='provided'><Reader /></Value.Provider>",
        `import { Value } from '@spike/shared'; import { Reader } from '@spike/ui';`,
      ),
    },
  );
  assert.equal(
    await fixture.render(await fixture.compile()),
    "<output>provided</output>",
  );
});

test("folder graph ignores an owner alias whose key names an installed package", async (context) => {
  const fixture = await ownerAliasSidecar(
    context,
    `import lodash from 'lodash'; export const value = lodash.camelCase('installed package');`,
  );
  assert.equal(
    await fixture.render(await fixture.compile()),
    "<output>installedPackage</output>",
  );
});

test("folder graph reuse notices a package directory added or removed from the owner's lookup", async (context) => {
  const fixture = await ownerAliasSidecar(
    context,
    `export { default as value } from 'fixture-local';`,
  );
  const render = async (result: BundleResult) => {
    const { sidecar } = await viteFixtureWorker(context, fixture.root);
    await sidecar.call("restoreGeneration", {
      ...result,
      params: fixture.params,
    });
    const html = await fixture.render(result, appStory, sidecar);
    await sidecar.call("shutdown");
    return html;
  };
  const before = await fixture.compile();
  const directory = path.join(await fs.realpath(fixture.root), localPackage);
  assert.deepEqual(before.compiled.inputDirectories[directory], []);
  assert.equal(await render(before), "<output>ui button</output>");
  assert.equal((await fixture.compile()).generation, before.generation);

  await write(
    fixture.root,
    `${localPackage}/package.json`,
    '{"name":"fixture-local"}',
  );
  await write(
    fixture.root,
    `${localPackage}/index.js`,
    'module.exports = "installed";',
  );
  await assert.rejects(fixture.compile(), { code: "fresh-worker-required" });
  await fixture.replaceWorker();
  const afterAdd = await fixture.compile();
  assert.notEqual(afterAdd.generation, before.generation);
  assert.deepEqual(afterAdd.compiled.inputDirectories[directory], [
    "index.js",
    "package.json",
  ]);
  assert.equal(await render(afterAdd), "<output>app button</output>");

  await fs.rm(directory, { recursive: true });
  await assert.rejects(fixture.compile(), { code: "fresh-worker-required" });
  await fixture.replaceWorker();
  const afterRemove = await fixture.compile();
  assert.notEqual(afterRemove.generation, afterAdd.generation);
  assert.equal(await render(afterRemove), "<output>ui button</output>");
});
