import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { Definitions } from "../packages/mokly/src/generated/sidecar/Definitions.js";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { link, write } from "./helpers/native_resolution.js";

const linked = ["counter", "values"];

/** Two installed packages that load the packages of the repository through Node. */
async function installedPackages(
  context: TestContext,
  side: "head" | "base",
  env?: NodeJS.ProcessEnv,
) {
  const fixture = await reviewFixture(context, side, "vite", env);
  const [head] = fixture.params.repositoryRoots;
  assert.ok(head);
  fixture.params.moduleResolution.packageRoots.unshift(head);
  const modules = path.join(head, "node_modules");
  await fs.unlink(modules);
  for (const name of ["vite", "react", "react-dom"])
    await link(path.resolve("node_modules", name), path.join(modules, name));
  for (const name of linked)
    await link(path.join(head, "packages", name), path.join(modules, name));
  await write(
    path.join(modules, "third/index.js"),
    'module.exports = "third";',
  );
  await write(
    path.join(modules, "required/index.js"),
    `exports.counter = require(["coun", "ter"].join(""));
     exports.value = require("values/value");`,
  );
  await write(
    path.join(modules, "imported/package.json"),
    '{ "type": "module", "exports": "./index.js" }',
  );
  await write(
    path.join(modules, "imported/index.js"),
    `export { default as counter } from "counter";
     export const { default: value } = await import("values/value");`,
  );
  // Node looks up a private import from the folder of the manifest, not of the importer.
  await write(
    path.join(head, "packages/counter/src/node_modules/third/index.js"),
    'module.exports = "nested";',
  );
  const sides = { [head]: "head", [fixture.root]: side };
  for (const [root, text] of Object.entries(sides)) {
    await write(
      path.join(root, "packages/counter/package.json"),
      JSON.stringify({
        name: "counter",
        main: "src/index.js",
        imports: {
          "#third": ["../invalid", root === fixture.root ? "third" : "absent"],
        },
      }),
    );
    await write(
      path.join(root, "packages/counter/src/index.js"),
      `const { inner } = require("./inner");
       let count = 0;
       exports.React = require("react");
       exports.next = () => [inner, require("#third"), ++count].join("-");`,
    );
    await write(
      path.join(root, "packages/counter/src/inner.js"),
      `exports.inner = ${JSON.stringify(text)};`,
    );
    await write(
      path.join(root, "packages/values/package.json"),
      '{ "name": "values", "exports": { "./value": "./dist/value.js" } }',
    );
  }
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage(
      `[required.value, imported.value, required.counter.next(), imported.counter.next(), required.counter.React === React].join()`,
      `import React from "react";
       import required from "required";
       import * as imported from "imported";`,
    ),
  );
  const values = (root: string, file: string, text: string) =>
    write(path.join(root, "packages/values", file), text);
  await values(head, "dist/value.js", 'module.exports = "head value";');
  return { ...fixture, head, values };
}

for (const [side, body] of [
  ["head", "head value,head value,head-third-1,head-third-2,true"],
  ["base", "base value,base value,base-third-1,base-third-2,true"],
] as const)
  test(`installed packages load the repository files of the Vite ${side} once`, async (context) => {
    const fixture = await installedPackages(context, side);
    if (side === "base")
      await fixture.values(
        fixture.root,
        "dist/value.js",
        'module.exports = "base value";',
      );
    const result = await fixture.render(await fixture.compile());
    await fixture.sidecar.call("shutdown");
    assert.match(result.html, new RegExp(`<body>${body}</body>`));
  });

test("a package that the Vite setup of a base loads first keeps its repository files", async (context) => {
  const fixture = await installedPackages(context, "base");
  await write(
    path.join(fixture.head, "node_modules/relative/package.json"),
    '{ "name": "relative" }',
  );
  await write(
    path.join(fixture.head, "node_modules/relative/index.js"),
    'exports.next = require("../../packages/counter").next;',
  );
  await fixture.values(
    fixture.root,
    "dist/value.js",
    'module.exports = `base ${require("third")}`;',
  );
  const load = 'import relative from "relative";';
  await fixture.write(
    "vite.config.mjs",
    `import fs from "node:fs"; import { registerHooks } from "node:module"; ${load}
     registerHooks({ load: (url, context, next) => url.endsWith("/dist/value.js")
       ? { format: "commonjs", source: fs.readFileSync(new URL(url), "utf8"), shortCircuit: true }
       : next(url, context) });
     export default { define: { SETUP: JSON.stringify(relative.next()) } };`,
  );
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage(
      "[SETUP, relative.next(), imported.value].join()",
      `${load} import * as imported from "imported";`,
    ),
  );
  const bundle = await fixture.compile();
  const { repositoryLoads } = await fixture.sidecar.call<Definitions>(
    "describe",
    bundle,
  );
  const { html } = await fixture.render(bundle);
  await fixture.sidecar.call("shutdown");
  assert.match(html, /<body>base-third-1,base-third-2,base third<\/body>/);
  assert.deepEqual(names(repositoryLoads), {
    "node_modules/relative/index.js": [
      "packages/counter/src/index.js",
      "packages/counter/src/inner.js",
    ],
    "node_modules/imported/index.js": [
      "packages/counter/src/index.js",
      "packages/counter/src/inner.js",
      "packages/values/dist/value.js",
    ],
  });
});

test("a Vite base maps the package links that Node preserves, in each folder graph and generation", async (context) => {
  const fixture = await installedPackages(context, "base", {
    ...process.env,
    NODE_OPTIONS: "--preserve-symlinks",
  });
  await fixture.values(
    fixture.root,
    "dist/value.js",
    'module.exports = "base value";',
  );
  const [first, second] = ["src/review.mockup.ts", "site/other.mockup.ts"];
  fixture.params.parts = [{ dir: "." }, { dir: "site" }];
  fixture.params.entryFiles = [first, second];
  fixture.params.fileParts = { [first]: 0, [second]: 1 };
  await fixture.write(second, reviewPage('"other"'));
  for (const suffix of ["", " again"]) {
    await fixture.write(
      first,
      reviewPage(
        `required.value + "${suffix}"`,
        'import required from "required";',
      ),
    );
    const bundle = await fixture.compile();
    const { repositoryLoads } = await fixture.sidecar.call<Definitions>(
      "describe",
      bundle,
    );
    const { html } = await fixture.render(bundle);
    assert.match(html, new RegExp(`<body>base value${suffix}</body>`));
    assert.deepEqual(names(repositoryLoads), {
      "node_modules/required/index.js": [
        "packages/counter/src/index.js",
        "packages/counter/src/inner.js",
        "packages/values/dist/value.js",
      ],
    });
  }
  await fixture.sidecar.call("shutdown");
});

function names(loads: Record<string, Record<string, string>> = {}) {
  return Object.fromEntries(
    Object.entries(loads).map(([name, files]) => [name, Object.keys(files)]),
  );
}

for (const side of ["head", "base"] as const)
  test(`a repository file of the Vite ${side} keeps its own lookup options and the selected React`, async (context) => {
    const fixture = await installedPackages(context, side, {
      ...process.env,
      NODE_OPTIONS: "--preserve-symlinks --conditions=require",
    });
    const modules = path.join(fixture.head, "node_modules");
    const other = path.join(fixture.head, "other");
    await write(
      path.join(other, "node_modules/third/index.js"),
      'module.exports = "chosen";',
    );
    await write(
      path.join(modules, "dual/package.json"),
      '{ "exports": { "import": "./index.mjs", "require": "./index.cjs" } }',
    );
    await write(path.join(modules, "dual/index.mjs"), 'export default "esm";');
    await write(
      path.join(modules, "dual/index.cjs"),
      'module.exports = "cjs";',
    );
    const react = path.join(modules, "react-copy");
    await fs.cp(path.resolve("node_modules/react"), react, { recursive: true });
    const alias = JSON.stringify(path.join(react, "index.js"));
    await fixture.write(
      "vite.config.mjs",
      `export default { resolve: { alias: [{ find: /^react$/, replacement: ${alias} }] } };`,
    );
    for (const root of new Set([fixture.head, fixture.root])) {
      const values = (file: string, text: string) =>
        fixture.values(root, file, text);
      await values("dist/value.js", 'module.exports = require("./inner");');
      await values(
        "dist/inner.js",
        `exports.React = require("react");
         exports.third = require(require.resolve("third", { paths: [${JSON.stringify(other)}] }));
         exports.dual = import("./dual.mjs");`,
      );
      await values("dist/dual.mjs", 'export { default } from "dual";');
    }
    await fixture.write(
      "src/review.mockup.ts",
      reviewPage(
        "[value.third, dual, value.React === React].join()",
        `import React from "react"; import { value } from "required";
         const { default: dual } = await value.dual;`,
      ),
    );
    const { html } = await fixture.render(await fixture.compile());
    await fixture.sidecar.call("shutdown");
    assert.match(html, /<body>chosen,esm,true<\/body>/);
  });

test("an installed package loads the source of a build that the Vite base lacks", async (context) => {
  const fixture = await installedPackages(context, "base");
  await fixture.values(
    fixture.root,
    "src/value.js",
    'module.exports = "base source";',
  );
  const result = await fixture.render(await fixture.compile());
  await fixture.sidecar.call("shutdown");
  assert.match(result.html, /<body>base source,base source,base-third-1,/);
});

for (const [source, message] of [
  [
    "source/value.js",
    "node_modules/required/index.js: module packages/values/dist/value.js has no source in this side; set moduleResolution.sourcePackages for values",
  ],
  [
    "src/value.tsx",
    "node_modules/required/index.js: module packages/values/dist/value.js has no build in this side, and Node cannot load its source packages/values/src/value.tsx",
  ],
] as const)
  test(`an installed package never loads the head file for a base with only ${source}`, async (context) => {
    const fixture = await installedPackages(context, "base");
    await fixture.values(fixture.root, source, "export default 1;");
    const bundle = await fixture.compile();
    await assert.rejects(fixture.render(bundle), {
      code: "bundle-failed",
      message,
    });
    await fixture.sidecar.call("shutdown");
  });
