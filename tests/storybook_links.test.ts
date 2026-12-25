import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { frameworkProject } from "./fixtures/storybook_framework.js";
import { currentDetail } from "./helpers/detail_files.js";
import { consumer } from "./helpers/mokly_serve.js";
import { build, git, write } from "./helpers/static_changes.js";

const fixture = (name: string) =>
  fs.readFile(
    new URL(
      `./fixtures/sidecar/story-links/${name}.stories.tsx`,
      import.meta.url,
    ),
    "utf8",
  );

const options = ["--no-changes", "--strict"];

test("Build links titled stories, explicit IDs, and the first matching auto title", async (context) => {
  const untitled = await fixture("untitled");
  const root = await consumer(context, {
    "mokly.config.json": JSON.stringify({
      parts: [
        {
          roots: [{ dir: "specs" }],
          storybook: {
            config: ".storybook",
            url: "https://example.com/storybook",
          },
        },
        { roots: [{ dir: "other" }] },
      ],
    }),
    ".storybook/main.ts": `export default { stories: [
      { directory: "../specs", files: "matched/*.stories.tsx", titlePrefix: "Public Library" },
      { directory: "../specs/matched", titlePrefix: "Later" },
      { directory: "../specs", files: "titled.stories.tsx", titlePrefix: "Published" },
    ] };`,
    "specs/titled.stories.tsx": await fixture("titled"),
    "specs/explicit.stories.tsx": await fixture("explicit"),
    "specs/matched/auto.stories.tsx": untitled,
    "specs/unmatched.stories.tsx": untitled,
    "other/plain.stories.tsx": untitled,
    "other/ordinary.mockup.tsx": `
      import {defineComponent} from "@mokly/mokly";
      export const ordinary = defineComponent({
        path: "ordinary", title:"Ordinary", description:"An ordinary component.",
        propSchema: { type: "object", additionalProperties: false, properties: {} },
        render: () => <p>ordinary</p>,
      });
    `,
  });
  const { index } = await build(root, options, "plain", context.signal);
  const entries = Object.fromEntries(
    index.components.map(({ path, title, story }) => [path, { title, story }]),
  );
  const base = "https://example.com/storybook/?path=/story/";
  assert.deepEqual(entries, {
    explicit: {
      title: "Control",
      story: { name: "Default", url: base + "public-library-control--default" },
    },
    "matched/auto": {
      title: "auto",
      story: {
        name: "First Item",
        url: base + "public-library-matched-auto--first-item",
      },
    },
    ordinary: { title: "Ordinary", story: undefined },
    plain: { title: "plain", story: { name: "First Item" } },
    titled: {
      title: "Button",
      story: {
        name: "Collapsed",
        url: base + "published-example-button--primary",
      },
    },
    "titled/Custom": {
      title: "Custom",
      story: { name: "Custom", url: base + "published--custom" },
    },
    "titled/PlusId": { title: "Plus Id", story: { name: "Plus Id" } },
    "titled/UnderscoreId": {
      title: "Underscore Id",
      story: { name: "Underscore Id" },
    },
    "titled/EmptyId": { title: "Empty Id", story: { name: "Empty Id" } },
    "titled/TabId": { title: "Tab Id", story: { name: "Tab Id" } },
    "titled/LineFeedId": {
      title: "Line Feed Id",
      story: { name: "Line Feed Id" },
    },
    "titled/CarriageReturnId": {
      title: "Carriage Return Id",
      story: { name: "Carriage Return Id" },
    },
    "titled/TrailingControlId": {
      title: "Trailing Control Id",
      story: { name: "Trailing Control Id" },
    },
    "titled/AccentId": {
      title: "Accent Id",
      story: { name: "Accent Id", url: base + "contrôles--première" },
    },
    "titled/Computed": {
      title: "Computed",
      story: {
        name: "Computed",
        url: base + "published-example-button--computed",
      },
    },
    "titled/LargeButton": {
      title: "Large Button",
      story: {
        name: "Large Button",
        url: base + "published-example-button--large-button",
      },
    },
    unmatched: { title: "unmatched", story: { name: "First Item" } },
  });
});

test("Changing or removing a Storybook URL keeps document view keys", async (context) => {
  const config = (storybook?: string | { config: string; url?: string }) =>
    JSON.stringify({ roots: [{ dir: "specs" }], storybook });
  const root = await consumer(context, {
    ".gitignore": "node_modules/\n.context/\n",
    "mokly.config.json": config(),
    ".storybook/main.ts": String.raw`import { appendFileSync } from "node:fs";
      appendFileSync(new URL("./evaluations.txt", import.meta.url), "main\n");
      export default { stories: ["../specs"] };`,
    "specs/button.stories.tsx": await fixture("untitled"),
  });
  const buildViews = async (args = options) => {
    const result = await build(root, args, "plain", context.signal);
    const { views } = await currentDetail(result.output, "button");
    return {
      ...result,
      views: views.map(({ viewport, colorScheme, documentKey }) => ({
        viewport,
        colorScheme,
        documentKey,
      })),
    };
  };
  await git(root, "init", "-q");
  const initial = await buildViews();
  await write(root, "mokly.config.json", config(".storybook"));
  await git(root, "add", ".");
  await git(root, "config", "user.name", "Mokly Test");
  await git(root, "config", "user.email", "test@example.com");
  await git(root, "commit", "-qm", "Storybook without a URL");
  const base = await git(root, "rev-parse", "HEAD");
  const shorthand = await buildViews();
  await write(
    root,
    "mokly.config.json",
    config({ config: ".storybook", url: "https://example.com/storybook" }),
  );
  const linked = await buildViews(["--strict", `--base=${base}`]);
  assert.equal(linked.index.changesStatus, "ready", linked.stderr);
  assert.deepEqual(
    linked.index.components.map(({ path, changes }) => [path, changes]),
    [["button", { status: "ready", kind: "unmodified", included: false }]],
  );
  await write(
    root,
    "mokly.config.json",
    config({ config: ".storybook", url: "http://example.org/preview/" }),
  );
  const updated = await buildViews();
  await write(root, "mokly.config.json", config({ config: ".storybook" }));
  const unlinked = await buildViews();
  assert.deepEqual(
    [initial, shorthand, linked, updated, unlinked].map(
      ({ index }) => index.components[0]?.story,
    ),
    [
      { name: "First Item" },
      { name: "First Item" },
      {
        name: "First Item",
        url: "https://example.com/storybook/?path=/story/button--first-item",
      },
      {
        name: "First Item",
        url: "http://example.org/preview/?path=/story/button--first-item",
      },
      { name: "First Item" },
    ],
  );
  assert.equal(initial.views.length, 2);
  assert.deepEqual(linked.views, initial.views, "added URL to implicit folder");
  assert.deepEqual(linked.views, shorthand.views, "added URL to folder string");
  assert.deepEqual(updated.views, linked.views, "changed URL");
  assert.deepEqual(unlinked.views, linked.views, "removed URL");
  assert.equal(
    await fs.readFile(path.join(root, ".storybook/evaluations.txt"), "utf8"),
    "main\nmain\n",
  );
});

test("Build reads stories for discovery and loads the framework independently", async (context) => {
  const project = await frameworkProject(context);
  const { root, folder } = project;
  await write(
    root,
    "mokly.config.json",
    JSON.stringify({
      roots: [{}],
      storybook: { config: folder, url: "https://example.com/" },
    }),
  );
  await write(
    root,
    `${folder}/main.ts`,
    String.raw`import { appendFileSync } from "node:fs";
     appendFileSync(new URL("./evaluations.txt", import.meta.url), "main\n");
     const read = (field) =>
       appendFileSync(new URL("./evaluations.txt", import.meta.url), field + "\n");
     export default {
       get framework() {
         read("framework");
         return "fixture-framework";
       },
       get stories() {
         read("stories");
         return [{ directory: "..", titlePrefix: "Framework" }];
       },
     };`,
  );
  const { index } = await build(root, options, "plain", context.signal);
  assert.deepEqual(index.components[0]?.story, {
    name: "Primary",
    url: "https://example.com/?path=/story/framework-story--primary",
  });
  assert.equal(
    await fs.readFile(path.join(root, folder, "evaluations.txt"), "utf8"),
    "main\nstories\nmain\nframework\n",
  );
});
