import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { build } from "esbuild";

import type { BundleCapture } from "../packages/mokly/src/generated/sidecar/BundleCapture.js";
import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { ViteCssResult } from "../packages/mokly/src/generated/sidecar/ViteCssResult.js";
import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";

import { testViteVersions } from "./fixtures/vite/support.js";
import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { matureMetadata } from "./helpers/mature_metadata.js";
import {
  moduleNames,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";
import { manifest } from "./helpers/ordered_capture.js";

// Windows needs a permission for a link to a file.
const skip = process.platform === "win32";

const files = {
  "entry.mjs": 'import "./src/part.mjs";',
  "src/part.mjs": 'import "lib"; import "lib/deep/index.js";',
  "src/other.mjs": "",
  "node_modules/lib/index.js": "",
  "node_modules/lib/other.mjs": "",
  "node_modules/lib/deep/index.js": "",
  "node_modules/react/index.js": "",
};
// esbuild reads a target from the real folder of a linked configuration.
const mapped = manifest({
  compilerOptions: {
    paths: { lib: ["./other.mjs", "./src/other.mjs", "../other.mjs"] },
  },
});

async function project(
  context: TestContext,
  capture: BundleCapture,
  prepare: (root: string) => Promise<void>,
) {
  matureMetadata(context);
  const root = await nativeRoot(context);
  for (const [file, text] of Object.entries(files))
    await write(path.join(root, file), text);
  await prepare(root);
  const params = nativeParams(root);
  const compile = () => bundle(params, build, undefined, undefined, capture);
  const { generation, result } = await compile();
  return {
    root,
    modules: moduleNames(result),
    evidence: result.compiled.reuseEvidence,
    reused: () => reuse([generation], params, capture),
    compiledModules: async () => moduleNames((await compile()).result),
  };
}

for (const capture of ["full", "serveEdit"] as const) {
  for (const [file, text, selected] of [
    [
      "node_modules/lib/package.json",
      manifest({ main: "./other.mjs" }),
      "node_modules/lib/other.mjs",
    ],
    ["node_modules/lib/deep/package.json", "{}", undefined],
    ["node_modules/react/package.json", "{}", undefined],
    ["src/package.json", "{}", undefined],
    ["src/tsconfig.json", mapped, "src/other.mjs"],
    ["tsconfig.json", mapped, "src/other.mjs"],
  ] as const)
    test(
      `a ${capture} compile skips a link to itself at ${file} and is not used again`,
      { skip },
      async (context) => {
        const { root, modules, evidence, reused, compiledModules } =
          await project(context, capture, (root) =>
            fs.symlink(path.basename(file), path.join(root, file)),
          );
        assert.ok(modules.includes("node_modules/lib/index.js"));
        // The core takes a Serve compile with a marker as current.
        assert.equal(evidence.complete, false);
        assert.equal(evidence.uncaptured, undefined);
        assert.equal(await reused(), undefined);

        await fs.unlink(path.join(root, file));
        await write(path.join(root, file), text);
        assert.equal(await reused(), undefined);
        if (selected) assert.ok((await compiledModules()).includes(selected));
      },
    );

  test(
    `a ${capture} compile that reads a tsconfig through 50 links is not used again`,
    { skip },
    async (context) => {
      const { root, modules, evidence, reused, compiledModules } =
        await project(context, capture, async (root) => {
          await write(path.join(root, "src/links/end.json"), mapped);
          let target = "end.json";
          for (let index = 0; index < 50; index += 1) {
            const next = `link-${index}.json`;
            await fs.symlink(target, path.join(root, "src/links", next));
            target = next;
          }
          await fs.symlink(
            path.join("links", target),
            path.join(root, "src/tsconfig.json"),
          );
        });
      // esbuild follows more links than the operating system.
      assert.ok(modules.includes("src/other.mjs"));
      assert.equal(evidence.complete, false);
      assert.equal(evidence.uncaptured, undefined);
      assert.equal(await reused(), undefined);

      await write(path.join(root, "src/links/end.json"), "{}");
      assert.equal(await reused(), undefined);
      const after = await compiledModules();
      assert.ok(after.includes("node_modules/lib/index.js"));
      assert.ok(!after.includes("src/other.mjs"));
    },
  );
}

testViteVersions(
  "Vite skips a link to itself at a manifest or a configuration, and the edit has no marker",
  async (context, vite) => {
    if (skip) return context.skip();
    const fixture = await reviewFixture(context, "head", vite);
    await fixture.write("vite.config.mjs", "export default {};");
    await fixture.write("src/review.mockup.ts", reviewPage('"built"'));
    await fixture.write("src/site.css", "a { color: teal }");
    const serveEdit = async () => {
      const bundle = await fixture.sidecar.call<BundleResult>("bundle", {
        ...fixture.params,
        capture: "serveEdit",
      });
      assert.match(
        JSON.stringify(await fixture.render(bundle)),
        /<body>built<\/body>/,
      );
      const { text } = await fixture.sidecar.call<ViteCssResult>(
        "transformViteCss",
        {
          setup: fixture.params,
          stylesheet: "src/site.css",
          file: path.join(fixture.root, "src/site.css"),
        },
      );
      assert.match(text, /teal/);
      return bundle.compiled.reuseEvidence.uncaptured;
    };
    assert.equal(await serveEdit(), "serveEdit");
    for (const name of ["package.json", "tsconfig.json"]) {
      const file = path.join(fixture.root, "src", name);
      await fs.symlink(name, file);
      assert.equal(await serveEdit(), undefined, name);
      await fs.unlink(file);
      assert.equal(await serveEdit(), "serveEdit", name);
    }
    await fixture.sidecar.call("shutdown");
  },
);

test(
  "Vite skips a link to itself at the manifest of React",
  { skip },
  async (context) => {
    const fixture = await reviewFixture(context, "head", "vite-floor");
    const react = path.join(fixture.root, "node_modules/react");
    const installed = await fs.realpath(react);
    await fs.unlink(react);
    await fs.cp(installed, react, { recursive: true });
    await fs.rm(path.join(react, "package.json"));
    await fs.symlink("package.json", path.join(react, "package.json"));
    await fixture.write("vite.config.mjs", "export default {};");
    await fixture.write(
      "src/review.mockup.ts",
      reviewPage(
        "typeof createElement",
        'import { createElement } from "react";',
      ),
    );
    assert.match(
      JSON.stringify(await fixture.render(await fixture.compile())),
      /<body>function<\/body>/,
    );
    await fixture.sidecar.call("shutdown");
  },
);
