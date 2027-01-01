import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { link, write } from "./helpers/native_resolution.js";

/** A base with a page that shows `color` of an installed package with the source `body`. */
async function makerFixture(context: TestContext, body: string) {
  const fixture = await reviewFixture(context, "base");
  const [head] = fixture.params.repositoryRoots;
  assert.ok(head);
  const modules = path.join(head, "node_modules");
  await fs.unlink(modules);
  for (const name of ["vite", "react", "react-dom"])
    await link(path.resolve("node_modules", name), path.join(modules, name));
  await write(
    path.join(modules, "maker/package.json"),
    '{ "name": "maker", "type": "module", "exports": "./index.js" }',
  );
  await write(
    path.join(modules, "maker/index.js"),
    `import fs from "node:fs";
    import promises, { writeFile } from "node:fs/promises";
    import { createRequire } from "node:module";
    import path from "node:path";
    import { pathToFileURL } from "node:url";
    const require = createRequire(import.meta.url);
    const root = path.resolve(import.meta.dirname, "../..");
    const unused = path.join(root, "made-" + process.hrtime.bigint());
    ${body}`,
  );
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage("color", 'import { color } from "maker";'),
  );
  return Object.assign(fixture, { head });
}

for (const [name, extension, text, load] of [
  [
    "requires",
    "cjs",
    'module.exports = require("./made-inner.cjs");',
    "require(file)",
  ],
  [
    "imports",
    "mjs",
    'export { default } from "./made-inner.cjs";',
    "(await import(pathToFileURL(file).href)).default",
  ],
] as const)
  test(`a Vite base renders a page whose installed package makes a module in the working tree, ${name} and removes it`, async (context) => {
    const fixture = await makerFixture(
      context,
      `const file = unused + ".${extension}";
      const inner = path.join(root, "made-inner.cjs");
      fs.writeFileSync(inner, 'module.exports = "navy";');
      fs.writeFileSync(file, ${JSON.stringify(text)});
      export const color = ${load};
      fs.rmSync(file);
      fs.rmSync(inner);`,
    );
    const { html } = await fixture.render(await fixture.compile());
    await fixture.sidecar.call("shutdown");
    assert.match(html, /<body>navy<\/body>/u);
  });

test("a Vite base loads a module that an installed package writes again in each process", async (context) => {
  const fixture = await makerFixture(
    context,
    `const file = path.join(root, "generated/made.cjs");
    await writeFile(file, 'module.exports = "navy";');
    export const color = require(file);`,
  );
  await write(
    path.join(fixture.head, "generated/made.cjs"),
    'module.exports = "earlier";',
  );
  for (const _ of ["first", "second"]) {
    const { html } = await fixture.render(await fixture.compile());
    assert.match(html, /<body>navy<\/body>/u);
    await fixture.replaceWorker();
  }
  await fixture.sidecar.call("shutdown");
});

test("a Vite base knows each way in which an installed package writes a module", async (context) => {
  const fixture = await makerFixture(
    context,
    `const text = (name) => 'module.exports = "' + name + '";';
    const template = path.join(import.meta.dirname, "template/made.cjs");
    fs.mkdirSync(path.dirname(template));
    fs.writeFileSync(template, text("copy"));
    const ways = {
      callback: (file) => new Promise((done) => fs.writeFile(file, text("callback"), done)),
      stream: (file) => new Promise((done) => fs.createWriteStream(file).end(text("stream"), done)),
      async handle(file) {
        const handle = await promises.open(file, "w");
        await handle.writeFile(text("handle"));
        await handle.close();
      },
      rename(file) {
        fs.writeFileSync(file + ".new", text("rename"));
        fs.renameSync(file + ".new", file);
      },
      copy: (file) => fs.copyFileSync(template, file),
      folder: (file) => fs.cpSync(path.dirname(template), path.dirname(file), { recursive: true }),
      moved(file) {
        const folder = path.dirname(file);
        fs.cpSync(path.dirname(template), folder + ".new", { recursive: true });
        fs.renameSync(folder + ".new", folder);
      },
    };
    const colors = [];
    for (const [name, make] of Object.entries(ways)) {
      const file = path.join(unused, name, "made.cjs");
      fs.mkdirSync(name === "moved" ? unused : path.dirname(file), { recursive: true });
      await make(file);
      colors.push(require(file));
    }
    fs.rmSync(unused, { recursive: true });
    export const color = colors.join();`,
  );
  const { html } = await fixture.render(await fixture.compile());
  await fixture.sidecar.call("shutdown");
  assert.match(
    html,
    /<body>callback,stream,handle,rename,copy,copy,copy<\/body>/u,
  );
});

test("a Vite base refuses a build that another process writes after the package loaded", async (context) => {
  const fixture = await makerFixture(
    context,
    `const load = () => require(path.join(root, "packages/local/dist/value.js"));
    export const color = { toString: load };`,
  );
  const dist = path.join(fixture.head, "packages/local/dist");
  const bundle = await fixture.compile();
  for (const color of ["navy", "teal"]) {
    await fs.rm(dist, { recursive: true, force: true });
    await write(path.join(dist, "value.js"), `module.exports = "${color}";`);
    await assert.rejects(fixture.render(bundle), {
      message: /packages\/local\/dist\/value\.js has no source in this side/,
    });
  }
  await fixture.sidecar.call("shutdown");
});

test("a PostCSS config of a Vite base loads another config with Vite", async (context) => {
  const fixture = await reviewFixture(context, "base");
  await fixture.write("src/review.mockup.ts", reviewPage('"entry"'));
  await fixture.write("tools/theme.ts", "export default { plugins: [] };");
  await fixture.write(
    "postcss.config.mjs",
    `import { loadConfigFromFile } from "vite";
    const file = import.meta.dirname + "/tools/theme.ts";
    const { config } = await loadConfigFromFile({ command: "build", mode: "test" }, file);
    await new Promise((resolve) => setTimeout(resolve, 50));
    export default config;`,
  );
  const { compiled } = await fixture.compile();
  await fixture.sidecar.call("shutdown");
  assert.deepEqual(
    Object.keys(compiled.metadataInputs).filter((file) =>
      file.includes("timestamp"),
    ),
    [],
  );
});
