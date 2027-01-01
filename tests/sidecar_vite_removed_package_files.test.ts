import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

import { testViteVersions } from "./fixtures/vite/support.js";
import { lookupFixture } from "./fixtures/vite_lookups.js";
import { reviewPage } from "./fixtures/vite_review.js";

/** Packages of one copy: the manifest, the import, its file, and a file that wins over it. */
const packages = {
  folder: [{}, "folder/dir", "dir/index.js", "dir.js"],
  main: [{ main: "lib" }, "main", "lib/index.js", "lib.js"],
  mapped: [
    { exports: { "./sub/": "./src/" } },
    "mapped/sub/dir",
    "src/dir/index.js",
    "src/dir.js",
  ],
} as const;
const names = Object.keys(packages) as (keyof typeof packages)[];
const modules = "src/node_modules";

/** A review project with the packages, without the files that win. */
async function installed(...args: Parameters<typeof lookupFixture>) {
  const fixture = await lookupFixture(...args);
  for (const name of names) {
    const [manifest, , file] = packages[name];
    const text = JSON.stringify({ name, ...manifest });
    await fixture.write(`${modules}/${name}/package.json`, text);
    await fixture.write(`${modules}/${name}/${file}`, "module.exports = 1;");
  }
  return fixture;
}

testViteVersions(
  "a Vite request that Node loads a removed package file for needs a fresh worker",
  async (context, vite) => {
    const fixture = await installed(context, vite);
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
      await fixture.write(
        `${modules}/${name}/${packages[name][3]}`,
        "module.exports = 2;",
      );
    assert.match(await html(), /2,2,2/u);
    for (const [index, name] of names.entries()) {
      const better = path.join(fixture.root, modules, name, packages[name][3]);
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
    await fs.rm(path.join(fixture.root, modules, "folder/dir/index.js"));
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
  "a Vite request needs a fresh worker for a removed file of a deduped folder export",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    fixture.params.moduleResolution.packageRoots.push(fixture.parent);
    const folder = "../node_modules/ui";
    await fixture.write(
      `${folder}/package.json`,
      '{"name":"ui","exports":{"./dir":"./dir"}}',
    );
    await fixture.write(`${folder}/dir.js`, 'module.exports = "file";');
    await fixture.write(`${folder}/dir/index.js`, 'module.exports = "folder";');
    await fixture.write(
      "vite.config.ts",
      'export default { resolve: { dedupe: ["ui"] } };',
    );
    await fixture.write(
      "src/review.mockup.ts",
      reviewPage("dir", 'import dir from "ui/dir";'),
    );
    const html = async () =>
      (await fixture.render(await fixture.compile())).html;
    assert.match(await html(), /file/u);
    await fs.rm(path.join(fixture.root, folder, "dir.js"));
    await fixture.write("src/moved.ts", 'export { default } from "ui/dir";');
    await fixture.write(
      "src/review.mockup.ts",
      reviewPage("dir", 'import dir from "./moved.js";'),
    );
    await assert.rejects(fixture.compile(), { code: "fresh-worker-required" });
    await fixture.replaceWorker();
    for (const build of ["first", "second"])
      assert.match(await html(), /folder/u, build);
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a Vite request keeps its worker when a plugin loads the import of a removed package file",
  async (context, vite) => {
    const fixture = await installed(context, vite);
    const near = "src/near/node_modules/ui";
    await fixture.write(`${near}/package.json`, '{"name":"ui"}');
    await fixture.write(`${near}/dir.js`, 'module.exports = "file";');
    await fixture.write(
      "src/near/value.ts",
      'export { default } from "ui/dir";',
    );
    await fixture.write(
      "vite.config.ts",
      `import path from "node:path";
      const other = path.join(import.meta.dirname, "${modules}/main/lib/index.js");
      export default { plugins: [{ name: "other", enforce: "pre",
        resolveId(source, importer) {
          if (source === "ui/dir" && importer?.endsWith("moved.ts")) return other;
          if (source === other) return "\\0other";
        },
        load(id) {
          if (id === "\\0other") return "export default 'plugin';";
        },
      }] };`,
    );
    const html = async (module: string) => {
      const imports = `import value from "./${module}.js";`;
      await fixture.write("src/review.mockup.ts", reviewPage("value", imports));
      return (await fixture.render(await fixture.compile())).html;
    };
    assert.match(await html("near/value"), /file/u);
    await fs.rm(path.join(fixture.root, near, "dir.js"));
    await fixture.write(
      "src/moved.ts",
      'export default (await import("ui/dir")).default;',
    );
    assert.match(await html("moved"), /plugin/u);
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a Vite request needs a fresh worker also when a plugin handles the error of a removed package file",
  async (context, vite) => {
    const fixture = await installed(context, vite);
    const better = `${modules}/folder/dir.js`;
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
  "a Vite request keeps its worker for a package name that gives no plain file",
  async (context, vite) => {
    const fixture = await installed(context, vite);
    await fixture.write(
      "src/package.json",
      JSON.stringify({
        name: "app",
        main: "index.js",
        peerDependencies: { "optional.ui": "*" },
        peerDependenciesMeta: { "optional.ui": { optional: true } },
      }),
    );
    await fixture.write(
      `${modules}/queried/package.json`,
      '{"name":"queried","exports":{"./part":"./part.js?variant"}}',
    );
    await fixture.write(`${modules}/queried/part.js`, "module.exports = 1;");
    await fixture.write(
      "vite.config.ts",
      `import path from "node:path";
      export default { plugins: [{ name: "other", enforce: "pre",
        resolveId(source) {
          if (source === "optional.ui")
            return path.join(import.meta.dirname, "${modules}/folder/dir/index.js");
        },
        async transform(code, id) {
          if (!id.endsWith("review.mockup.ts")) return;
          const found = await this.resolve("queried/part", id);
          return code.replace("QUERIED", found ? "found" : "missing");
        },
      }] };`,
    );
    for (const text of ["first", "second", "third"]) {
      await fixture.write(
        "src/review.mockup.ts",
        reviewPage(
          `optional + ${JSON.stringify(" QUERIED " + text)}`,
          'import optional from "optional.ui";',
        ),
      );
      const { html } = await fixture.render(await fixture.compile());
      assert.match(html, new RegExp("1 found " + text, "u"));
    }
    await fixture.sidecar.call("shutdown");
  },
);
