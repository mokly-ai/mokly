import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

import type { CssResult } from "../packages/mokly/src/generated/sidecar/CssResult.js";

import { link, nativeRoot, write } from "./helpers/native_resolution.js";
import { bundleParams, cssParams, startSidecar } from "./helpers/sidecar.js";

const plugin = `import { address } from "./sub/helper.mjs";
const resolve = (name) => {
  try { return import.meta.resolve?.(name); } catch (error) { return error.code; }
};
const values = async () => [
  ...["./value.mjs?v=1", "./absent.mjs", "installed", "only-import", "installed/absent",
    "absent-package", "#own", "#installed", "workspace", "workspace/build", "workspace/moved", "workspace/removed", "unbuilt", "installed/folder", "fs",
    new URL("value.mjs", import.meta.url)].map(resolve),
  address("./beside.mjs"),
  ...await Promise.all(["./value.mjs", "only-import", "workspace"].map(
    async (name) => (await import(import.meta.resolve(name))).value)),
];
export default { postcssPlugin: "address", async Once(root) {
  const text = JSON.stringify(await values());
  root.append({ prop: "address", value: Buffer.from(text).toString("hex") });
} };`;

/** The files that a commit holds, apart from the installed packages. */
async function writeSources(root: string, side: string): Promise<void> {
  const exported = side === "base" ? "./old.js" : "./new.js";
  const own =
    side === "base"
      ? { "./moved": "./absent.js" }
      : { "./moved": "./new.js", "./removed": "./new.js" };
  for (const [file, source] of Object.entries({
    "package.json": JSON.stringify({
      name: "project",
      imports: {
        "#own": "./value.mjs",
        "#installed": ["file:///absent", "installed"],
      },
    }),
    "value.mjs": `export const value = "${side}";`,
    "sub/helper.mjs":
      "export const address = (name) => import.meta.resolve(name);",
    "sub/beside.mjs": "",
    "plugin.mjs": plugin,
    "bundled.mjs":
      'import plugin from "./plugin.mjs"; export default { plugins: [plugin] };',
    "required.mjs":
      'const name = "./plugin.mjs"; export default { plugins: [require(name).default] };',
    "packages/workspace/package.json": JSON.stringify({
      name: "workspace",
      type: "module",
      exports: { ".": exported, "./build": "./dist/build.js", ...own },
    }),
    "packages/unbuilt/package.json":
      '{"name":"unbuilt","main":"./dist/index.js"}',
    "packages/unbuilt/src/index.ts": "",
    "packages/workspace/old.js": 'export const value = "old";',
    "packages/workspace/new.js": 'export const value = "new";',
    "packages/workspace/src/build.ts": "",
  }))
    await write(path.join(root, file), source);
}

test("a PostCSS module resolves addresses as Node does and on its own side", async (context) => {
  const root = await nativeRoot(context);
  const head = path.join(root, "head");
  const base = path.join(root, "base");
  await writeSources(head, "head");
  await writeSources(base, "base");
  const installed = path.join(head, "node_modules");
  for (const [file, source] of Object.entries({
    "installed/package.json": JSON.stringify({
      name: "installed",
      exports: {
        ".": { import: "./import.mjs", require: "./require.cjs" },
        "./absent": "./absent.mjs",
        "./folder": "./folder/",
      },
    }),
    "installed/import.mjs": "",
    "installed/require.cjs": "",
    "installed/folder/file.css": "",
    "only-import/package.json": JSON.stringify({
      name: "only-import",
      type: "module",
      exports: { import: "./index.js" },
    }),
    "only-import/index.js": 'export const value = "installed";',
  }))
    await write(path.join(installed, file), source);
  const workspace = "packages/workspace";
  for (const name of ["workspace", "unbuilt"])
    await link(path.join(head, "packages", name), path.join(installed, name));

  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  for (const side of ["head", "base"])
    for (const postcss of ["bundled.mjs", "required.mjs"]) {
      const sourceRoot = path.join(root, side);
      const url = (file: string) =>
        pathToFileURL(path.join(sourceRoot, file)).href;
      const own = (file: string) =>
        pathToFileURL(path.join(installed, file)).href;
      const result = await sidecar.call<CssResult>(
        "processCss",
        cssParams({
          context: side + postcss,
          sourceRoot,
          repositoryRoots: [head],
          postcss,
          moduleResolution: {
            ...bundleParams().moduleResolution,
            dependencyRoot: head,
            packageRoots: [head],
          },
          text: "a{}",
        }),
      );
      const exported = side === "base" ? "old" : "new";
      const text = /address:\s*(\w+)/.exec(result.text)?.[1] ?? "";

      assert.deepEqual(
        JSON.parse(Buffer.from(text, "hex").toString()),
        [
          `${url("value.mjs")}?v=1`,
          url("absent.mjs"),
          own("installed/import.mjs"),
          own("only-import/index.js"),
          own("installed/absent.mjs"),
          "ERR_MODULE_NOT_FOUND",
          url("value.mjs"),
          own("installed/import.mjs"),
          url(`${workspace}/${exported}.js`),
          url(`${workspace}/src/build.ts`),
          url(`${workspace}/${side === "base" ? "absent" : "new"}.js`),
          side === "base"
            ? "ERR_PACKAGE_PATH_NOT_EXPORTED"
            : url(`${workspace}/new.js`),
          url("packages/unbuilt/src/index.ts"),
          `${own("installed/folder")}/`,
          "node:fs",
          url("value.mjs"),
          url("sub/beside.mjs"),
          side,
          "installed",
          exported,
        ],
        `${postcss} on the ${side}`,
      );
      assert.ok(
        result.dependencies.some(
          ({ path: file }) => file === path.join(sourceRoot, "value.mjs"),
        ),
      );
    }
  await sidecar.call("shutdown");
});

test("import.meta.resolve of a PostCSS module takes a URL object as its importer", async (context) => {
  const root = await nativeRoot(context);
  const plugin = (name: string) => `export default {
    postcssPlugin: "importer",
    Once(root) {
      const importer = new URL("./sub/importer.mjs", import.meta.url);
      const other = new (class extends URL {
        toString() { return importer.href; }
      })("https://example.com/");
      const same = ["./beside.mjs", "package", "#own"].every((name) =>
        import.meta.resolve(name, importer) ===
          import.meta.resolve(name, importer.href));
      const urls = [importer, other].map((value) =>
        import.meta.resolve("./beside.mjs", value));
      let code;
      try { import.meta.resolve("./beside.mjs", 5); } catch (error) { code = error.code; }
      const value = same && code === "ERR_INVALID_ARG_TYPE" &&
        urls.every((url) => url === new URL("./sub/beside.mjs", import.meta.url).href);
      root.append({ prop: "${name}", value: String(value) });
    },
  };`;
  const installed = "node_modules/package";
  for (const [file, source] of Object.entries({
    "package.json": JSON.stringify({ imports: { "#own": "./bundled.mjs" } }),
    "bundled.mjs": plugin("bundled"),
    "required.mjs": plugin("required"),
    "postcss.mjs": `import bundled from "./bundled.mjs";
      import installed from "package";
      const name = ["./required.mjs"][0];
      export default { plugins: [bundled, require(name).default, installed] };`,
    [`${installed}/package.json`]: JSON.stringify({
      name: "package",
      type: "module",
      exports: "./index.js",
      imports: { "#own": "./index.js" },
    }),
    [`${installed}/index.js`]: plugin("installed"),
  }))
    await write(path.join(root, file), source);

  const sidecar = startSidecar(context, undefined, {
    ...process.env,
    NODE_OPTIONS: "--experimental-import-meta-resolve",
  });
  await sidecar.call("hello");
  const { text } = await sidecar.call<CssResult>(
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
  await sidecar.call("shutdown");

  assert.deepEqual(
    [...text.matchAll(/(\w+):\s*(true|false)/g)].map(([, ...row]) => row),
    [
      ["bundled", "true"],
      ["required", "true"],
      ["installed", "true"],
    ],
  );
});
