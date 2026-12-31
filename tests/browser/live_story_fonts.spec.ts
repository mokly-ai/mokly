import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { currentDocumentPath } from "../../packages/model/dist/index.js";
import type { BundleResult } from "../../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { LiveRenderData } from "../../packages/mokly/src/generated/sidecar/LiveRenderData.js";
import type { RenderStoryResult } from "../../packages/mokly/src/generated/sidecar/RenderStoryResult.js";
import { folder, story } from "../fixtures/storybook_vite.js";
import {
  fontEnvironment,
  fontFixture,
  fontSources,
} from "../fixtures/storybook_vite_fonts.js";
import { restoredLivePart } from "../helpers/live_bundle.js";
import {
  bundleParams,
  installBindings,
  startSidecar,
} from "../helpers/sidecar.js";
import { write } from "../helpers/static_changes.js";
import { serveStaticFiles } from "../helpers/static_server.js";

const fontFile = path.resolve(
  "packages/viewer/src/shell/assets/fonts/Geist-Variable.woff2",
);

test("a live Next Storybook view keeps the Google and local fonts of its static view", async ({
  page,
}) => {
  const cleanup: Array<() => void | Promise<void>> = [];
  const context = {
    after: (fn: () => void | Promise<void>) => cleanup.push(fn),
  };
  try {
    await page.route("https://fonts.gstatic.com/**", (route) =>
      route.fulfill({
        path: fontFile,
        headers: { "Access-Control-Allow-Origin": "*" },
      }),
    );
    await page.goto(await fontPage(context));
    const original = await fontValues(page);
    expect(original[0]?.family).toMatch(/^"?Open Sans"?$/u);
    expect(original[1]?.family).toMatch(/^font-[a-f0-9]+$/u);
    expect(original.map(({ hasFace }) => hasFace)).toEqual([true, true]);
    expect(original.map(({ variable }) => variable)).toEqual([
      "'Open Sans'",
      `'${original[1]?.family}'`,
    ]);
    await page.getByRole("button", { name: "Start" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-state", "ready");
    expect(await fontValues(page)).toEqual(original);
  } finally {
    for (const close of cleanup.reverse()) await close();
  }
});

function fontValues(page: Page) {
  return Promise.all(
    (
      [
        ["Google", "--fixture-google-font"],
        ["Local", "--fixture-font"],
      ] as const
    ).map(([label, variable]) =>
      page.getByText(label, { exact: true }).evaluate((element, property) => {
        const style = getComputedStyle(element);
        const name = (family: string) => family.replace(/^["']|["']$/gu, "");
        return {
          className: element.className,
          family: style.fontFamily,
          variable: style.getPropertyValue(property),
          hasFace: [...document.fonts].some(
            ({ family }) => name(family) === name(style.fontFamily),
          ),
        };
      }, variable),
    ),
  );
}

async function fontPage(context: Parameters<typeof fontFixture>[0]) {
  const root = await fontFixture(context, true);
  for (const name of Object.keys(fontSources))
    await fs.copyFile(fontFile, path.join(root, name));
  const environment = { ...process.env, ...fontEnvironment(root) };
  const params = bundleParams({
    sourceRoot: root,
    vite: true,
    entryFiles: [],
    storiesFiles: [story],
    parts: [{ storybook: folder }],
  });
  const worker = startSidecar(context, root, environment);
  await worker.call("hello");
  const bundle = await worker.call<BundleResult>("bundle", params);
  const { generation } = bundle;
  await worker.call("cssModules", { generation, classMaps: {} });
  await installBindings(worker, generation);
  const document = currentDocumentPath("card/index.mobile.html");
  const output = currentDocumentPath("mokly.live");
  const table = `${output}/links.mobile.light.json`;
  const view: LiveRenderData = {
    entry: { path: "card", title: "Card" },
    props: {},
    colorScheme: "light",
    viewport: "mobile",
    linkBase: "",
    linkTable: path.posix.relative(path.posix.dirname(document), table),
  };
  const rendered = await worker.call<RenderStoryResult>("renderStory", {
    ...view,
    generation,
    storyId: `${story}#Primary`,
  });
  assert.ok("html" in rendered, JSON.stringify(rendered));
  await worker.call("shutdown");
  const { files, modules } = await restoredLivePart(
    context,
    params,
    bundle,
    environment,
  );
  const entry = modules[`${story}#default`];
  assert.ok(entry);
  const assets = currentDocumentPath("assets");
  const css = rendered.styles
    .map(({ css }) =>
      css.replaceAll(/mokly-asset:\[([^\]]+)\]/gu, `/${assets}/$1`),
    )
    .join("\n");
  const site = path.join(root, ".context", "font-browser");
  await write(
    site,
    document,
    `<!doctype html>
    <html><head><style>${css}</style></head><body>${rendered.html}
    <button id="start">Start</button>
    <script>
      document.getElementById("start").addEventListener("click", async () => {
        const flags = document.documentElement.dataset;
        try {
          const { start } = await import(${JSON.stringify(`/${output}/${entry}`)});
          await start({
            data: ${JSON.stringify(view)},
            failed: () => { flags.state = "failed"; },
          });
          flags.state = "ready";
        } catch (error) {
          flags.state = "failed";
          flags.error = String(error);
        }
      });
    </script></body></html>`,
  );
  await write(site, table, JSON.stringify({ version: 1, routes: {} }));
  for (const { name, text } of files)
    await write(site, path.join(output, name), text);
  for (const name of Object.keys(fontSources)) {
    const file = path.join(site, assets, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.copyFile(path.join(root, name), file);
  }
  const host = await serveStaticFiles(site);
  context.after(host.close);
  return `${host.url}/${document}`;
}
