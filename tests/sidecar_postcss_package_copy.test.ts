import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import type { CssResult } from "../packages/mokly/src/generated/sidecar/CssResult.js";

import { link, nativeRoot, write } from "./helpers/native_resolution.js";
import { bundleParams, cssParams, startSidecar } from "./helpers/sidecar.js";

const plugin = `export default {
  postcssPlugin: "copies",
  async Once(root, { postcss }) {
    const code = (error) => error.code ?? error.name;
    const value = [
      (await import("parse5")).label,
      await import("parse5/added").then(({ label }) => label, code),
      (await import("esbuild")).label,
      (await import("postcss")).default === postcss,
      typeof (await import("@babel/parser")).parse,
      await import("absent-package").catch(code),
      await import("json-schema-to-ts").catch(code),
      await import("esbuild", 1).catch(code),
    ].join("_");
    root.append({ prop: "copies", value });
  },
};`;

test("a required PostCSS module imports the packages of its project before those of Mokly", async (context) => {
  const root = await nativeRoot(context);
  const head = path.join(root, "head");
  const installed = (name: string) => path.join(head, "node_modules", name);
  for (const side of ["head", "base"])
    for (const [file, source] of Object.entries({
      "postcss.mjs": `const name = ["./plugin.mjs"][0];
        export default { plugins: [require(name).default] };`,
      "plugin.mjs": plugin,
      "packages/parse5/package.json": JSON.stringify({
        name: "parse5",
        type: "module",
        exports: {
          ".": "./index.js",
          ...(side === "head" && { "./added": "./index.js" }),
        },
      }),
      "packages/broken/package.json":
        '{ "name": "json-schema-to-ts", "type": "module", "exports": "./index.js" }',
      "packages/broken/index.js": "export const = 1;",
      "packages/parse5/index.js": `export const label = "${side}";`,
    }))
      await write(path.join(root, side, file), source);
  await link(path.join(head, "packages/parse5"), installed("parse5"));
  await link(
    path.join(head, "packages/broken"),
    installed("json-schema-to-ts"),
  );
  for (const name of ["esbuild", "postcss"]) {
    await write(
      path.join(installed(name), "package.json"),
      JSON.stringify({ name, type: "module", exports: "./index.js" }),
    );
    await write(
      path.join(installed(name), "index.js"),
      'export const label = "project"; export default label;',
    );
  }

  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  for (const [side, added] of [
    ["head", "head"],
    ["base", "ERR_PACKAGE_PATH_NOT_EXPORTED"],
  ] as const) {
    const { text } = await sidecar.call<CssResult>(
      "processCss",
      cssParams({
        context: side,
        sourceRoot: path.join(root, side),
        repositoryRoots: [head],
        postcss: "postcss.mjs",
        moduleResolution: {
          ...bundleParams().moduleResolution,
          dependencyRoot: head,
          packageRoots: [head],
        },
        text: "a{}",
      }),
    );
    assert.equal(
      /copies:\s*(\w+)/.exec(text)?.[1],
      `${side}_${added}_project_true_function_ERR_MODULE_NOT_FOUND_SyntaxError_TypeError`,
    );
  }
  await sidecar.call("shutdown");
});
