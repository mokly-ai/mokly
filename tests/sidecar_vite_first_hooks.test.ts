import assert from "node:assert/strict";
import nodeModule from "node:module";
import test from "node:test";

import { placeFirst } from "../packages/mokly/dist/sidecar/vite-first-hooks.js";

test("the first hooks see the answer of a later hook, and a package that replaced registerHooks still gets it", async () => {
  const calls: string[] = [];
  const register = nodeModule.registerHooks;
  nodeModule.registerHooks = (options) => {
    calls.push("package");
    return register(options);
  };
  placeFirst({
    resolve(name, context, next) {
      const result = next(name, context);
      calls.push(result.url);
      return result;
    },
  });
  const url = "data:text/javascript,export default 1";
  const hooks = nodeModule.registerHooks({
    resolve: (name, context, next) =>
      name === "virtual" ? { url, shortCircuit: true } : next(name, context),
  });
  const name = "virtual";
  const loaded = (await import(name)) as { default: number };
  hooks.deregister();
  assert.equal(loaded.default, 1);
  assert.deepEqual(calls, ["package", url]);
});
