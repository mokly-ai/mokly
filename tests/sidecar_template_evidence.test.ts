import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { build } from "esbuild";

import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";
import type { ModulePaths } from "../packages/mokly/src/sidecar/module-paths.js";
import { LookupRecord } from "../packages/mokly/src/sidecar/resolution-lookups.js";
import { withPackages } from "../packages/mokly/src/sidecar/template-evidence.js";

import {
  link,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";

const text = "export default 1;";

/** A bundle whose template import reads `kit`, a folder with no static import. */
async function project(
  context: TestContext,
  pattern = "../kit/${n}.mjs",
  files = ["a.mjs"],
) {
  const root = await nativeRoot(context);
  const kit = path.join(root, "kit");
  await fs.mkdir(kit);
  for (const file of files) await write(path.join(kit, file), text);
  await write(
    path.join(root, "src/entry.mjs"),
    `const n = "a"; export const load = () => import(\`${pattern}\`);`,
  );
  const params = nativeParams(root, { entryFiles: ["src/entry.mjs"] });
  const compile = async () => {
    const { generation, result } = await bundle(params, build);
    const reused = async (compiled: Partial<typeof generation.compiled> = {}) =>
      (await reuse(
        [
          Object.assign(Object.create(generation), {
            compiled: { ...generation.compiled, ...compiled },
          }),
        ],
        params,
      )) !== undefined;
    const { templateImports: imports, templateStarts: starts } =
      result.compiled;
    return { imports, starts, reused };
  };
  return { root, kit, compile };
}

test("a file that a template import matches ends the reuse of a bundle", async (context) => {
  const { kit, compile } = await project(context);
  const { imports, reused } = await compile();
  assert.deepEqual(imports, [
    {
      directory: kit,
      name: "kit",
      expression: "^(?:[^/]*(?:/|$))*[^/]*\\.mjs$",
      nested: true,
      files: ["a.mjs"],
    },
  ]);
  for (const file of ["b.mjs", "c/b.mjs", "c/d/e/b.mjs"]) {
    await write(path.join(kit, file), text);
    assert.ok(!(await reused()), file);
    await fs.rm(path.join(kit, file));
    assert.ok(await reused(), `without ${file}`);
  }
  await fs.rm(path.join(kit, "a.mjs"));
  assert.ok(!(await reused()), "a match is gone");
});

test("the first match of a template import ends the reuse of a bundle", async (context) => {
  const { kit, compile } = await project(context, undefined, []);
  const { reused } = await compile();
  for (const file of [
    "notes.txt",
    "c/notes.txt",
    ".git/b.mjs",
    "c/node_modules/p/b.mjs",
  ])
    await write(path.join(kit, file), text);
  await fs.mkdir(path.join(kit, "folder.mjs"));
  await link(
    path.join(kit, "gone.mjs"),
    path.join(kit, "dangling.mjs"),
    "file",
  );
  await link(path.join(kit, "loop.mjs"), path.join(kit, "loop.mjs"), "file");
  assert.ok(await reused(), "no file is a match");
  await write(path.join(kit, "c/b.mjs"), text);
  assert.ok(!(await reused()));
  assert.ok(await (await compile()).reused());
});

test("a template import with one folder reads no folder below it", async (context) => {
  const { kit, compile } = await project(context, "../kit/a${n}.mjs", []);
  const { reused } = await compile();
  await write(path.join(kit, "b.mjs"), text);
  await write(path.join(kit, "c/ab.mjs"), text);
  assert.ok(await reused());
  await write(path.join(kit, "ab.mjs"), text);
  assert.ok(!(await reused()));
});

test("a linked folder and a linked file count for a template import as for esbuild", async (context) => {
  const { root, kit, compile } = await project(context, "./l/${n}.mjs");
  await write(path.join(root, "other.mjs"), text);
  await link(kit, path.join(root, "src/l"));
  const { imports, reused } = await compile();
  assert.deepEqual(
    imports!.map(({ name }) => name),
    ["kit"],
  );
  await link(path.join(root, "other.mjs"), path.join(kit, "c/b.mjs"), "file");
  assert.ok(!(await reused()));
  const next = await compile();
  assert.deepEqual(next.imports![0]!.files, ["a.mjs", "c/b.mjs"]);
  assert.ok(await next.reused());
});

/** The links that lead to the start folder of `../way/${n}.mjs`, and the one that moves. */
const ways: Record<string, Array<[file: string, target: string]>> = {
  "the start folder": [["way", "kit"]],
  "a folder above it": [["top", "kit"]],
  "a link to a link": [
    ["way", "mid"],
    ["mid", "kit"],
  ],
};

for (const [name, links] of Object.entries(ways))
  test(`another target of ${name} ends the reuse of a bundle`, async (context) => {
    const above = links[0]![0] === "top";
    const { root, kit, compile } = await project(
      context,
      above ? "../top/in/${n}.mjs" : "../way/${n}.mjs",
    );
    for (const folder of ["kit/in", "other/in", "other"])
      await write(path.join(root, folder, "a.mjs"), text);
    const place = (file: string) => path.join(root, file);
    for (const [file, target] of links) await link(place(target), place(file));
    const { starts, reused } = await compile();
    const written = place(above ? "top/in" : "way");
    assert.deepEqual(starts, {
      [written]: above ? path.join(kit, "in") : kit,
    });
    assert.ok(await reused());
    const moved = place(links.at(-1)![0]);
    await fs.unlink(moved);
    assert.ok(!(await reused()), "the link is gone");
    await link(place("other"), moved);
    assert.ok(!(await reused()), "the link has another target");
    assert.ok(await (await compile()).reused());
    await fs.unlink(moved);
    await link(kit, moved);
    assert.ok(await reused(), "the same link again");
  });

test(
  "a `..` in a link leaves the folder that the names before it lead to",
  { skip: process.platform === "win32" },
  async (context) => {
    const { root, compile } = await project(context, "../way/${n}.mjs");
    await write(path.join(root, "high/kit/b.mjs"), text);
    await fs.mkdir(path.join(root, "high/inner"));
    await link(path.join(root, "high/inner"), path.join(root, "entry"));
    await fs.symlink("entry/../kit", path.join(root, "way"));
    const { imports, reused } = await compile();
    assert.deepEqual(
      imports!.map(({ name, files }) => [name, files]),
      [["high/kit", ["b.mjs"]]],
    );
    assert.ok(await reused());
  },
);

test("a folder of a template import outside the roots counts for the reuse of a bundle", async (context) => {
  const outside = await nativeRoot(context);
  const { root, compile } = await project(context, "../way/${n}.mjs", []);
  const way = path.join(root, "way");
  await link(outside, way);
  const { imports, starts, reused } = await compile();
  assert.equal(imports, undefined);
  assert.deepEqual(starts, { [way]: outside });
  assert.ok(await reused());
  await fs.unlink(way);
  await link(path.join(root, "kit"), way);
  assert.ok(!(await reused()));
});

test("a real folder and a link in its place are two folders for a template import", async (context) => {
  const { root, kit, compile } = await project(context);
  const { reused } = await compile();
  await fs.rename(kit, path.join(root, "moved"));
  await link(path.join(root, "moved"), kit);
  assert.ok(!(await reused()));
});

/** The links that lead `kit/z.mjs` to `kit/a.mjs`, and the one that moves with its other target. */
const chains: Record<
  string,
  { links: Array<[file: string, target: string]>; moved: [string, string] }
> = {
  "a matched link": {
    links: [["kit/z.mjs", "kit/a.mjs"]],
    moved: ["kit/z.mjs", "kit/b.mjs"],
  },
  "a link behind a matched link": {
    links: [
      ["mid.mjs", "kit/a.mjs"],
      ["kit/z.mjs", "mid.mjs"],
    ],
    moved: ["mid.mjs", "kit/b.mjs"],
  },
  "a folder on the way": {
    links: [
      ["cur", "kit"],
      ["kit/z.mjs", "cur/a.mjs"],
    ],
    moved: ["cur", "other"],
  },
  "a matched link to a new file": {
    links: [["kit/z.mjs", "kit/a.mjs"]],
    moved: ["kit/z.mjs", "other/a.mjs"],
  },
};

for (const [name, { links, moved }] of Object.entries(chains))
  test(`another target of ${name} ends the reuse of a bundle`, async (context) => {
    const { root, kit, compile } = await project(context, undefined, [
      "a.mjs",
      "b.mjs",
    ]);
    const place = (file: string) => path.join(root, file);
    const lead = async (file: string, target: string) => {
      await fs.rm(place(file), { force: true });
      const kind = path.extname(file) ? "file" : undefined;
      await link(place(target), place(file), kind);
    };
    await write(place("other/a.mjs"), text);
    for (const [file, target] of links) await lead(file, target);
    const { imports, reused } = await compile();
    assert.deepEqual(imports![0]!.links, [
      ["z.mjs", "a.mjs"].map((file) => path.join(kit, file)),
    ]);
    assert.ok(await reused());
    const [file, target] = moved;
    await lead(file, target);
    assert.ok(!(await reused()), "another file with equal bytes");
    assert.ok(await (await compile()).reused());
    await lead(...links.find(([link]) => link === file)!);
    assert.ok(await reused(), "the same link again");
  });

test("two links that swap their files end the reuse of a bundle", async (context) => {
  const { kit, compile } = await project(context, undefined, [
    "a.mjs",
    "b.mjs",
  ]);
  const place = (file: string) => path.join(kit, file);
  await link(place("a.mjs"), place("x.mjs"), "file");
  await link(place("b.mjs"), place("y.mjs"), "file");
  const { reused } = await compile();
  assert.ok(await reused());
  await fs.rename(place("x.mjs"), place("swap"));
  await fs.rename(place("y.mjs"), place("x.mjs"));
  await fs.rename(place("swap"), place("y.mjs"));
  assert.ok(!(await reused()));
});

test("a recipe without the target of a matched link is not reused", async (context) => {
  const { kit, compile } = await project(context);
  await link(path.join(kit, "a.mjs"), path.join(kit, "z.mjs"), "file");
  const { imports, reused } = await compile();
  const { links, ...older } = imports![0]!;
  assert.equal(links!.length, 1);
  assert.ok(await reused({ templateImports: [{ ...older, links: links! }] }));
  assert.ok(!(await reused({ templateImports: [older] })));
});

/** A request with a name for each file, and the lookups of `record`. */
function request(record: (lookups: LookupRecord) => void): ModulePaths {
  const lookups = new LookupRecord();
  record(lookups);
  const metadataName = (file: string) => file.slice(1);
  return { lookups, metadataName } as unknown as ModulePaths;
}

test("a folder of a passed package copy has a name of its own beside the start folders", () => {
  const starts = { "/kit": "/real/kit" };
  const paths = request((lookups) => {
    lookups.folder("/kit", "/real/kit");
    lookups.folder("/ui/dist", "/real/dist");
  });
  assert.deepEqual(withPackages({ templateStarts: starts }, paths), {
    templateStarts: { ...starts, "/ui/dist": "/real/dist" },
    passedFolders: ["/ui/dist"],
  });
});

test("a limited place that another lookup needs has no limit", () => {
  const first = request((lookups) => {
    for (const name of ["read", "missing", "vacant", "a", "b.js"])
      lookups.limit(`/ui/${name}`);
    lookups.vacancy("/ui/b.js/index.js");
    lookups.vacancy("/ui/b.js/lib/index.js");
    lookups.vacancy("/ui/b.jsx");
  });
  const second = request((lookups) => {
    lookups.file("/ui/read");
    lookups.absence("/ui/missing");
    lookups.vacancy("/ui/vacant");
    lookups.vacancy("/ui/vacant/index.js");
    lookups.limit("/ui/a");
  });
  assert.deepEqual(withPackages({}, first, second), {
    limitedPlaces: [
      "ui/a",
      "ui/b.js",
      "ui/b.js/index.js",
      "ui/b.js/lib/index.js",
    ],
  });
});
