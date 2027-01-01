import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import { bundleWith } from "../packages/mokly/src/sidecar/bundle.js";
import { unmeasured } from "../packages/mokly/src/sidecar/measurements.js";

import { testViteVersions } from "./fixtures/vite/support.js";
import { lookupFixture } from "./fixtures/vite_lookups.js";
import { reviewPage } from "./fixtures/vite_review.js";
import {
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";
import { startSidecar } from "./helpers/sidecar.js";

/**
 * Packages of one copy: the manifest, the import, its file, a better absent file, and
 * an absent file that comes after its file.
 */
const packages = {
  folder: [{}, "folder/dir", "dir/index.js", "dir.js", "dir/index.json"],
  main: [{ main: "lib" }, "main", "lib/index.js", "lib.js", "lib/index.json"],
  mapped: [
    { exports: { "./sub/": "./src/" } },
    "mapped/sub/dir",
    "src/dir/index.js",
    "src/dir.js",
    "src/dir/index.json",
  ],
} as const;

const imports = Object.values(packages)
  .map(([, specifier]) => `import ${JSON.stringify(specifier)};`)
  .join("\n");

async function install(modules: string) {
  for (const [name, [manifest, , file]] of Object.entries(packages)) {
    const text = JSON.stringify({ name, ...manifest });
    await write(path.join(modules, name, "package.json"), text);
    await write(path.join(modules, name, file), "module.exports = 1;");
  }
}

function assertBetterFiles(
  { compiled }: Pick<BundleResult, "compiled">,
  modules: string,
) {
  for (const [name, [, , , better, later]] of Object.entries(packages)) {
    const input = (at: string) =>
      compiled.metadataInputs[`${modules}/${name}/${at}`];
    assert.equal(input(better), null, name);
    assert.equal(input(later), undefined, name);
  }
}

test("a bundle records each absent file that wins in the package that supplied an import", async (context) => {
  const root = await nativeRoot(context);
  await install(path.join(root, "node_modules"));
  await write(path.join(root, "node_modules/broken/index.js"), "");
  await write(
    path.join(root, "node_modules/broken/package.json"),
    '{"name":"broken","main":"lib/a.js"}',
  );
  await write(path.join(root, "entry.mjs"), `${imports} import "broken";`);
  await write(
    path.join(root, "own/package.json"),
    '{"name":"own","exports":{"./sub/":"./src/"}}',
  );
  await write(path.join(root, "own/src/dir/index.js"), "module.exports = 1;");
  await write(path.join(root, "own/entry.mjs"), 'import "own/sub/dir";');
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const result = await sidecar.call<BundleResult>("bundle", {
    ...nativeParams(root),
    entryFiles: ["entry.mjs", "own/entry.mjs"],
  });
  assertBetterFiles(result, "node_modules");
  for (const better of ["node_modules/broken/lib/a.js", "own/src/dir.js"])
    assert.equal(result.compiled.metadataInputs[better], null, better);
  await sidecar.call("shutdown");
});

test("a bundle reports a better file that lands after the lookup as absent", async (context) => {
  const root = await nativeRoot(context);
  await install(path.join(root, "node_modules"));
  await write(path.join(root, "entry.mjs"), imports);
  const params = nativeParams(root);
  // The new file in `src` also changes the folder above the selected file.
  const landed = ["folder/dir.js", "mapped/src/dir.js"].map(
    (file) => `node_modules/${file}`,
  );
  const landing: typeof build = async (options) => {
    const result = await build(options);
    for (const better of landed)
      await write(path.join(root, better), "module.exports = 2;");
    return result;
  };
  const mode = { mode: "full" } as const;
  const during = await bundleWith(params, landing, unmeasured, mode);
  const after = await bundleWith(params, build, unmeasured, mode);
  for (const better of landed) {
    assert.equal(during.result.compiled.metadataInputs[better], null, better);
    assert.equal(after.result.compiled.metadataInputs[better], undefined);
    assert.ok(after.result.modules.some((module) => module.path === better));
  }
});

testViteVersions(
  "a Vite request records each absent file that wins in the package that supplied an import",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    const modules = "src/node_modules";
    await install(path.join(fixture.root, modules));
    await fixture.write("src/review.mockup.ts", reviewPage('"page"', imports));
    const result = await fixture.compile();
    assertBetterFiles(result, modules);
    // Vite looks for the file that Node loads with an order of its own.
    const common = `${modules}/folder/dir.cjs`;
    assert.equal(result.compiled.metadataInputs[common], null);
    for (const [file, text] of [
      ["node_modules/skins/package.json", '{"exports":{"./skin":"./skin"}}'],
      ["node_modules/skins/skin.css", ".skin { color: teal }"],
      ["node_modules/tokens/package.json", "{}"],
      ["node_modules/tokens/_part.scss", ".part { color: teal }"],
      ["skin.css", '@import "skins/skin";'],
      ["part.scss", '@use "tokens/part";'],
    ] as const)
      await fixture.write(`src/${file}`, text);
    for (const [stylesheet, better] of [
      ["src/skin.css", "skins/skin"],
      ["src/part.scss", "tokens/part.scss"],
    ] as const) {
      const { text, metadataInputs } = await fixture.transform(stylesheet);
      assert.match(text, /color: teal/u);
      assert.equal(metadataInputs[`${modules}/${better}`], null, better);
    }
    await fs.writeFile(
      path.join(fixture.root, modules, "skins/skin"),
      ".skin { color: navy }",
    );
    const { text } = await fixture.transform("src/skin.css");
    assert.match(text, /color: navy/u);
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a later Vite bundle reports the better files of a module that Vite keeps",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await install(path.join(fixture.root, "src/node_modules"));
    for (const name of ["dropped", "kept"])
      await fixture.write(`src/${name}.ts`, `${imports} export default 1;`);
    const page = (...names: string[]) =>
      fixture.write(
        "src/review.mockup.ts",
        reviewPage(
          '"page"',
          names.map((name) => `import "./${name}";`).join(""),
        ),
      );
    await page("dropped", "kept");
    await fixture.compile();
    await page("kept");
    assertBetterFiles(await fixture.compile(), "src/node_modules");
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a Vite request that Node loads a removed package file for needs a fresh worker",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    const modules = path.join(fixture.root, "src/node_modules");
    await install(modules);
    const names = Object.keys(packages) as (keyof typeof packages)[];
    await fixture.write(
      "src/review.mockup.ts",
      reviewPage(
        `[${names.join()}].join()`,
        names
          .map((name) => `import ${name} from "${packages[name][1]}";`)
          .join("\n"),
      ),
    );
    const html = async () =>
      (await fixture.render(await fixture.compile())).html;
    for (const name of names)
      await write(
        path.join(modules, name, packages[name][3]),
        "module.exports = 2;",
      );
    assert.match(await html(), /2,2,2/u);
    for (const [index, name] of names.entries()) {
      const better = path.join(modules, name, packages[name][3]);
      await fs.rm(better);
      if (name === "main") await fs.mkdir(better);
      await assert.rejects(
        fixture.compile(),
        { code: "fresh-worker-required" },
        name,
      );
      await fixture.replaceWorker();
      const values = names.map((_, other) => (other > index ? 2 : 1));
      assert.match(await html(), new RegExp(values.join(), "u"), name);
    }
    await fs.rm(path.join(modules, "folder/dir/index.js"));
    await assert.rejects(fixture.compile(), { code: "fresh-worker-required" });
    await fixture.replaceWorker();
    await assert.rejects(
      fixture.compile(),
      ({ code, message }: NodeJS.ErrnoException) =>
        code !== "fresh-worker-required" && message.includes("folder/dir"),
    );
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a Vite request needs a fresh worker also when a plugin handles the error of a removed package file",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await install(path.join(fixture.root, "src/node_modules"));
    const better = "src/node_modules/folder/dir.js";
    await fixture.write(
      "vite.config.ts",
      `import { readFileSync } from "node:fs";
      export default { plugins: [{ name: "pick", async transform(code, id) {
        if (!id.endsWith("review.mockup.ts")) return;
        const found = await this.resolve("folder/dir", id).catch((error) => {
          if (readFileSync(new URL("./mode", import.meta.url), "utf8") === "wrap")
            throw new Error("wrapped", { cause: error });
        });
        return code.replace("PICKED", found ? "found" : "caught");
      } }] };`,
    );
    for (const mode of ["catch", "wrap"]) {
      await fixture.write(better, "module.exports = 2;");
      await fixture.write("mode", mode);
      await fixture.write("src/review.mockup.ts", reviewPage('"PICKED"'));
      await fixture.replaceWorker();
      const { html } = await fixture.render(await fixture.compile());
      assert.match(html, /found/u);
      await fs.rm(path.join(fixture.root, better));
      await fixture.write("src/review.mockup.ts", reviewPage('"PICKED again"'));
      await assert.rejects(
        fixture.compile(),
        { code: "fresh-worker-required" },
        mode,
      );
    }
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a Vite request keeps its worker for a package file with a query",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await fixture.write(
      "src/node_modules/queried/package.json",
      '{"name":"queried","exports":{"./part":"./part.js?variant"}}',
    );
    await fixture.write(
      "src/node_modules/queried/part.js",
      "module.exports = 1;",
    );
    await fixture.write(
      "vite.config.ts",
      `export default { plugins: [{ name: "probe", async transform(code, id) {
        if (!id.endsWith("review.mockup.ts")) return;
        const found = await this.resolve("queried/part", id);
        return code.replace("PICKED", found ? "found" : "missing");
      } }] };`,
    );
    for (const text of ["first", "second"]) {
      await fixture.write(
        "src/review.mockup.ts",
        reviewPage(JSON.stringify("PICKED " + text)),
      );
      const { html } = await fixture.render(await fixture.compile());
      assert.match(html, new RegExp("found " + text, "u"));
    }
    await fixture.sidecar.call("shutdown");
  },
);
