import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { ModulePaths } from "../packages/mokly/src/sidecar/module-paths.js";

import {
  link,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";

const layout = (rootDir: string) =>
  JSON.stringify({
    compilerOptions: {
      outDir: "${configDir}/compiled",
      rootDir: "${configDir}/" + rootDir,
    },
  });

/** A Git base without an installation, which reads packages from the working tree. */
async function base(context: TestContext, extension: (head: string) => string) {
  const root = await nativeRoot(context);
  const head = path.join(root, "head");
  const side = path.join(root, "base");
  await write(path.join(head, "node_modules/other/index.js"), "");
  await write(path.join(side, "packages/ui/package.json"), '{"name":"ui"}');
  await write(
    path.join(side, "packages/ui/tsconfig.json"),
    JSON.stringify({ extends: extension(head) }),
  );
  for (const folder of ["before", "after"])
    await write(path.join(side, `packages/ui/${folder}/value.ts`), "");
  const source = async (packageRoots: string[] = []) => {
    const paths = await ModulePaths.create(
      nativeParams(
        side,
        { repositoryRoots: [head] },
        { dependencyRoot: head, packageRoots: [head, ...packageRoots] },
      ),
    );
    const file = paths.workspace.source(
      path.join(side, "packages/ui/compiled/value.js"),
    );
    return file && path.relative(path.join(side, "packages/ui"), file);
  };
  return { head, side, source };
}

test("a base reads an installed layout configuration from the selected installation", async (context) => {
  const { head, source } = await base(context, () => "layouts/tsconfig.json");
  await write(
    path.join(head, "node_modules/layouts/tsconfig.json"),
    layout("before"),
  );
  assert.equal(await source(), path.join("before", "value.ts"));
});

test("a tracked layout configuration of a base wins over the installed one", async (context) => {
  const { head, side, source } = await base(context, () => "layouts/tsconfig");
  const file = "node_modules/layouts/tsconfig.json";
  await write(path.join(head, file), layout("after"));
  await write(path.join(side, file), layout("before"));
  assert.equal(await source(), path.join("before", "value.ts"));
});

test("a base reads its own copy of a linked layout configuration that the working tree removed", async (context) => {
  const { head, side, source } = await base(context, () => "layouts/ui.json");
  await write(path.join(head, "packages/layouts/package.json"), "{}");
  await link(
    path.join(head, "packages/layouts"),
    path.join(head, "node_modules/layouts"),
  );
  await write(path.join(side, "packages/layouts/ui.json"), layout("before"));
  assert.equal(await source(), path.join("before", "value.ts"));
});

test("a base maps an absolute layout path of the working tree to its own file", async (context) => {
  const file = "configs/tsconfig.json";
  const { head, side, source } = await base(context, (root) =>
    path.join(root, file),
  );
  await write(path.join(head, file), layout("after"));
  await write(path.join(side, file), layout("before"));
  assert.equal(await source(), path.join("before", "value.ts"));
});

test("only a selected package root lets a layout configuration lie outside the installation", async (context) => {
  const { head, source } = await base(context, () => "layouts/ui.json");
  const outside = path.join(path.dirname(head), "outside/node_modules");
  await write(path.join(outside, "peer/ui.json"), layout("before"));
  await link(
    path.join(outside, "layouts"),
    path.join(head, "node_modules/layouts"),
  );
  for (const text of ['{"extends":"peer/ui.json"}', layout("before")]) {
    await write(path.join(outside, "layouts/ui.json"), text);
    assert.equal(await source(), undefined);
    assert.equal(await source([outside]), path.join("before", "value.ts"));
  }
});

test("relative folders of an installed layout configuration start from its folder on the base", async (context) => {
  const { head, source } = await base(context, () => "layouts/ui.json");
  await write(
    path.join(head, "packages/ui/node_modules/layouts/ui.json"),
    '{"compilerOptions":{"outDir":"../../compiled","rootDir":"../../before"}}',
  );
  assert.equal(await source(), path.join("before", "value.ts"));
});
