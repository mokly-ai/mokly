import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { frameworkProject } from "./fixtures/storybook_framework.js";
import { completed, consumer, serve } from "./helpers/mokly_serve.js";
import { build, write } from "./helpers/static_changes.js";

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
      roots: [
        {
          dir: "specs",
          storybook: {
            config: ".storybook",
            url: "https://example.com/storybook",
          },
        },
        { dir: "other" },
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
        relatedDocs: [],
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
    JSON.stringify({ roots: [{ dir: "specs", storybook }] });
  const root = await consumer(context, {
    "mokly.config.json": config(),
    ".storybook/main.ts": String.raw`import { appendFileSync } from "node:fs";
      appendFileSync(new URL("./evaluations.txt", import.meta.url), "main\n");
      export default { stories: ["../specs"] };`,
    "specs/button.stories.tsx": await fixture("untitled"),
  });
  const initial = await build(root, options, "plain", context.signal);
  await write(root, "mokly.config.json", config(".storybook"));
  const shorthand = await build(root, options, "plain", context.signal);
  await write(
    root,
    "mokly.config.json",
    config({ config: ".storybook", url: "https://example.com/storybook" }),
  );
  const linked = await build(root, options, "plain", context.signal);
  await write(
    root,
    "mokly.config.json",
    config({ config: ".storybook", url: "http://example.org/preview/" }),
  );
  const updated = await build(root, options, "plain", context.signal);
  await write(root, "mokly.config.json", config({ config: ".storybook" }));
  const unlinked = await build(root, options, "plain", context.signal);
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
  assert.equal(initial.index.components[0]?.views.length, 2);
  const views = ({ index }: typeof initial) =>
    index.components.map(({ path, views }) => [path, views]);
  assert.deepEqual(
    views(linked),
    views(initial),
    "added URL to implicit folder",
  );
  assert.deepEqual(
    views(linked),
    views(shorthand),
    "added URL to folder string",
  );
  assert.deepEqual(views(updated), views(linked), "changed URL");
  assert.deepEqual(views(unlinked), views(linked), "removed URL");
  assert.equal(
    await fs.readFile(path.join(root, ".storybook/evaluations.txt"), "utf8"),
    "main\nmain\n",
  );
});

test("Build reads a shared main once for root discovery, story titles, and framework lookup", async (context) => {
  const project = await frameworkProject(context);
  const { root, folder } = project;
  await write(
    root,
    "mokly.config.json",
    JSON.stringify({
      roots: [{ storybook: { config: folder, url: "https://example.com/" } }],
    }),
  );
  await write(
    root,
    `${folder}/main.ts`,
    String.raw`import { appendFileSync } from "node:fs";
     appendFileSync(new URL("./evaluations.txt", import.meta.url), "main\n");
     export default { framework: "fixture-framework", stories: [
       { directory: "..", titlePrefix: "Framework" },
     ] };`,
  );
  const { index } = await build(root, options, "plain", context.signal);
  assert.deepEqual(index.components[0]?.story, {
    name: "Primary",
    url: "https://example.com/?path=/story/framework-story--primary",
  });
  assert.equal(
    await fs.readFile(path.join(root, folder, "evaluations.txt"), "utf8"),
    "main\n",
  );
});

test("Serve adds story links when a watched main file appears", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": JSON.stringify({
      roots: [
        {
          dir: "specs",
          storybook: { config: ".storybook", url: "https://example.com/" },
        },
      ],
    }),
    ".storybook/preview.ts": "export default {};",
    "specs/button.stories.tsx": await fixture("untitled"),
  });
  const running = await serve(context, root, process.env, [], true);
  const url = await running.ready();
  const initial = await completed(url, running.signal, "button");
  assert.deepEqual(initial.index.components[0].story, { name: "First Item" });
  await write(
    root,
    ".storybook/main.ts",
    'export default { stories: [{ directory: "../specs", titlePrefix: "Library" }] };',
  );
  const updated = await completed(url, running.signal, "button", fetch, {
    afterRevision: initial.index.revision,
  });
  assert.deepEqual(updated.index.components[0].story, {
    name: "First Item",
    url: "https://example.com/?path=/story/library-button--first-item",
  });
  assert.deepEqual(
    updated.index.components[0].views,
    initial.index.components[0].views,
  );
  await running.close();
});

test("Serve restores a Storybook link when data read by a failed main is repaired", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": JSON.stringify({
      roots: [
        {
          dir: "specs",
          storybook: { config: ".storybook", url: "https://example.com/" },
        },
      ],
    }),
    ".storybook/main.mjs": `import { promises as fs } from "node:fs";
      const prefix = await fs.readFile(new URL("../.context/prefix.txt", import.meta.url), "utf8");
      if (!prefix.trim()) throw new Error("missing title prefix");
      export default { stories: [{ directory: "../specs", titlePrefix: prefix }] };`,
    ".context/prefix.txt": "",
    "specs/button.stories.tsx": await fixture("untitled"),
  });
  const running = await serve(context, root, process.env, [], true);
  const url = await running.ready();
  const initial = await completed(url, running.signal, "button");
  assert.deepEqual(initial.index.components[0].story, { name: "First Item" });
  await write(root, ".context/prefix.txt", "Library");
  const updated = await completed(url, running.signal, "button", fetch, {
    afterRevision: initial.index.revision,
  });
  assert.deepEqual(updated.index.components[0].story, {
    name: "First Item",
    url: "https://example.com/?path=/story/library-button--first-item",
  });
  await running.close();
});
