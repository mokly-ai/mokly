import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BundleParams } from "../packages/mokly/src/generated/sidecar/BundleParams.js";
import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";

import {
  link,
  nativeParams,
  nativeRoot,
  packageAt,
  write,
} from "./helpers/native_resolution.js";
import { startSidecar } from "./helpers/sidecar.js";

/** The import links of a project whose folder `lib` has each module. */
async function importLinks(
  context: TestContext,
  files: Record<string, string>,
  folders: Record<string, string>,
  overrides: Partial<BundleParams> = {},
  resolution: Partial<BundleParams["moduleResolution"]> = {},
): Promise<string[] | undefined> {
  const root = await nativeRoot(context);
  for (const name of ["a", "b"])
    await write(path.join(root, `lib/${name}.js`), 'export default "text";');
  await write(path.join(root, "lib/types.ts"), "export type Text = string;");
  await write(path.join(root, "lib/skin.css"), "p { color: red }");
  for (const [file, text] of Object.entries(files))
    await write(path.join(root, file), text);
  for (const [file, target] of Object.entries(folders))
    await link(path.join(root, target), path.join(root, file));
  await link(path.join(root, "lib/a.js"), path.join(root, "alias.js"), "file");
  await packageAt(
    path.join(root, "vendor/local"),
    "local",
    "export default 1;",
  );
  await link(path.join(root, "vendor/local"), path.join(root, "packages/ui"));
  await link(
    path.join(root, "packages/ui"),
    path.join(root, "node_modules/local"),
  );
  await link(
    path.resolve("node_modules/vite"),
    path.join(root, "node_modules/vite"),
  );
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const { compiled } = await sidecar.call<BundleResult>(
    "bundle",
    nativeParams(root, overrides, {
      packageRoots: [root, path.resolve(".")],
      ...resolution,
    }),
  );
  return compiled.importLinks;
}

const used = (specifiers: readonly string[]) =>
  specifiers
    .map(
      (name, index) =>
        `import value${index} from ${JSON.stringify(name)}; console.log(value${index});`,
    )
    .join("\n");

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
      "entry.mjs": `console.log(import.meta.glob("./globbed/*.js", { eager: true }));
${used([
  "./relative/a",
  "./alias.js",
  "@alias/a.js",
  "@lib/b.js",
  "@two/b.js",
  "/url/a.js",
  "./raw/skin.css?raw",
  "./lib/a.js",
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
    "mapped/b.js",
    "raw/skin.css",
    "relative/a.js",
    "url/a.js",
  ]);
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
        "./main",
      ]),
    },
    {
      active: "lib",
      aliased: "vendor/local",
      changed: "lib",
      field: "lib",
      inactive: "lib",
      own: "lib",
      shut: "vendor/closed",
      "node_modules/closed": "vendor/closed",
    },
    {},
    { aliases: { local: "alias" } },
  );
  assert.deepEqual(links, ["active/a.js", "changed/b.js", "shut/hidden.js"]);
});

test("only the way that Vite used names a link", async (context) => {
  const links = await importLinks(
    context,
    {
      "package.json": JSON.stringify({
        imports: {
          "#inactive": { never: "./inactive/a.js", default: "./lib/a.js" },
          "#active": { never: "./lib/a.js", default: "./active/a.js" },
        },
      }),
      "tsconfig.json": JSON.stringify({
        compilerOptions: { paths: { "@plugin": ["./mapped/a.js"] } },
        include: ["lib/**/*"],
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
    tsconfigPaths: true,
  },
  plugins: [{
    name: "consumer",
    enforce: "pre",
    resolveId: (id) =>
      id === "@plugin" ? import.meta.dirname + "/lib/a.js" : undefined,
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
${used(["#inactive", "#active", "@alias", "@plugin", "./last.mjs"])}`,
    },
    {
      active: "lib",
      inactive: "lib",
      mapped: "lib",
      named: "lib",
      probed: "lib",
    },
    { vite: true },
  );
  assert.deepEqual(links, ["active/a.js"]);
});
