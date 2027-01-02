import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import type { CssResult } from "../packages/mokly/src/generated/sidecar/CssResult.js";

import { nativeRoot, write } from "./helpers/native_resolution.js";
import { bundleParams, cssParams, startSidecar } from "./helpers/sidecar.js";

test("a computed PostCSS import gives the names of a CommonJS file", async (context) => {
  const root = await nativeRoot(context);
  for (const [file, source] of Object.entries({
    "names.cjs": 'exports.label = "label"; exports.default = "own";',
    "hidden.cjs":
      'Object.defineProperty(exports, "label", { value: "hidden" });',
    "getter.cjs":
      'module.exports = { get label() { return "getter"; }, get broken() { throw new Error(); } };',
    "plugin.cjs":
      "module.exports = function plugin() {}; module.exports.postcss = true;",
    "list.cjs": 'module.exports = ["item"];',
    "then.cjs": 'exports.label = "then"; exports.then = () => {};',
    "own.cjs":
      'Object.defineProperty(exports, "name", { value: "name" }); exports["01"] = "index";',
    "proxy.cjs":
      'module.exports = new Proxy({ label: "raw" }, { get: () => "proxy" });',
    "refused.cjs":
      'module.exports = new Proxy({}, { ownKeys() { throw new Error(); }, get: () => "refused" });',
    "postcss.mjs": `const load = (name) => import(["./", name, ".cjs"].join(""));
      const names = await load("names");
      const plugin = await load("plugin");
      const list = await load("list");
      const value = [
        names.label,
        names.default.default,
        (await load("hidden")).label,
        (await load("getter")).label,
        (await load("getter")).broken,
        plugin.postcss,
        plugin.default.name,
        plugin.name,
        list.default[0],
        list[0],
        (await load("then")).label,
        typeof (await load("then")).default.then,
        (await load("own")).name,
        (await load("own"))["01"],
        (await load("proxy")).label,
        (await load("refused")).default.label,
        names === (await load("names")),
        Object.prototype.toString.call(names).slice(8, -1),
      ].join("_");
      export default { plugins: [{ postcssPlugin: "names", Once(root) {
        root.append({ prop: "names", value });
      } }] };`,
  }))
    await write(path.join(root, file), source);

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
  await sidecar.call("shutdown");

  assert.equal(
    /names:\s*(\w+)/.exec(result.text)?.[1],
    "label_own_hidden_getter__true_plugin__item__then_function_name_index_proxy_refused_true_Module",
  );
});
