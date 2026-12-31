import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { ViteCssResult } from "../packages/mokly/src/generated/sidecar/ViteCssResult.js";

import { viteFixtureWorker } from "./fixtures/vite/support.js";
import { lookupFixture } from "./fixtures/vite_lookups.js";
import {
  probe,
  sides,
  stylesheet,
  workspace,
} from "./fixtures/vite_workspace.js";
import { link } from "./helpers/native_resolution.js";

const near = "src/near/node_modules/ui";
const far = "src/node_modules/ui";
const color = /color: teal/u;

test("a stylesheet records each absent file of a nearer copy that Vite passes", async (context) => {
  const fixture = await lookupFixture(context, "vite");
  for (const [file, text] of [
    [`${near}/package.json`, '{"name":"ui"}'],
    [`${far}/package.json`, '{"name":"ui"}'],
    [`${far}/plain.css`, ".ui { color: teal }"],
    [`${far}/_partial.scss`, ".ui { color: teal }"],
    ["src/shared.css", ".ui { color: teal }"],
    ["src/near/plain.css", '@import "ui/plain.css";'],
    ["src/near/partial.scss", '@use "ui/partial";'],
    ["src/near/linked.css", '@import "ui/linked.css";'],
    [`${near}/other.css`, ".ui { color: teal }"],
    ["src/near/crossed.css", '@import "ui/crossed.css";'],
  ] as const)
    await fixture.write(file, text);
  for (const [target, name] of [
    ["src/shared.css", "linked.css"],
    [`${near}/other.css`, "crossed.css"],
  ] as const)
    await fs.symlink(
      path.join(fixture.root, target),
      path.join(fixture.root, far, name),
    );
  for (const [stylesheet, absent] of [
    ["src/near/plain.css", "plain.css"],
    ["src/near/partial.scss", "_partial.scss"],
    ["src/near/linked.css", "linked.css"],
    ["src/near/crossed.css", "crossed.css"],
  ] as const) {
    const { text, metadataInputs } = await fixture.transform(stylesheet);
    assert.match(text, color, stylesheet);
    assert.equal(metadataInputs[`${near}/${absent}`], null, stylesheet);
  }
  await fixture.sidecar.call("shutdown");
});

test("a base records no absence for a file that it holds", async (context) => {
  const fixture = await workspace(context, probe);
  const { head } = fixture.roots;
  const text = ".ui { color: teal }";
  await fixture.write("head", "node_modules/ui/package.json", '{"name":"ui"}');
  await fixture.write("head", "node_modules/ui/theme.css", text);
  for (const side of sides)
    await fixture.write(side, "packages/ui/package.json", '{"name":"ui"}');
  await fixture.write("base", "packages/ui/theme.css", text);
  await link(path.join(head, "packages/ui"), path.join(head, far));
  await fixture.write("base", stylesheet, '@import "ui/theme.css";');
  const setup = { ...fixture.params("base"), entryFiles: [] };
  const { sidecar } = await viteFixtureWorker(context, setup.sourceRoot);
  const result = await sidecar.call<ViteCssResult>("transformViteCss", {
    setup,
    stylesheet,
    file: path.join(setup.sourceRoot, stylesheet),
  });
  assert.match(result.text, color);
  assert.notEqual(result.metadataInputs["packages/ui/theme.css"], null);
  await sidecar.call("shutdown");
});
