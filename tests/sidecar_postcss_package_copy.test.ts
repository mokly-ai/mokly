import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import type { CssResult } from "../packages/mokly/src/generated/sidecar/CssResult.js";

import { link, nativeRoot, write } from "./helpers/native_resolution.js";
import { bundleParams, cssParams, startSidecar } from "./helpers/sidecar.js";

const plugin = `export default {
  postcssPlugin: "copies",
  async Once(root, { postcss }) {
    const value = [
      (await import("parse5")).label,
      (await import("esbuild")).label,
      (await import("postcss")).default === postcss,
      typeof (await import("@babel/parser")).parse,
      await import("absent-package").catch((error) => error.code),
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
      "packages/parse5/package.json":
        '{ "name": "parse5", "type": "module", "exports": "./index.js" }',
      "packages/parse5/index.js": `export const label = "${side}";`,
    }))
      await write(path.join(root, side, file), source);
  await link(path.join(head, "packages/parse5"), installed("parse5"));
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
  for (const side of ["head", "base"]) {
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
      `${side}_project_true_function_ERR_MODULE_NOT_FOUND`,
    );
  }
  await sidecar.call("shutdown");
});
