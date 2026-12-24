import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";

import { viteFixture } from "./fixtures/vite/support.js";
import { startSidecar } from "./helpers/sidecar.js";

/** Serves three virtual modules, and gives `panel.js` other imports for each query. */
const setup = `import path from "node:path";
import { defineConfig } from "vite";

const file = (name) =>
  JSON.stringify(path.resolve(import.meta.dirname, "src", name).replaceAll("\\\\", "/"));

export default defineConfig({
  plugins: [{
    name: "import-order",
    enforce: "pre",
    resolveId: (id) => (id.startsWith("virtual:") ? "\\0" + id : undefined),
    load(id) {
      if (id === "\\0virtual:theme")
        return \`import "virtual:nested";
          import \${file("theme.css")};
          export const load = () => import(\${file("theme-late.css")});\`;
      if (id === "\\0virtual:nested")
        return \`export const nested = () =>
          [import(\${file("nested-late.css")}), import("virtual:late")];\`;
      if (id === "\\0virtual:late")
        return \`import \${file("virtual-late.css")};\`;
    },
    transform(code, id) {
      if (id.endsWith("panel.js?first"))
        return \`export const load = () => [import("./shared.css"), import("./first-late.css")];\`;
      if (id.endsWith("panel.js?second"))
        return \`import "./second.css"; import "./shared.css";
          export const load = () => import("./second-late.css");\`;
    },
  }],
});
`;

test("Vite graphs keep static imports first through virtual modules and query variants", async (context) => {
  const { root, params } = await viteFixture(context);
  const source = (name: string) => path.join(root, "src", name);
  await fs.writeFile(path.join(root, "vite.config.ts"), setup);
  for (const name of [
    "first-late",
    "nested-late",
    "screen",
    "second",
    "second-late",
    "shared",
    "theme",
    "theme-late",
    "virtual-late",
  ])
    await fs.writeFile(source(`${name}.css`), `.${name} { color: red; }\n`);
  await fs.writeFile(source("panel.js"), "export {};\n");
  await fs.writeFile(
    source("order.mockup.ts"),
    `export const late = () => import("./lazy.js");
      import "virtual:theme";
      import "./panel.js?first";
      import "./panel.js?second";
      import "./screen.css";\n`,
  );
  Object.assign(params, { entryFiles: ["src/order.mockup.ts"], parts: [{}] });
  const sidecar = startSidecar(context, root);
  await sidecar.call("hello");
  const { modules } = await sidecar.call<BundleResult>("bundle", params);
  const imports = (name: string) =>
    modules.find((module) => module.path === name)?.imports;
  assert.deepEqual(imports("src/order.mockup.ts"), [
    "src/theme.css",
    "src/panel.js",
    "src/screen.css",
    "src/nested-late.css",
    "src/virtual-late.css",
    "src/theme-late.css",
    "src/lazy.ts",
  ]);
  assert.deepEqual(imports("src/panel.js"), [
    "src/second.css",
    "src/shared.css",
    "src/first-late.css",
    "src/second-late.css",
  ]);
  await sidecar.call("shutdown");
});
