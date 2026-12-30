import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { ViteCssResult } from "../packages/mokly/src/generated/sidecar/ViteCssResult.js";
import { linkSteps } from "../packages/mokly/src/sidecar/storybook-links.js";

import {
  css,
  folderColorMain,
  postcss,
  servedStyles,
} from "./fixtures/storybook_stylesheet_setups.js";
import { viteFixtureWorker } from "./fixtures/vite/support.js";
import { htmlScreen } from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";
import { link } from "./helpers/native_resolution.js";
import { bundleParams } from "./helpers/sidecar.js";

// Windows never reads the file in these targets, as the test of the steps shows.
const skip = process.platform === "win32";

test("Serve follows each link on the way to the Storybook folder of a standalone stylesheet", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": JSON.stringify({
      compiler: "vite",
      roots: [{ dir: "specs" }],
      stylesheets: [{ match: "**", stylesheets: ["loose/site.css"] }],
    }),
    "specs/home.screen.html": htmlScreen,
    "loose/site.css": css,
    "postcss.config.cjs": postcss("olive"),
    "store/navy/main.ts": folderColorMain,
    "store/teal/main.ts": folderColorMain,
  });
  const at = (file: string) => path.join(root, file);
  await link(at("links/current"), at(".storybook"));
  await link(at("books/ready"), at("links/current"));
  const served = await servedStyles(context, root);
  await served.shows(/color:\s*olive/u);
  await fs.mkdir(at("books"));
  await fs.rename(at("store/navy"), at("books/ready"));
  await served.shows(/color:\s*ready/u);
  // The new link reaches the same folder, so only the way to the folder changes.
  await link(at("books/ready"), at("links/latest"));
  await fs.rm(at("links/current"));
  await link(at("links/latest"), at("links/current"));
  await served.shows(/color:\s*ready/u);
  await fs.rm(at("links/latest"));
  await link(at("store/teal"), at("links/latest"));
  await served.shows(/color:\s*teal/u);
  await served.close();
});

test("Serve follows a link on the way to the Storybook folder of one of two parts", async (context) => {
  const screen = (title: string) => `import React from "react";
    import { defineScreen } from "@mokly/mokly"; import "./theme.css";
    export default defineScreen({ title: "${title}", description: "",
      render: () => <p className="theme">${title}</p> });`;
  const root = await consumer(context, {
    "mokly.config.json": JSON.stringify({
      compiler: "vite",
      parts: ["first", "second"].map((part) => ({
        roots: [{ dir: `${part}/specs` }],
        storybook: `${part}/book`,
      })),
    }),
    "first/specs/home.mockup.tsx": screen("Home"),
    "first/specs/theme.css": css,
    "second/specs/other.mockup.tsx": screen("Other"),
    "second/specs/theme.css": css,
    "second/book/main.ts": folderColorMain,
    "store/navy/main.ts": folderColorMain,
    "store/teal/main.ts": folderColorMain,
  });
  const at = (file: string) => path.join(root, file);
  await link(at("links/current"), at("first/book"));
  await link(at("store/navy"), at("links/current"));
  const served = await servedStyles(context, root);
  await served.shows(/color:\s*navy/u);
  await fs.rm(at("links/current"));
  await link(at("store/teal"), at("links/current"));
  await served.shows(/color:\s*teal/u);
  await served.close();
});

test(
  "Serve sees what replaces a file on the way to the Storybook folder",
  { skip },
  async (context) => {
    const replacements = {
      directory: async (at: (file: string) => string) => {
        await fs.rm(at("way/notes"));
        await fs.mkdir(at("way/notes"));
      },
      link: async (at: (file: string) => string) => {
        await fs.symlink("../ready/notes", at("way/new"));
        await fs.rename(at("way/new"), at("way/notes"));
      },
      parent: async (at: (file: string) => string) => {
        await fs.rename(at("way"), at("old"));
        await fs.rename(at("ready"), at("way"));
      },
      "folder behind a new link": async (at: (file: string) => string) => {
        await fs.rename(at("way"), at("moved"));
        await fs.symlink("moved", at("way"));
        await fs.rm(at("moved/notes"));
        await fs.mkdir(at("moved/notes"));
      },
    };
    for (const replace of Object.values(replacements)) {
      const root = await consumer(context, {
        "mokly.config.json": JSON.stringify({
          compiler: "vite",
          roots: [{ dir: "specs" }],
          stylesheets: [{ match: "**", stylesheets: ["loose/site.css"] }],
        }),
        "specs/home.screen.html": htmlScreen,
        "loose/site.css": css,
        "postcss.config.cjs": postcss("olive"),
        "store/navy/main.ts": folderColorMain,
        "way/notes": "a file",
        "ready/notes/kept.txt": "",
      });
      const at = (file: string) => path.join(root, file);
      await fs.symlink("way/notes/../../store/navy", at(".storybook"));
      const served = await servedStyles(context, root);
      await served.shows(/color:\s*olive/u);
      await replace(at);
      await served.shows(/color:\s*navy/u);
      await served.close();
    }
  },
);

test(
  "a stylesheet reports the first path on the way to its Storybook folder that is no directory",
  { skip },
  async (context) => {
    const root = await consumer(context, {
      "package.json": '{"type":"module"}',
      "store/main.ts": folderColorMain,
      "loose/site.css": css,
      notes: "a file",
    });
    const folder = ".storybook";
    const at = (file: string) => path.join(root, file);
    for (const [target, broken] of [
      ["store", {}],
      ["notes/../store", { notes: null }],
      ["store/main.ts/../../notes/", { "store/main.ts": null }],
      ["notes/", { notes: null }],
      ["notes", { notes: null }],
      ["gone/../store", { gone: null }],
    ] as const) {
      await fs.rm(at(folder), { force: true });
      await fs.symlink(target, at(folder));
      const worker = await viteFixtureWorker(context, root);
      const result = await worker.sidecar.call<ViteCssResult>(
        "transformViteCss",
        {
          setup: bundleParams({
            vite: true,
            sourceRoot: root,
            entryFiles: [],
            storiesFiles: [],
            parts: [{ storybook: folder }],
          }),
          stylesheet: "loose/site.css",
          file: at("loose/site.css"),
        },
      );
      assert.deepEqual(
        result.storybookLinks,
        { [folder]: { [folder]: target, ...broken } },
        target,
      );
    }
  },
);

test("a graph's stylesheet reports only the Storybook folder of its graph and the links on the way", async (context) => {
  const parts = ["first", "second"];
  const main = "export default { framework: '@storybook/react-vite' };";
  const root = await consumer(context, {
    "package.json": '{"type":"module"}',
    "store/first/main.ts": main,
    "store/second/main.ts": main,
    "theme.css": css,
  });
  const at = (file: string) => path.join(root, file);
  for (const part of parts) {
    await link(at(`links/${part}`), at(`${part}/book`));
    await link(at(`store/${part}`), at(`links/${part}`));
  }
  const setup = bundleParams({
    vite: true,
    sourceRoot: root,
    entryFiles: [],
    storiesFiles: [],
    parts: parts.map((part) => ({ storybook: `${part}/book` })),
  });
  const worker = await viteFixtureWorker(context, root);
  for (const part of parts) {
    const folder = `${part}/book`;
    const result = await worker.sidecar.call<ViteCssResult>(
      "transformViteCss",
      {
        setup,
        owner: { kind: "graph", name: folder },
        stylesheet: "theme.css",
        file: at("theme.css"),
      },
    );
    assert.deepEqual(result.storybookSetups, { [folder]: `store/${part}` });
    assert.deepEqual(result.storybookLinks, {
      [folder]: {
        [folder]: await fs.readlink(at(folder)),
        [`links/${part}`]: await fs.readlink(at(`links/${part}`)),
      },
    });
  }
});

test("only Windows takes a name and the dots after it out of a link target", () => {
  const target = "notes/../links/./current/";
  assert.deepEqual(linkSteps(target, path.win32), ["links", "current"]);
  const all = ["notes", "..", "links", ".", "current"];
  assert.deepEqual(linkSteps(target, path.posix), all);
});
