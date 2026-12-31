import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import type { BundleLiveResult } from "../packages/mokly/src/generated/sidecar/BundleLiveResult.js";
import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { RenderResult } from "../packages/mokly/src/generated/sidecar/RenderResult.js";

import { compiledPart, liveFixture, scene } from "./helpers/live_bundle.js";
import { link, nativeRoot, write } from "./helpers/native_resolution.js";
import {
  bundleParams,
  installBindings,
  sidecarFixture,
  startSidecar,
} from "./helpers/sidecar.js";

test("the sidecar returns browser files only for requested esbuild parts", async (context) => {
  const { compile } = await liveFixture(context);
  const { parts } = await compile([3, 0, 2]);
  const compiled = compiledPart(parts[1]);
  assert.equal(compiled.part, 0);
  assert.deepEqual(Object.keys(compiled.modules), [scene]);
  assert.deepEqual(compiled.unavailable, {});
  assert.deepEqual((await compile([0])).parts, [compiled]);
  const stories = compiledPart(parts[0]);
  assert.deepEqual(Object.keys(stories.modules), [
    "button.stories.tsx#default",
  ]);
  assert.deepEqual(stories.unavailable, {});
  assert.deepEqual(parts[2], {
    part: 2,
    status: "compiled",
    files: [],
    modules: {},
    unavailable: {
      "live/builtin.mockup.tsx#default":
        "live/builtin.mockup.tsx:1:26: browser compile cannot import Node built-in node:path",
    },
  });
  const entry = compiled.files.find(
    ({ name }) => name === compiled.modules[scene],
  );
  assert.match(entry?.text ?? "", /\bexport\s*\{[^}]*\bas start\s*\}/u);
  for (const file of compiled.files) {
    assert.match(file.name, /^(view|chunk)-[A-Z0-9]+\.js$/u);
    assert.equal(file.text.includes(sidecarFixture), false, file.name);
    assert.equal(
      file.text.includes(path.resolve("packages/mokly")),
      false,
      file.name,
    );
    assert.doesNotMatch(
      file.text,
      /sourceMappingURL|mokly:runtime|["']node:[^"']+["']/u,
    );
  }
});

test("the sidecar compiles a Vite part and leaves its Node definition static", async (context) => {
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const { generation } = await sidecar.call<BundleResult>(
    "bundle",
    bundleParams({
      vite: true,
      entryFiles: ["live/target.mockup.tsx", "live/builtin.mockup.tsx"],
      storiesFiles: [],
      parts: [{}],
    }),
  );
  await installBindings(sidecar, generation);
  const result = await sidecar.call<BundleLiveResult>("bundleLive", {
    generation,
    parts: [0],
  });
  const compiled = compiledPart(result.parts[0]);
  assert.deepEqual(Object.keys(compiled.modules), [
    "live/target.mockup.tsx#Target",
  ]);
  assert.match(
    compiled.unavailable["live/builtin.mockup.tsx#default"] ?? "",
    /^live\/builtin\.mockup\.tsx:.*Node built-in node:path/u,
  );
});

test("Vite browser failures stay in their part through recipe restore", async (context) => {
  const root = await nativeRoot(context);
  const files = ["good.mockup.ts", "broken.mockup.ts"];
  await Promise.all([
    write(
      path.join(root, "vite.config.mjs"),
      `export default { plugins: [{
      name: "browser-check", apply: "build",
      transform(code, id) {
        if (id.endsWith("/broken.mockup.ts")) this.error("fixture browser transform failed");
      },
    }] };`,
    ),
    ...files.map((file) =>
      write(
        path.join(root, file),
        `
      import { defineComponent } from "@mokly/mokly";
      export const Card = defineComponent({
        title: "Card", description: "A card.", render: () => ${JSON.stringify(file)},
      });
    `,
      ),
    ),
  ]);
  const params = bundleParams({
    sourceRoot: root,
    vite: true,
    entryFiles: files,
    storiesFiles: [],
    parts: [{}, {}],
    fileParts: { [files[0]!]: 0, [files[1]!]: 1 },
  });
  const worker = startSidecar(context, root);
  await worker.call("hello");
  const bundle = await worker.call<BundleResult>("bundle", params);
  const { generation, compiled, modules } = bundle;
  await installBindings(worker, generation);
  const request = { generation, parts: [1, 0] };
  const live = await worker.call<BundleLiveResult>("bundleLive", request);
  const [failed, good] = live.parts;
  assert.equal(failed?.status, "failed", JSON.stringify(failed));
  assert.match(
    failed.diagnostic,
    /broken\.mockup\.ts.*fixture browser transform failed/su,
  );
  assert.deepEqual(Object.keys(compiledPart(good).modules), [
    "good.mockup.ts#Card",
  ]);
  const restored = startSidecar(context, root);
  await restored.call("hello");
  await restored.call("restoreGeneration", {
    generation,
    params,
    compiled,
    modules,
  });
  await installBindings(restored, generation);
  assert.deepEqual(await restored.call("bundleLive", request), live);
});

test("browser exports and field maps keep the server's authored import settings", async (context) => {
  const root = await nativeRoot(context);
  const entry = "selection.mockup.tsx";
  const handle = `${entry}#Selection`;
  const conditional = {
    node: "./dist/node.cjs",
    browser: "./dist/browser.cjs",
  };
  const files: Record<string, string> = {
    "tsconfig.json":
      '{"compilerOptions":{"paths":{"catalogue-path":["./catalogue-path.ts"]}}}',
    "catalogue-path.ts": 'export default "catalogue-path-value";',
    "packages/workspace/package.json": JSON.stringify({
      name: "workspace",
      exports: conditional,
    }),
    "packages/workspace/src/node.cts":
      'module.exports = "workspace-node-value";',
    "packages/workspace/src/browser.cts":
      'module.exports = "workspace-browser-value";',
    "node_modules/field/package.json": JSON.stringify({
      main: "./node.cjs",
      module: "./module.mjs",
    }),
    "node_modules/field/node.cjs": 'module.exports = "field-main-value";',
    "node_modules/field/module.mjs": 'export default "field-module-value";',
    "node_modules/redirected/package.json": JSON.stringify({
      main: "./index.cjs",
      browser: {
        "./target.cjs": "./browser.cjs",
        path: "./path.cjs",
        "node:stream": false,
      },
    }),
    "node_modules/redirected/index.cjs": `
      const path = require("path");
      const stream = require("node:stream");
      const react = require("react");
      module.exports = [require("./target.cjs"), path.basename("x/node-path-value"),
        typeof stream.Readable === "function" ? "node-stream-value" : "browser-stream-value",
        typeof react.createElement === "function" ? "shared-react" : react.version];
    `,
    "node_modules/redirected/node_modules/react/index.js":
      'module.exports = { version: "shadow-react" };',
    "node_modules/redirected/target.cjs": 'module.exports = "node-file-value";',
    "node_modules/redirected/browser.cjs":
      'module.exports = "browser-file-value";',
    "node_modules/redirected/path.cjs":
      'module.exports = { basename: () => "browser-path-value" };',
    "node_modules/authored/package.json": JSON.stringify({
      exports: { custom: "./selected.cjs", default: "./default.cjs" },
    }),
    "node_modules/authored/selected.cjs": 'module.exports = "authored-value";',
    "node_modules/authored/default.cjs": 'module.exports = "default-value";',
    [entry]: `
      import { defineComponent } from "@mokly/mokly";
      import field from "field";
      import redirected from "redirected";
      import workspace from "workspace";
      import authored from "substitution";
      import configured from "catalogue-path";
      export const Selection = defineComponent({
        path: "selection",
        title: "Selection",
        description: "Package resolution in a live view.",
        render: () => <p>{[field, ...redirected, workspace, authored, configured].join("|")}</p>,
      });
    `,
  };
  await Promise.all(
    Object.entries(files).map(([file, text]) =>
      write(path.join(root, file), text),
    ),
  );
  await link(
    path.join(root, "packages/workspace"),
    path.join(root, "node_modules/workspace"),
  );
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const { generation } = await sidecar.call<BundleResult>(
    "bundle",
    bundleParams({
      sourceRoot: root,
      entryFiles: [entry],
      storiesFiles: [],
      parts: [{}],
      moduleResolution: {
        ...bundleParams().moduleResolution,
        aliases: { substitution: "authored" },
        conditions: ["custom"],
        resolveExtensions: [".tsx", ".ts", ".cts", ".js", ".cjs"],
      },
    }),
  );
  await installBindings(sidecar, generation);
  const { html } = await sidecar.call<RenderResult>("renderComponent", {
    generation,
    handle,
    props: {},
    slots: {},
    ignoreScope: "disabled",
    entry: { path: "selection", title: "Selection" },
    colorScheme: "light",
    viewport: "desktop",
  });
  assert.equal(
    html.match(/<p>(.*?)<\/p>/u)?.[1],
    "field-main-value|node-file-value|node-path-value|node-stream-value|shared-react|workspace-node-value|authored-value|catalogue-path-value",
  );

  const { parts } = await sidecar.call<BundleLiveResult>("bundleLive", {
    generation,
    parts: [0],
  });
  const code = compiledPart(parts[0])
    .files.map(({ text }) => text)
    .join("\n");
  for (const marker of [
    "field-module-value",
    "browser-file-value",
    "browser-path-value",
    "browser-stream-value",
    "workspace-browser-value",
    "authored-value",
    "catalogue-path-value",
  ])
    assert.ok(code.includes(marker), marker);
  for (const marker of [
    "field-main-value",
    "node-file-value",
    "workspace-node-value",
    "default-value",
    "shadow-react",
  ])
    assert.ok(!code.includes(marker), marker);

  await write(
    path.join(root, "catalogue-path.ts"),
    'export default "current-file-value";',
  );
  const updated = await sidecar.call<BundleLiveResult>("bundleLive", {
    generation,
    parts: [0],
  });
  const updatedCode = compiledPart(updated.parts[0])
    .files.map(({ text }) => text)
    .join("\n");
  assert.equal(updatedCode.includes("current-file-value"), true);
  assert.equal(updatedCode.includes("catalogue-path-value"), false);
});
