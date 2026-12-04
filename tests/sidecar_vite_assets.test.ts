import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { logoPng, logoSvg, viteAssetFixture } from "./fixtures/vite_assets.js";
import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { command } from "./helpers/static_publication.js";

test("Vite component image imports link to the delivered files in composed documents", async (context) => {
  const root = await viteAssetFixture(context);
  const result = await command(root, "build", [
    "--no-changes",
    "--out=.context/site",
    "--sidecars=1",
  ]).result;
  assert.equal(result.code, 0, result.stderr);
  const generated = path.join(root, ".context/site/static/mokly-generated");
  const html = await fs.readFile(
    path.join(generated, "gallery/index.mobile.html"),
    "utf8",
  );
  assert.match(html, /src="\.\.\/assets\/media\/logo\.png"/u);
  assert.deepEqual(
    await fs.readFile(path.join(generated, "assets/media/logo.png")),
    logoPng,
  );
});

test("Vite delivers a small SVG as a file and preserves explicit raw and inline imports", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write(
    "vite.config.ts",
    'export default { publicDir: "public-files", build: { assetsInlineLimit: 4096 } };',
  );
  await fixture.write("public-files/logo.svg", logoSvg);
  await fixture.write("src/variants.svg", logoSvg);
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage(
      "`<p>${logo}</p><pre>${raw}</pre><code>${inline}</code>`",
      `
      import logo from "../public-files/logo.svg";
      import raw from "./variants.svg?raw";
      import inline from "./variants.svg?inline";
    `,
    ),
  );
  const bundle = await fixture.compile();
  const { html } = await fixture.render(bundle);
  assert.match(html, /<p>mokly-asset:\[public-files\/logo\.svg\]<\/p>/u);
  assert.ok(html.includes(`<pre>${logoSvg}</pre>`), html);
  assert.match(html, /<code>data:image\/svg\+xml,/u);
  assert.deepEqual(
    bundle.modules
      .filter(({ importedAsset }) => importedAsset)
      .map(({ path }) => path),
    ["public-files/logo.svg"],
  );
  await fixture.sidecar.call("shutdown");
});

test("Vite retains URL imports and installed asset identities through recompilation and recipe restore", async (context) => {
  const fixture = await reviewFixture(context);
  const manifest = '{"exports":{"./logo.svg":"./logo.svg"}}';
  const installed = "extra/node_modules/@fixture/assets";
  const sourceAsset = "src/logo.svg";
  await fixture.write(sourceAsset, logoSvg);
  await fixture.write(`${installed}/package.json`, manifest);
  await fixture.write(`${installed}/logo.svg`, logoSvg);
  fixture.params.moduleResolution.packageRoots.push(
    path.join(fixture.root, "extra"),
  );
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage(
      "`${logo}|${installed}`",
      `
      import logo from "./logo.svg?url";
      import installed from "@fixture/assets/logo.svg";
    `,
    ),
  );
  const bundle = await fixture.compile();
  const installedAsset = "node_modules/.mokly-roots/1/@fixture/assets/logo.svg";
  const digest = createHash("sha256").update(logoSvg).digest("hex");
  assert.deepEqual(
    bundle.modules.filter(({ importedAsset }) => importedAsset),
    [
      { path: installedAsset, digest, imports: [], importedAsset: true },
      { path: sourceAsset, digest, imports: [], importedAsset: true },
    ],
  );
  assert.deepEqual(
    bundle.modules.find(({ path }) => path === "src/review.mockup.ts")?.imports,
    [sourceAsset, installedAsset],
  );
  const cachedTransforms = await fixture.compile();
  assert.deepEqual(cachedTransforms.modules, bundle.modules);

  await fixture.replaceWorker();
  await fs.rm(path.join(fixture.root, sourceAsset));
  await fs.rm(path.join(fixture.root, `${installed}/logo.svg`));
  await fixture.sidecar.call("restoreGeneration", {
    ...bundle,
    params: fixture.params,
  });
  const { html } = await fixture.render(bundle);
  assert.equal(
    html,
    `<html><head></head><body>mokly-asset:[${sourceAsset}]|mokly-asset:[${installedAsset}]</body></html>`,
  );
  assert.deepEqual(fixture.sidecar.operations, []);
  await fixture.sidecar.call("shutdown");
});
