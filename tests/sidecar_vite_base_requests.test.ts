import assert from "node:assert/strict";
import test from "node:test";

import {
  build,
  built,
  load,
  source,
  viteBase,
  working,
} from "./fixtures/vite_base_builds.js";
import { reviewPage } from "./fixtures/vite_review.js";

const exported = (side: string) => ({
  "packages/local/package.json": JSON.stringify({
    name: "lab-local",
    exports: side === "base" ? "./old.js" : "./new.js",
  }),
  "packages/local/old.js": `exports.label = "${side} old";`,
  "packages/local/new.js": `exports.label = "${side} new";`,
});

test("the manifest of the base selects the file of a package behind a name of an installed manifest", async (context) => {
  const fixture = await viteBase(
    context,
    'exports.value = () => require("#local").label;',
    {},
    exported,
  );
  const { body } = await fixture.show();
  await fixture.sidecar.call("shutdown");
  assert.equal(body, "base old");
});

test("the manifest of the base selects the file of a package that a Vite config imports by a computed name", async (context) => {
  const fixture = await viteBase(context, "", {}, exported);
  await fixture.write(
    "vite.config.mjs",
    `const name = ["lab", "local"].join("-");
     const { default: local } = await import(name);
     export default { define: { SETUP: JSON.stringify(local.label) } };`,
  );
  await fixture.write("src/review.mockup.ts", reviewPage("SETUP"));
  const { body } = await fixture.show();
  await fixture.sidecar.call("shutdown");
  assert.equal(body, "base old");
});

test("a changed package gets no build of the head through a name of its own manifest", async (context) => {
  const fixture = await viteBase(
    context,
    'exports.value = () => require("lab-local/entry").label;',
    built,
    (side) => ({
      "packages/local/package.json": JSON.stringify({
        name: "lab-local",
        exports: { ".": "./dist/index.js", "./entry": "./entry.js" },
        imports: { "#self": "lab-local" },
      }),
      "packages/local/entry.js": 'module.exports = require("#self");',
      [source]: side,
    }),
  );
  await assert.rejects(fixture.show(), {
    message: /differs; set moduleResolution\.sourcePackages for lab-local/u,
  });
  await fixture.sidecar.call("shutdown");
});

test("a package handles the missing build that the manifest of the base selects", async (context) => {
  const fixture = await viteBase(
    context,
    `exports.value = () => {
       try { return ${load}; } catch (error) { return error.code; }
     };`,
    built,
    (side) => ({
      "packages/local/package.json": JSON.stringify({
        name: "lab-local",
        main: side === "base" ? "dist/old.js" : "dist/index.js",
      }),
    }),
  );
  const { body } = await fixture.show();
  await fixture.sidecar.call("shutdown");
  assert.equal(body, "MODULE_NOT_FOUND");
});

test("a refused load that a package handles gives the files that decided it at each render", async (context) => {
  const fixture = await viteBase(
    context,
    `let renders = 0;
     exports.value = () => {
       if (!renders++) return "first";
       try { return ${load}; } catch (error) { return error.code; }
     };`,
    { ...built, ".gitignore": "node_modules\n" },
  );
  const first = await fixture.show();
  assert.equal(first.body, "first");
  assert.ok(!first.rendered.includes(working(build)));
  const second = await fixture.show();
  await fixture.sidecar.call("shutdown");
  assert.equal(second.body, "MODULE_NOT_FOUND");
  for (const file of [build, ".gitignore"])
    assert.ok(second.rendered.includes(working(file)), file);
});
