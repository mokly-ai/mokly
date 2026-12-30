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
  const compile = async (
    importer = "src/entry.mjs",
    compiler: typeof build = build,
  ) => {
    const { generation, result } = await bundle(params, compiler);
    const module = result.modules.find(({ path }) => path === importer)!;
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
    "Bare",
  ])
    await write(
      path.join(root, file),
      file.endsWith("json") ? "{}" : file.endsWith("cjs") ? "" : text,
    );
  const entry = path.join(root, "src/entry.mjs");
  const names: ReadonlyArray<readonly [string, readonly string[]]> = [
    [
      "./kit/**/*",
      ["./kit/a.mjs", "./kit/c.cjs", "./kit/data.json", "./kit/deep/é 'x'.mjs"],
    ],
    ["./kit/../ow*.mjs", ["./kit/../own.mjs"]],
    ["./kit/none*.mjs", []],
    ["../Bar*", ["../Bare"]],
  ];
  const uses = `const n = "a"; import(\`./kit/\${n}\`); require(\`./kit/\${n}\`);
import(\`./kit/../ow\${n}.mjs\`); import(\`./kit/none\${n}.mjs\`).catch(() => {}); import(\`../Bar\${n}\`);`;
  // Each kind of module gives its tables another form in the code.
  const importers = ["src/entry.mjs", "src/lazy.mjs", "src/common.cjs"];
  await write(path.join(root, "src/lazy.mjs"), uses);
  await write(path.join(root, "src/common.cjs"), uses);
  await write(entry, `import("./lazy.mjs"); import "./common.cjs"; ${uses}`);
  const compiled = await build({
    absWorkingDir: root,
    bundle: true,
    entryPoints: [entry],
    format: "cjs",
    loader: { "": "js" },
    logLevel: "silent",
    metafile: true,
    platform: "node",
    write: false,
    absPaths: ["metafile"],
  });
  const loaded = new Set(Object.keys(compiled.metafile.inputs));
  const tables = new TemplateTables(compiled, root);
  for (const file of importers)
    for (const [pattern, expected] of names)
      assert.deepEqual(
        [
          ...tables.names(path.join(root, file), pattern, loaded)!.names!,
        ].sort(),
        expected,
        `${pattern} in ${file}`,
      );
  assert.equal(tables.names(entry, "./*", loaded), undefined);
  assert.deepEqual(
    new Map(tables.names(entry, "./kit/**/*", loaded)!.modules),
    new Map(names[0]![1].map((name) => [name, path.join(root, "src", name)])),
  );
  assert.deepEqual(
    [...tables.names(entry, "../Bar*", loaded)!.modules],
    [["../Bare", path.join(root, "Bare")]],
  );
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

for (const [name, load] of [
  ["that loads later", 'export const load = () => import("./use.mjs");'],
  ["with an import suffix", 'export * from "./use.mjs?in=a/../b";'],
  [
    "beside a helper name of the author",
    'export * from "./use.mjs"; export const own = typeof __glob + typeof __esm;',
  ],
])
  test(`a module ${name} gives the names of its template import`, async (context) => {
    const { at, compile } = await project(context, load);
    await write(
      at("src/use.mjs"),
      'const n = "a"; export const use = () => import(`../kit/${n}.mjs`);',
    );
    const first = await compile("src/use.mjs");
    await link(at("kit/a.mjs"), at("kit/z.mjs"), "file");
    const { id, linked } = await compile("src/use.mjs");
    assert.deepEqual(linked, [["../kit/z.mjs", "kit/a.mjs"]]);
    assert.notEqual(id, first.id);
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
    undefined,
    then(() => link(at("src/fall.mjs"), at("kit/new.mjs"), "file")),
  );
  assert.deepEqual(linked.files, ["a.mjs", "b.mjs"]);
  assert.deepEqual(linked.imports, ["src/fall.mjs", "kit/a.mjs", "kit/b.mjs"]);
  assert.equal(linked.linked, undefined);
  assert.ok(!(await linked.reused()), "a new link to a bundled file");

  const whole = await compile();
  assert.deepEqual(whole.files, ["a.mjs", "b.mjs", "new.mjs"]);
  assert.ok(await whole.reused());

  const gone = await compile(
    undefined,
    then(() => fs.rm(at("kit/new.mjs"))),
  );
  assert.ok(!(await gone.reused()), "a link that is gone");
  assert.notEqual(gone.id, (await compile()).id);

  await link(at("src/fall.mjs"), at("kit/new.mjs"), "file");
  const replaced = await compile(
    undefined,
    then(async () => {
      await fs.rm(at("kit/new.mjs"));
      await fs.mkdir(at("kit/new.mjs"));
    }),
  );
  assert.ok(!(await replaced.reused()), "a folder in place of a link");
  await fs.rmdir(at("kit/new.mjs"));

  await write(at("other.mjs"), text);
  await link(at("src/fall.mjs"), at("kit/new.mjs"), "file");
  const moved = await compile(
    undefined,
    then(async () => {
      await fs.rm(at("kit/new.mjs"));
      await link(at("other.mjs"), at("kit/new.mjs"), "file");
    }),
  );
  assert.ok(!(await moved.reused()), "a link to a file without a module");
  assert.deepEqual(moved.linked, whole.linked);
  assert.deepEqual(moved.imports, whole.imports);
});

test("a link to another bundled file during a compile ends the reuse of a bundle", async (context) => {
  const { at, compile } = await project(context);
  await link(at("kit/a.mjs"), at("kit/z.mjs"), "file");
  const { linked, reused } = await compile(
    undefined,
    then(async () => {
      await fs.rm(at("kit/z.mjs"));
      await link(at("kit/b.mjs"), at("kit/z.mjs"), "file");
    }),
  );
  assert.deepEqual(linked, [["../kit/z.mjs", "kit/a.mjs"]]);
  assert.ok(!(await reused()));
  const next = await compile();
  assert.deepEqual(next.linked, [["../kit/z.mjs", "kit/b.mjs"]]);
  assert.ok(await next.reused());
});

test("a link in place of a matched file during a compile ends the reuse of a bundle", async (context) => {
  const { at, compile } = await project(context);
  for (const file of ["one.mjs", "other.mjs"]) await write(at(file), text);
  await link(at("one.mjs"), at("kit/z.mjs"), "file");
  const { reused } = await compile(
    undefined,
    then(async () => {
      await fs.rm(at("one.mjs"));
      await link(at("other.mjs"), at("one.mjs"), "file");
    }),
  );
  assert.ok(!(await reused()));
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
      undefined,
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
