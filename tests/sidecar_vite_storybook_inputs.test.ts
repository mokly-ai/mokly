import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import {
  configFile,
  folder,
  renderStory,
  story,
  storyMain,
  storySidecar,
  storySource,
} from "./fixtures/storybook_vite.js";
import { viteFixtureWorker } from "./fixtures/vite/support.js";

const optional = `import { defineMoklyVite } from '@mokly/mokly/vite';
  export default defineMoklyVite(({ storybook }) => storybook());`;
const main = `import label from './label.mjs';
  export default { framework: '@storybook/react-vite',
    addons: [new URL('./preset.mjs', import.meta.url).pathname],
    viteFinal(config) { return { ...config, define: { ...config.define, __LABEL__: JSON.stringify(label) } }; }
  };`;
const preset = `export const env = (values) => ({ ...values, STORYBOOK_INPUT: 'preset' });`;

test("Storybook's main, its import, a preset, the optional file, and dotenv change the shared setup digest", async (context) => {
  const fixture = await storySidecar(context, {
    [configFile]: optional,
    [`${folder}/main.ts`]: main,
    [`${folder}/label.mjs`]: 'export default "main import";',
    [`${folder}/preset.mjs`]: preset,
    "packages/ui/.env.local": "STORYBOOK_LOCAL=dotenv\n",
    [story]: storySource(
      `__LABEL__ + '|' + import.meta.env.STORYBOOK_INPUT + '|' + import.meta.env.STORYBOOK_LOCAL`,
    ),
  });
  const viteInputs = { rebuildFiles: [], config: configFile };
  let result = await fixture.compile({ viteInputs });
  assert.equal(
    await renderStory(fixture.worker.sidecar, result),
    "<output>main import|preset|dotenv</output>",
  );
  for (const [file, edited] of [
    [`${folder}/main.ts`, main + "\n// main edit"],
    [`${folder}/label.mjs`, 'export default "edited import";'],
    [`${folder}/preset.mjs`, preset.replace("'preset'", "'edited preset'")],
    [configFile, optional + "\n// optional edit"],
    ["packages/ui/.env.local", "STORYBOOK_LOCAL=edited dotenv\n"],
  ] as const) {
    const before = result.compiled.vite?.setupDigest;
    assert.ok(before);
    await fixture.write(file, edited);
    await assert.rejects(fixture.compile({ viteInputs }), {
      code: "fresh-worker-required",
    });
    await fixture.worker.replaceWorker();
    result = await fixture.compile({ viteInputs });
    assert.notEqual(result.compiled.vite?.setupDigest, before, file);
    const digest = createHash("sha256").update(edited).digest("hex");
    const observed = result.compiled.vite?.envInputs?.find(
      ({ name }) => name === file,
    );
    assert.equal(
      observed?.digest ?? result.compiled.metadataInputs[file],
      digest,
      file,
    );
  }
});

test("a fresh sidecar replays the Storybook Vite recipe with the setup removed", async (context) => {
  const fixture = await storySidecar(context);
  const result = await fixture.compile();
  await fixture.worker.sidecar.call("shutdown");
  await fs.rm(path.join(fixture.root, folder), { recursive: true });
  const replay = await viteFixtureWorker(context, fixture.root);
  await replay.sidecar.call("restoreGeneration", {
    ...result,
    params: fixture.params,
  });
  assert.equal(
    await renderStory(replay.sidecar, result),
    "<output>merged:DEVELOPMENT</output>",
  );
  assert.deepEqual(replay.sidecar.operations, []);
});

test("an unused app config does not become a Storybook setup input", async (context) => {
  const fixture = await storySidecar(context, {
    [`${folder}/main.ts`]: storyMain("direct"),
    "vite.config.mjs": "throw new Error('the root config must stay idle');",
  });
  const result = await fixture.compile();
  assert.equal(
    await renderStory(fixture.worker.sidecar, result),
    "<output>direct:DEVELOPMENT</output>",
  );
  assert.equal(result.compiled.metadataInputs["vite.config.mjs"], undefined);
});

/** A main file that finds `made.json` and then runs `top`. Its plugin runs `start` in a hook. */
const finds = (top: string, start = "") => `import fs from 'node:fs';
  import { createRequire } from 'node:module';
  const require = createRequire(import.meta.url);
  const made = require.resolve('./made.json');
  const write = () => fs.writeFileSync(made, JSON.stringify(process.hrtime()));
  ${top}
  const plugin = { name: 'writer', buildStart() { ${start} } };
  export default { framework: '@storybook/react-vite',
    viteFinal: (config) => ({ ...config, plugins: [...config.plugins, plugin] }) };`;

test("a Storybook setup can write, or remove again, a file that it finds", async (context) => {
  for (const source of [
    finds("write();"),
    finds("", "write();"),
    finds("fs.rmSync(made);"),
    finds(`const at = (name) => new URL(name, import.meta.url);
      fs.mkdirSync(at('copy')); fs.writeFileSync(at('copy/made.json'), '0');
      fs.cpSync(at('copy'), at('.'), { recursive: true }); write();`),
  ]) {
    const fixture = await storySidecar(context, {
      [`${folder}/main.ts`]: source,
      [`${folder}/made.json`]: "0",
      [story]: storySource('"story"'),
    });
    const result = await fixture.compile();
    assert.equal(
      await renderStory(fixture.worker.sidecar, result),
      "<output>story</output>",
    );
    await fixture.worker.sidecar.call("shutdown");
  }
});

test("a file that a Storybook setup finds is an input", async (context) => {
  const file = `${folder}/made.json`;
  const fixture = await storySidecar(context, {
    [`${folder}/main.ts`]: finds(""),
    [file]: "0",
  });
  await fixture.compile();
  await fixture.write(file, "1");
  await assert.rejects(fixture.compile(), { code: "fresh-worker-required" });
});

test("a Storybook setup cannot write a file that it read or loaded", async (context) => {
  for (const read of [
    "fs.readFileSync(made);",
    "fs.readFileSync(made, { get encoding() { return 'utf8'; } });",
    "const file = fs.openSync(made); fs.readFileSync(file); fs.closeSync(file);",
    "await new Promise((done) => fs.readFile(made, done));",
    "await fs.promises.readFile(made);",
    "for await (const part of fs.createReadStream(made)) void part;",
    "require(made);",
    "await import('./made.json', { with: { type: 'json' } });",
  ]) {
    const fixture = await storySidecar(context, {
      [`${folder}/main.ts`]: finds(`${read} write();`),
      [`${folder}/made.json`]: "0",
    });
    await assert.rejects(
      fixture.compile(),
      /Vite setup changed during compilation at .*made\.json/,
      read,
    );
  }
});

test("a Storybook setup can write what selects a module that `tsx` loads for it", async (context) => {
  const main = (name: string, manifest: string) => `import fs from 'node:fs';
    import { require as load } from 'tsx/cjs/api';
    load('./tool/${name}', import.meta.url);
    const manifest = new URL('./tool/${manifest}', import.meta.url);
    fs.appendFileSync(manifest, ' '.repeat(1 + (Date.now() % 50)));
    export default { framework: '@storybook/react-vite' };`;
  for (const [name, manifest] of [
    ["lib", "lib/package.json"],
    ["folder.cts", "lib/package.json"],
    ["name.cts", "package.json"],
  ] as const) {
    const fixture = await storySidecar(context, {
      [`${folder}/main.ts`]: main(name, manifest),
      [`${folder}/tool/folder.cts`]: "module.exports = require('./lib');",
      [`${folder}/tool/name.cts`]: "module.exports = require('#lib');",
      [`${folder}/tool/package.json`]: '{"imports":{"#lib":"./lib/one.cjs"}}',
      [`${folder}/tool/lib/package.json`]: '{"main":"./one.cjs"}',
      [`${folder}/tool/lib/one.cjs`]: "module.exports = 1;",
      [story]: storySource('"story"'),
    });
    const result = await fixture.compile();
    assert.equal(
      await renderStory(fixture.worker.sidecar, result),
      "<output>story</output>",
      name,
    );
    await fixture.worker.sidecar.call("shutdown");
  }
});
