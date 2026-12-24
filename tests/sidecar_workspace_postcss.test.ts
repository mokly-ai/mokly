import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import type { CssResult } from "../packages/mokly/src/generated/sidecar/CssResult.js";

import { link, nativeRoot, write } from "./helpers/native_resolution.js";
import {
  bundleParams,
  contextParams,
  cssParams,
  startSidecar,
} from "./helpers/sidecar.js";

test("a prepared PostCSS context runs the configured file in a workspace build folder", async (context) => {
  const root = await nativeRoot(context);
  await write(path.join(root, "package.json"), '{"name":"catalogue"}');
  await write(
    path.join(root, "dist/postcss.mjs"),
    "export default {plugins:[{postcssPlugin:'configured',Once(root){root.append({prop:'selected',value:'configured'})}}]};",
  );
  await write(
    path.join(root, "src/postcss.tsx"),
    "export default {plugins:[{postcssPlugin:'source',Once(root){root.append({prop:'selected',value:'source'})}}]};",
  );
  const moduleResolution = {
    ...bundleParams().moduleResolution,
    packageRoots: [root],
  };
  const params = cssParams({
    sourceRoot: root,
    postcss: "dist/postcss.mjs",
    moduleResolution,
    text: "a{}",
  });
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  await sidecar.call(
    "prepareContext",
    contextParams(bundleParams({ sourceRoot: root, moduleResolution }), {
      context: params.context,
      modules: [params.postcss],
    }),
  );
  const result = await sidecar.call<CssResult>("processCss", params);
  assert.match(result.text, /selected:\s*configured/);
  await sidecar.call("shutdown");
});

for (const [extension, parameter] of [
  ["tsx", "kind: string"],
  ["jsx", "kind"],
] as const) {
  test(`PostCSS imports and requires workspace plugins without build files through .${extension}`, async (context) => {
    const root = await nativeRoot(context);
    const pkg = path.join(root, "packages/local");
    await write(
      path.join(pkg, "package.json"),
      JSON.stringify({
        name: "workspace-local",
        exports: {
          "./static": "./dist/static.js",
          "./dynamic": "./dist/dynamic.js",
          "./plugin": "./dist/plugin.js",
        },
      }),
    );
    await write(
      path.join(pkg, "src/static.ts"),
      'export const label = "static";',
    );
    await write(
      path.join(pkg, `src/dynamic.${extension}`),
      `const React = { createElement: (${parameter}) => kind }; export const label = <dynamic />;`,
    );
    await write(
      path.join(pkg, "src/plugin.ts"),
      'export default ({label}) => ({postcssPlugin:"source", Once(root){root.append({prop:"selected",value:label})}});',
    );
    await link(pkg, path.join(root, "node_modules/workspace-local"));
    await write(
      path.join(root, "postcss.mjs"),
      `
    import {label} from "workspace-local/static";
    const {label: dynamic} = require(["workspace-local", "dynamic"].join("/"));
    export default {plugins: {"workspace-local/plugin": {label: label + "-" + dynamic}}};
  `,
    );

    const sidecar = startSidecar(context);
    await sidecar.call("hello");
    const result = await sidecar.call<CssResult>(
      "processCss",
      cssParams({
        sourceRoot: root,
        postcss: "postcss.mjs",
        moduleResolution: {
          ...bundleParams().moduleResolution,
          packageRoots: [root],
        },
        text: "a{}",
      }),
    );
    assert.match(result.text, /selected:\s*static-dynamic/);
    await sidecar.call("shutdown");
  });
}

test("a computed PostCSS require keeps an existing workspace build", async (context) => {
  const root = await nativeRoot(context);
  const pkg = path.join(root, "packages/local");
  await write(
    path.join(pkg, "package.json"),
    '{"name":"workspace-local","exports":"./dist/index.js"}',
  );
  await write(path.join(pkg, "dist/index.js"), 'module.exports = "built";');
  await write(path.join(pkg, "src/index.ts"), 'module.exports = "source";');
  await link(pkg, path.join(root, "node_modules/workspace-local"));
  await write(
    path.join(root, "postcss.mjs"),
    `
    const value = require(["workspace", "local"].join("-"));
    export default {plugins: [{postcssPlugin:"selected", Once(root) {
      root.append({prop:"selected", value});
    }}]};
  `,
  );

  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const result = await sidecar.call<CssResult>(
    "processCss",
    cssParams({
      sourceRoot: root,
      postcss: "postcss.mjs",
      moduleResolution: {
        ...bundleParams().moduleResolution,
        packageRoots: [root],
      },
      text: "a{}",
    }),
  );
  assert.match(result.text, /selected:\s*built/);
  await sidecar.call("shutdown");
});

test("a computed PostCSS require searches from a package root for a package and not for a relative file", async (context) => {
  const root = await nativeRoot(context);
  await write(path.join(root, "package.json"), '{"name":"catalogue"}');
  const tools = path.join(root, "tools/css");
  await write(path.join(tools, "node_modules/other/index.js"), "");
  await write(
    path.join(root, "tools/node_modules/installed/index.js"),
    'module.exports = "package";',
  );
  await write(path.join(tools, "helper.cjs"), 'module.exports = "unrelated";');
  await write(
    path.join(root, "config/postcss.mjs"),
    `
    const load = (name) => {
      try {
        return require(name);
      } catch (error) {
        return error.code;
      }
    };
    const value = ["installed", "./helper.cjs"].map(load).join(" ");
    export default {plugins: [{postcssPlugin:"selected", Once(root) {
      root.append({prop:"selected", value});
    }}]};
  `,
  );

  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const result = await sidecar.call<CssResult>(
    "processCss",
    cssParams({
      sourceRoot: root,
      postcss: "config/postcss.mjs",
      moduleResolution: {
        ...bundleParams().moduleResolution,
        packageRoots: [root, tools],
      },
      text: "a{}",
    }),
  );
  assert.match(result.text, /selected:\s*package MODULE_NOT_FOUND/);
  await sidecar.call("shutdown");
});

test("a computed PostCSS require can use an export that exists only in the base manifest", async (context) => {
  const root = await nativeRoot(context);
  const head = path.join(root, "head");
  const base = path.join(root, "base");
  const pkg = "packages/local";
  const name = "workspace-local";
  await write(
    path.join(head, pkg, "package.json"),
    JSON.stringify({ name, exports: "./index.cjs" }),
  );
  await write(
    path.join(base, pkg, "package.json"),
    JSON.stringify({
      name,
      exports: { "./plugin": { require: "./dist/plugin.cjs" } },
    }),
  );
  await write(
    path.join(base, pkg, "dist/plugin.cjs"),
    'module.exports = "base-build";',
  );
  await link(path.join(head, pkg), path.join(head, "node_modules", name));
  await write(
    path.join(base, "postcss.mjs"),
    `
    const value = require(["workspace-local", "plugin"].join("/"));
    export default {plugins: [{postcssPlugin:"selected", Once(root) {
      root.append({prop:"selected", value});
    }}]};
  `,
  );
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const result = await sidecar.call<CssResult>(
    "processCss",
    cssParams({
      sourceRoot: base,
      repositoryRoots: [head],
      moduleResolution: {
        ...bundleParams().moduleResolution,
        dependencyRoot: head,
        packageRoots: [head],
        sourcePackages: [{ [name]: false }],
      },
      text: "a{}",
    }),
  );
  assert.match(result.text, /selected:\s*base-build/);
  await sidecar.call("shutdown");
});
