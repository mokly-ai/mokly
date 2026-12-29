import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { build } from "esbuild";

import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";
import { TemplateTables } from "../packages/mokly/src/sidecar/template-tables.js";

import {
  link,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";

const text = "export default 1;";

/** A bundle whose entry has a template import of `kit`, and a static import of `src/fall.mjs`. */
async function project(
  context: TestContext,
  entry = 'const n = "a"; export const load = () => import(`../kit/${n}.mjs`);',
) {
  const root = await nativeRoot(context);
  for (const file of ["kit/a.mjs", "kit/b.mjs", "src/fall.mjs"])
    await write(path.join(root, file), text);
  await write(
    path.join(root, "src/entry.mjs"),
    `import "./fall.mjs"; ${entry}`,
  );
  const params = nativeParams(root, { entryFiles: ["src/entry.mjs"] });
  const compile = async (compiler: typeof build = build) => {
    const { generation, result } = await bundle(params, compiler);
    const module = result.modules.find(({ path }) => path === "src/entry.mjs")!;
    const [lookup] = result.compiled.templateImports!;
    return {
      id: generation.id,
      imports: module.imports,
      linked: module.linkedNames,
      files: lookup!.files,
      reused: async () => (await reuse([generation], params)) !== undefined,
    };
  };
  return { root, at: (file: string) => path.join(root, file), compile };
}

/** A compile that runs `act` after esbuild wrote its table. */
function then(act: () => Promise<unknown>): typeof build {
  return (async (options: Parameters<typeof build>[0]) => {
    const result = await build(options);
    await act();
    return result;
  }) as typeof build;
}

test("esbuild names each file of a template import in a table", async (context) => {
  const root = await nativeRoot(context);
  for (const file of [
    "src/kit/a.mjs",
    "src/kit/deep/é 'x'.mjs",
    "src/kit/c.cjs",
    "src/kit/data.json",
    "src/own.mjs",
  ])
    await write(
      path.join(root, file),
      file.endsWith("json") ? "{}" : file.endsWith("cjs") ? "" : text,
    );
  const entry = path.join(root, "src/entry.mjs");
  const names: Array<[string, string[]]> = [
    [
      "./kit/**/*",
      ["./kit/a.mjs", "./kit/c.cjs", "./kit/data.json", "./kit/deep/é 'x'.mjs"],
    ],
    ["./kit/../ow*.mjs", ["./kit/../own.mjs"]],
    ["./kit/none*.mjs", []],
  ];
  await write(
    entry,
    `const n = "a"; import(\`./kit/\${n}\`); require(\`./kit/\${n}\`);
import(\`./kit/../ow\${n}.mjs\`); import(\`./kit/none\${n}.mjs\`).catch(() => {});`,
  );
  const compiled = await build({
    absWorkingDir: root,
    bundle: true,
    entryPoints: [entry],
    format: "cjs",
    logLevel: "silent",
    metafile: true,
    platform: "node",
    write: false,
  });
  const tables = new TemplateTables(compiled, root);
  for (const [pattern, expected] of names) {
    assert.deepEqual(
      [...tables.names(entry, pattern)!].sort(),
      expected,
      pattern,
    );
  }
  assert.equal(tables.names(path.join(root, "src/own.mjs"), "./*"), undefined);
});

test("a link to a bundled file gives the module of a template import another name", async (context) => {
  const { at, compile } = await project(context);
  const first = await compile();
  assert.equal(first.linked, undefined);
  await link(at("kit/a.mjs"), at("kit/z.mjs"), "file");
  assert.ok(!(await first.reused()));
  const second = await compile();
  assert.deepEqual(second.linked, [["../kit/z.mjs", "kit/a.mjs"]]);
  assert.deepEqual(second.imports, first.imports);
  assert.notEqual(second.id, first.id);
  assert.ok(await second.reused());
  await fs.rename(at("kit/z.mjs"), at("kit/y.mjs"));
  const third = await compile();
  assert.deepEqual(third.linked, [["../kit/y.mjs", "kit/a.mjs"]]);
  assert.notEqual(third.id, second.id);
  await fs.rm(at("kit/y.mjs"));
  assert.equal((await compile()).id, first.id);
});

test("a linked folder names each file of a template import", async (context) => {
  const { at, compile } = await project(
    context,
    'const n = "a"; export const load = () => import(`./l/${n}.mjs`);',
  );
  await write(at("kit/x/a.mjs"), text);
  await link(at("kit"), at("src/l"));
  assert.deepEqual((await compile()).linked, [
    ["./l/a.mjs", "kit/a.mjs"],
    ["./l/b.mjs", "kit/b.mjs"],
    ["./l/x/a.mjs", "kit/x/a.mjs"],
  ]);
});

test("a match that changes during a compile ends the reuse of a bundle", async (context) => {
  const { at, compile } = await project(context);
  const linked = await compile(
    then(() => link(at("src/fall.mjs"), at("kit/new.mjs"), "file")),
  );
  assert.deepEqual(linked.files, ["a.mjs", "b.mjs"]);
  assert.deepEqual(linked.imports, ["src/fall.mjs", "kit/a.mjs", "kit/b.mjs"]);
  assert.equal(linked.linked, undefined);
  assert.ok(!(await linked.reused()), "a new link to a bundled file");

  const whole = await compile();
  assert.deepEqual(whole.files, ["a.mjs", "b.mjs", "new.mjs"]);
  assert.ok(await whole.reused());

  const gone = await compile(then(() => fs.rm(at("kit/new.mjs"))));
  assert.ok(!(await gone.reused()), "a link that is gone");

  await write(at("other.mjs"), text);
  await link(at("src/fall.mjs"), at("kit/new.mjs"), "file");
  const moved = await compile(
    then(async () => {
      await fs.rm(at("kit/new.mjs"));
      await link(at("other.mjs"), at("kit/new.mjs"), "file");
    }),
  );
  assert.ok(!(await moved.reused()), "a link to a file without a module");
});

test("a start folder that moves during a compile ends the reuse of a bundle", async (context) => {
  const { at, compile } = await project(
    context,
    'const n = "a"; export const load = () => import(`./l/${n}.mjs`);',
  );
  await write(at("other/a.mjs"), text);
  await write(at("empty/notes.txt"), "");
  for (const target of ["other", "empty"]) {
    await link(at("kit"), at("src/l"));
    const { files, reused } = await compile(
      then(async () => {
        await fs.unlink(at("src/l"));
        await link(at(target), at("src/l"));
      }),
    );
    assert.ok(!(await reused()), `${target}: ${files.join()}`);
    await fs.unlink(at("src/l"));
  }
});

test("an author text in the form of a table leaves the files of the folder", async (context) => {
  const table = `
// import("../kit/**/*.mjs") in src/entry.mjs
var globImport_kit_mjs = __glob({
  "../kit/other.mjs": () => 1
});
`;
  const { at, compile } = await project(
    context,
    `export const text = \`${table}\`; const n = "a"; import(\`../kit/\${n}.mjs\`);`,
  );
  await link(at("kit/a.mjs"), at("kit/z.mjs"), "file");
  const { imports, linked, files, reused } = await compile();
  assert.deepEqual(imports, ["src/fall.mjs", "kit/a.mjs", "kit/b.mjs"]);
  assert.equal(linked, undefined);
  assert.deepEqual(files, ["a.mjs", "b.mjs", "z.mjs"]);
  assert.ok(await reused());
});
