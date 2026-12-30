import assert from "node:assert/strict";
import test from "node:test";

import { importLinks, used } from "./helpers/import_links.js";

test("an esbuild bundle names each way of an import through a link", async (context) => {
  const links = await importLinks(
    context,
    {
      "package.json": '{"name":"app","imports":{"#own/*":"./hash/*"}}',
      "tsconfig.json": JSON.stringify({
        compilerOptions: {
          paths: { "@lib/*": ["./none/*", "./mapped/*"] },
        },
      }),
      "entry.mjs": `${used(["./relative/a", "./alias.js", "@lib/b.js", "#own/a.js", "./one/b"])}
import "./style/skin.css";
export const load = (name) => import(\`./template/\${name}.js\`);`,
    },
    {
      relative: "lib",
      mapped: "lib",
      hash: "lib",
      one: "two",
      two: "lib",
      style: "lib",
      template: "lib",
    },
  );
  assert.deepEqual(links, [
    "alias.js",
    "hash/a.js",
    "mapped/b.js",
    "one/b.js",
    "relative/a.js",
    "style/skin.css",
    "template/a.js",
    "template/b.js",
    "template/c.js",
    "template/d.js",
    "template/e.js",
    "two/b.js",
  ]);
});

test("an import that needs no link of the repository names none", async (context) => {
  const links = await importLinks(
    context,
    {
      "tsconfig.json": JSON.stringify({
        compilerOptions: {
          paths: {
            "@lib/*": ["./first/*", "./lib/*"],
            local: ["./packages/ui"],
          },
        },
      }),
      "entry.ts": `${used(["./lib/a.js", "@lib/b.js", "local", "./node_modules/local"])}
import type { Text } from "./typed/types";
export const text: Text = "";`,
    },
    { first: "lib", typed: "lib", unused: "lib" },
    { entryFiles: ["entry.ts"] },
  );
  assert.equal(links, undefined);
});

test("only the way that esbuild used names a link", async (context) => {
  const links = await importLinks(
    context,
    {
      "package.json": JSON.stringify({
        name: "app",
        exports: { "./own": "./lib/a.js" },
        imports: {
          "#inactive": { never: "./inactive/a.js", default: "./lib/a.js" },
          "#active": { never: "./lib/a.js", default: "./active/a.js" },
        },
      }),
      "tsconfig.json": JSON.stringify({
        compilerOptions: {
          paths: {
            "app/own": ["./own/a.js"],
            "closed/*": ["./shut/*"],
            alias: ["./aliased/index.mjs"],
            changed: ["./changed/b.js", "./other/b.js"],
            earlier: ["./earlier/b.js", "./other/b.js", "./lib/b.js"],
          },
        },
      }),
      "vendor/closed/package.json": '{"name":"closed","exports":"./main.js"}',
      "vendor/closed/hidden.js": "export default 1;",
      "other/b.js": "export default 2;",
      "main/package.json": '{"main":"../lib/b.js","module":"../field/b.js"}',
      "entry.mjs": used([
        "#inactive",
        "#active",
        "app/own",
        "closed/hidden.js",
        "local?text",
        "changed",
        "earlier",
        "./main",
      ]),
    },
    {
      active: "lib",
      aliased: "vendor/local",
      changed: "lib",
      earlier: "lib",
      field: "lib",
      inactive: "lib",
      own: "lib",
      shut: "vendor/closed",
      "node_modules/closed": "vendor/closed",
    },
    {},
    { aliases: { local: "alias" } },
  );
  assert.deepEqual(links, [
    "active/a.js",
    "changed/b.js",
    "earlier/b.js",
    "shut/hidden.js",
  ]);
});
