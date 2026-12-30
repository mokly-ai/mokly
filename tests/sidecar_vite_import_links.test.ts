import assert from "node:assert/strict";
import test from "node:test";

import { importLinks, used } from "./helpers/import_links.js";

test("a Vite bundle names each way of an import through a link", async (context) => {
  const links = await importLinks(
    context,
    {
      "tsconfig.json": JSON.stringify({
        compilerOptions: {
          allowJs: true,
          paths: {
            "@lib/*": ["./mapped/*"],
            "@two/*": ["./first/*", "./lib/*"],
            local: ["./kept/index.mjs"],
          },
        },
        include: ["**/*"],
      }),
      "vite.config.mjs": `export default { resolve: {
        alias: { "@alias": import.meta.dirname + "/aliased" },
        tsconfigPaths: true,
      } };`,
      "direct.mjs": `export { default as a } from "./lib/a.js";
export { default } from "@two/b.js";`,
      "entry.mjs": `console.log(import.meta.glob("./globbed/*.js", { eager: true }));
${used([
  "./relative/a",
  "./alias.js",
  "@alias/a.js",
  "@lib/b.js",
  "/url/a.js",
  "./raw/skin.css?raw",
  "./direct.mjs",
  "local",
])}`,
    },
    {
      relative: "lib",
      kept: "vendor/local",
      globbed: "lib",
      aliased: "lib",
      mapped: "lib",
      first: "lib",
      url: "lib",
      raw: "lib",
    },
    { vite: true },
  );
  assert.deepEqual(links, [
    "alias.js",
    "aliased/a.js",
    "globbed/a.js",
    "globbed/b.js",
    "globbed/c.js",
    "globbed/d.js",
    "globbed/e.js",
    "mapped/b.js",
    "raw/skin.css",
    "relative/a.js",
    "url/a.js",
  ]);
});

test("only the way that Vite used names a link", async (context) => {
  const links = await importLinks(
    context,
    {
      "package.json": JSON.stringify({
        imports: {
          "#inactive": { never: "./inactive/a.js", default: "./lib/a.js" },
          "#active": { never: "./lib/a.js", default: "./active/c.js" },
        },
      }),
      "tsconfig.json": JSON.stringify({
        compilerOptions: {
          paths: {
            "@plugin": ["./mapped/a.js"],
            "@next": ["./next/e.js", "./lib/e.js"],
          },
        },
      }),
      "vite.config.mjs": `let compiled = false;
export default {
  resolve: {
    alias: [{
      find: "@alias",
      replacement: import.meta.dirname + "/lib/a.js",
      customResolver(file) {
        if (compiled) throw new Error("a lookup after the compile");
        return file;
      },
    }],
  },
  plugins: [{
    name: "vite-tsconfig-paths",
    enforce: "pre",
    resolveId(id, importer, options) {
      const file = { "@changed": "changed/c.js", "@next": "next/e.js" }[id];
      if (file)
        return this.resolve(import.meta.dirname + "/" + file, importer, {
          ...options,
          skipSelf: true,
        });
    },
  }, {
    name: "consumer",
    enforce: "pre",
    resolveId: (id) =>
      id === "@plugin"
        ? import.meta.dirname + "/lib/a.js"
        : id === "./answered/d.js"
          ? import.meta.dirname + "/lib/d.js"
          : undefined,
    async transform(code, id) {
      if (id.endsWith("/last.mjs")) compiled = true;
      if (!id.endsWith("/entry.mjs")) return;
      await this.resolve("./probed/a.js", id);
      await this.resolve("./named/b.js", id);
    },
  }],
};`,
      "last.mjs": "export default 1;",
      "entry.mjs": `// ./named/b.js
${used(["#inactive", "#active", "@alias", "@plugin", "@changed", "@next", "./answered/d.js", "./lib/b.js", "./last.mjs"])}`,
    },
    {
      active: "lib",
      answered: "lib",
      changed: "lib",
      next: "lib",
      inactive: "lib",
      mapped: "lib",
      named: "lib",
      probed: "lib",
    },
    { vite: true },
  );
  assert.deepEqual(links, ["active/c.js", "changed/c.js"]);
});
