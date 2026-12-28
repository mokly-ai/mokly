import assert from "node:assert/strict";
import path from "node:path";
import test, { type TestContext } from "node:test";

import type { CatalogueReadModel } from "../packages/model/dist/index.js";

import { coldBaseFixture } from "./helpers/cold_base_fixture.js";
import { completed, consumer, serve } from "./helpers/mokly_serve.js";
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

const baseSelections = (stderr: string) =>
  timings(stderr).filter(
    ({ stage, event }) =>
      stage === "review.base-dependencies" && event === "end",
  );

const baseTiers = (stderr: string) =>
  baseSelections(stderr).map(({ tier }) => tier);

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

/** Read each comparison of a running Serve with its complete diagnostics. */
function comparisons(
  running: Awaited<ReturnType<typeof serve>>,
  host: string,
  signal: AbortSignal,
) {
  let revision = 0;
  let seen = 0;
  return async () => {
    const { index } = await completed(host, signal, "home", fetch, {
      afterRevision: revision,
      requireReady: true,
    });
    revision = index.revision;
    const end = await running.wait(
      "stderr",
      /^\[mokly:timing\] (?=.*"event":"end")(?=.*"stage":"changes.classify").+\n/mu,
      seen,
    );
    const from = seen;
    seen += end.index + end[0].length;
    const stderr = running.output.stderr.slice(from, seen);
    return {
      tiers: baseTiers(stderr),
      removed: index.removedEntries.map(({ entry }) => entry.path),
      stderr,
    };
  };
}

const home = (text: string) => `---\ntitle: Home\n---\n<p>${text}</p>`;

test("Serve counts main dependencies only while Storybook selects sources", async (context) => {
  const { root, env, configure } = await storybookConsumer(context);
  await write(root, "specs/home.screen.html", home("Home"));
  await configure(undefined);
  const running = await serve(
    context,
    root,
    env,
    ["--base=HEAD", "--debug-timings"],
    true,
  );
  try {
    const next = comparisons(running, await running.ready(), context.signal);
    const discovered = await next();
    assert.deepEqual(discovered.tiers, [3], discovered.stderr);
    assert.match(discovered.stderr, /lack "packages\/docs\/node_modules"/u);

    await configure(stories, url);
    const linked = await next();
    assert.deepEqual(linked.tiers, [2], linked.stderr);
    assert.doesNotMatch(linked.stderr, /lack "packages/u);

    await configure(undefined, url);
    const again = await next();
    assert.deepEqual(again.tiers, [3], again.stderr);
  } finally {
    await running.close();
  }
});

test("Serve reuses a base until the install that selects its own Storybook sources changes", async (context) => {
  const configuration = (part: string) =>
    JSON.stringify({
      parts: [
        { roots: [{ dir: "specs" }] },
        { roots: [{}], storybook: `packages/${part}/.storybook` },
      ],
    });
  const main = 'module.exports = { stories: [require("story-location")] };';
  const story = `export default { render: () => <output>Card</output> };
    export const Primary = {};`;
  const root = await consumer(context, {
    ".gitignore": "node_modules/\n.context/\n",
    "mokly.config.json": configuration("history"),
    "specs/home.screen.html": home("Original"),
    "packages/history/.storybook/main.cjs": main,
    "packages/history/one/history-one.stories.tsx": story,
    "packages/history/two/history-two.stories.tsx": story,
    "packages/working/.storybook/main.cjs": main,
    "packages/working/current/working.stories.tsx": story,
  });
  const install = (part: string, folder: string) =>
    packageAt(
      path.join(root, `packages/${part}/node_modules/story-location`),
      "story-location",
      `module.exports = "../${folder}";`,
      "index.cjs",
    );
  await install("history", "one");
  await install("working", "current");
  for (const args of [
    ["init", "-q"],
    ["config", "user.name", "Mokly Test"],
    ["config", "user.email", "test@mokly.invalid"],
    ["add", "-A"],
    ["commit", "-qm", "base discovery"],
  ])
    await git(root, ...args);
  await write(root, "mokly.config.json", configuration("working"));
  const running = await serve(
    context,
    root,
    process.env,
    ["--base=HEAD", "--debug-timings"],
    true,
    3,
  );
  try {
    const next = comparisons(running, await running.ready(), context.signal);
    const eager = await next();
    assert.deepEqual(eager.tiers, [1], eager.stderr);
    // Only a base that Serve prepared before the comparison has no parent stage.
    assert.equal(baseSelections(eager.stderr)[0]?.parentId, undefined);
    assert.deepEqual(eager.removed, ["history-one"]);

    await write(root, "specs/home.screen.html", home("First edit"));
    const kept = await next();
    assert.deepEqual(kept.tiers, [], kept.stderr);
    assert.deepEqual(kept.removed, ["history-one"]);

    await install("history", "two");
    await write(root, "packages/history/node_modules/.package-lock.json", "{}");
    await write(root, "specs/home.screen.html", home("Second edit"));
    const refreshed = await next();
    assert.deepEqual(refreshed.tiers, [1], refreshed.stderr);
    assert.deepEqual(refreshed.removed, ["history-two"]);
  } finally {
    await running.close();
  }
});
