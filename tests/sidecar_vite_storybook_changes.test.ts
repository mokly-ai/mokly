import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import {
  folder,
  story,
  storyMain,
  storyProject,
  storySource,
} from "./fixtures/storybook_vite.js";
import { completed, serve } from "./helpers/mokly_serve.js";
import { build, git, write } from "./helpers/static_changes.js";

test("Changes uses each commit's Storybook setup and dotenv values", async (context) => {
  const main = `${folder}/main.ts`;
  const env = "packages/ui/.env.development";
  const root = await storyProject(context, {
    [main]: storyMain(
      "base",
      undefined,
      "addons: ['fixture-storybook-addon'],",
    ),
    [env]: "STORYBOOK_FIXTURE=base-env\n",
    [story]: storySource(
      `'__STORYBOOK_SETUP__|' + import.meta.env.STORYBOOK_FIXTURE + '|' + import.meta.env.STORYBOOK_LOCAL + '|' + import.meta.env.STORYBOOK_ADDON`,
    ),
    ".gitignore": "node_modules/\n.context/\n.env.local\n",
    "packages/ui/.env.local": "STORYBOOK_LOCAL=local-env\n",
    "packages/ui/node_modules/fixture-storybook-addon/package.json":
      JSON.stringify({
        name: "fixture-storybook-addon",
        type: "module",
        exports: { "./preset": "./preset.js" },
      }),
    "packages/ui/node_modules/fixture-storybook-addon/preset.js": `export const env = values => ({ ...values, STORYBOOK_ADDON: 'installed-addon' });`,
  });
  for (const args of [
    ["init", "-q"],
    ["config", "user.name", "Mokly Test"],
    ["config", "user.email", "test@example.com"],
    ["add", "."],
    ["commit", "-qm", "base Storybook setup"],
    ["branch", "fixture-base"],
  ])
    await git(root, ...args);
  const base = await git(root, "rev-parse", "HEAD");
  await write(
    root,
    main,
    storyMain("head", undefined, "addons: ['fixture-storybook-addon'],"),
  );
  await write(root, env, "STORYBOOK_FIXTURE=head-env\n");
  await git(root, "commit", "-qam", "change Storybook setup");
  const { index, output, stderr } = await build(
    root,
    [],
    "plain",
    context.signal,
  );
  assert.equal(index.baseCommit, base, stderr);
  assert.ok(index.comparisonUrl, stderr);
  for (const [side, label] of [
    ["before", "base"],
    ["after", "head"],
  ] as const) {
    const html: string = await fs.readFile(
      path.join(
        output,
        index.comparisonUrl,
        "snapshots",
        side,
        "mokly-generated/card/index.mobile.html",
      ),
      "utf8",
    );
    assert.ok(
      html.includes(
        `<output>${label}:DEVELOPMENT|${label}-env|local-env|installed-addon</output>`,
      ),
      html,
    );
  }
});

test("Changes reads each side's production dotenv for Next.js Storybook", async (context) => {
  const env = "packages/ui/.env.production";
  const variable = "NEXT_PUBLIC_MOKLY_PRODUCTION_FIXTURE";
  const root = await storyProject(context, {
    [`${folder}/main.ts`]: `import { fileURLToPath } from 'node:url';
    export default {
      framework: { name: '@storybook/nextjs-vite', options: {
        nextConfigPath: fileURLToPath(new URL('../next.config.mjs', import.meta.url)),
      } },
      stories: ['../specs/*.stories.tsx'],
    };`,
    "packages/ui/next.config.mjs": "export default {};",
    [env]: `${variable}=base-production\n`,
    [story]: storySource(`process.env.${variable}`),
  });
  for (const args of [
    ["init", "-q"],
    ["config", "user.name", "Mokly Test"],
    ["config", "user.email", "test@example.com"],
    ["add", "."],
    ["commit", "-qm", "base Next.js Storybook setup"],
    ["branch", "fixture-base"],
  ])
    await git(root, ...args);
  await write(root, env, `${variable}=head-production\n`);
  await git(root, "commit", "-qam", "change production dotenv");
  const { index, output, stderr } = await build(
    root,
    [],
    "plain",
    context.signal,
    { NODE_ENV: "production" },
  );
  assert.ok(index.comparisonUrl, stderr);
  for (const [side, value] of [
    ["before", "base-production"],
    ["after", "head-production"],
  ] as const) {
    const html: string = await fs.readFile(
      path.join(
        output,
        index.comparisonUrl,
        "snapshots",
        side,
        "mokly-generated/card/index.mobile.html",
      ),
      "utf8",
    );
    assert.ok(html.includes(`<output>${value}</output>`), `${side}: ${html}`);
  }
});

test("Serve replaces the sidecar after a Storybook main edit and keeps it after a story edit", async (context) => {
  const source = (label: string) =>
    storySource(`'__STORYBOOK_SETUP__|${label}|' + process.pid`);
  const root = await storyProject(context, { [story]: source("story") });
  const running = await serve(context, root, process.env, [], true);
  const url = await running.ready();
  const read = async (label: string) => {
    const html = await (
      await fetch(`${url}/static/mokly-generated/card/index.mobile.html`, {
        signal: running.signal,
      })
    ).text();
    const match = new RegExp(`<output>${label}\\|(\\d+)</output>`).exec(html);
    assert.ok(match, html);
    return match[1];
  };
  const first = await completed(url, running.signal, "card");
  const pid = await read("merged:DEVELOPMENT\\|story");
  await write(root, story, source("edited"));
  const second = await completed(url, running.signal, "card", fetch, {
    afterRevision: first.index.revision,
  });
  assert.equal(await read("merged:DEVELOPMENT\\|edited"), pid);
  await write(root, `${folder}/main.ts`, storyMain("new-main"));
  await completed(url, running.signal, "card", fetch, {
    afterRevision: second.index.revision,
  });
  assert.notEqual(await read("new-main:DEVELOPMENT\\|edited"), pid);
  await running.close();
});
