import assert from "node:assert/strict";
import path from "node:path";
import test, { type TestContext } from "node:test";

import type { CatalogueReadModel } from "../packages/model/dist/index.js";

import { coldBaseFixture } from "./helpers/cold_base_fixture.js";
import { completed, serve } from "./helpers/mokly_serve.js";
import { link, packageAt } from "./helpers/native_resolution.js";
import { git, json, write } from "./helpers/static_changes.js";
import { command } from "./helpers/static_publication.js";
import { timings } from "./helpers/static_timings.js";

const docs = "packages/docs";
const folder = `${docs}/.storybook`;
const stories = `${docs}/stories`;
const url = "https://example.com/";

/** The `main.*` of the second part reads a package that no base install has. */
async function storybookConsumer(context: TestContext) {
  const { root, env } = await coldBaseFixture(2, context, { install: false });
  await git(
    root,
    "rm",
    "specs/dependency.mockup.ts",
    "specs/welcome.mockup.ts",
  );
  await git(root, "commit", "--amend", "--no-edit");
  await link(path.resolve("node_modules"), path.join(root, "node_modules"));
  await packageAt(
    path.join(root, docs, "node_modules/link-prefix"),
    "link-prefix",
    'module.exports = "Public Library";',
    "index.cjs",
  );
  await write(
    root,
    `${folder}/main.cjs`,
    `const titlePrefix = require("link-prefix");
     module.exports = { stories: [{ directory: "../stories", titlePrefix }] };`,
  );
  await write(
    root,
    `${stories}/card.stories.tsx`,
    `export default { render: () => <output>Card</output> };
     export const Primary = {};`,
  );

  const configure = (dir: string | undefined, url?: string) =>
    write(
      root,
      "mokly.config.json",
      JSON.stringify({
        parts: [
          { roots: [{ dir: "specs" }] },
          { roots: [{ dir }], storybook: { config: folder, url } },
        ],
      }),
    );
  return { root, env, configure };
}

const baseTiers = (stderr: string) =>
  timings(stderr)
    .filter(
      ({ stage, event }) =>
        stage === "review.base-dependencies" && event === "end",
    )
    .map(({ tier }) => tier);

test("Changes counts main dependencies only when Storybook selects sources", async (context) => {
  const { root, env, configure } = await storybookConsumer(context);
  const build = async (dir: string | undefined, url?: string) => {
    await configure(dir, url);
    const result = await command(
      root,
      "build",
      ["--base=HEAD", "--out=.context/site", "--sidecars=1", "--debug-timings"],
      "plain",
      env,
      context.signal,
    ).result;
    assert.equal(result.code, 0, result.stderr);
    const index = await json<CatalogueReadModel>(
      path.join(root, ".context/site"),
      "mokly-viewer/index.json",
    );
    assert.equal(index.changesStatus, "ready", result.stderr);
    const [tier] = baseTiers(result.stderr);
    return { tier, story: index.components[0]?.story, stderr: result.stderr };
  };

  const unlinked = await build(stories);
  assert.equal(unlinked.tier, 2, unlinked.stderr);
  assert.deepEqual(unlinked.story, { name: "Primary" });

  const linked = await build(stories, url);
  assert.deepEqual(linked.story, {
    name: "Primary",
    url: "https://example.com/?path=/story/public-library-card--primary",
  });
  assert.equal(linked.tier, 2, linked.stderr);

  const discovered = await build(undefined, url);
  assert.deepEqual(discovered.story, linked.story);
  assert.equal(discovered.tier, 3, discovered.stderr);
  assert.match(discovered.stderr, /lack "packages\/docs\/node_modules"/u);
});

test("Serve counts main dependencies only while Storybook selects sources", async (context) => {
  const { root, env, configure } = await storybookConsumer(context);
  await write(
    root,
    "specs/home.screen.html",
    "---\ntitle: Home\n---\n<p>Home</p>",
  );
  await configure(undefined);
  const running = await serve(
    context,
    root,
    env,
    ["--base=HEAD", "--debug-timings"],
    true,
  );
  const host = await running.ready();
  let revision = 0;
  let seen = 0;
  const next = async () => {
    const { index } = await completed(host, context.signal, "home", fetch, {
      afterRevision: revision,
      requireReady: true,
    });
    revision = index.revision;
    const stderr = running.output.stderr.slice(seen);
    seen = running.output.stderr.length;
    return { tier: baseTiers(stderr).at(-1), stderr };
  };

  const discovered = await next();
  assert.equal(discovered.tier, 3, discovered.stderr);
  assert.match(discovered.stderr, /lack "packages\/docs\/node_modules"/u);

  await configure(stories, url);
  const linked = await next();
  assert.equal(linked.tier, 2, linked.stderr);
  assert.doesNotMatch(linked.stderr, /lack "packages/u);

  await configure(undefined, url);
  const again = await next();
  assert.equal(again.tier, 3, again.stderr);
  await running.close();
});
