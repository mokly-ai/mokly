import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { completed, consumer, serve } from "./helpers/mokly_serve.js";
import { nativeRoot } from "./helpers/native_resolution.js";
import { build, write } from "./helpers/static_changes.js";
import { command } from "./helpers/static_publication.js";

const stories = (prefix: string) =>
  `module.exports = { stories: [{ directory: "../specs", titlePrefix: "${prefix}" }] };`;
const story = (render = "null", title = "Button") => `import fs from "node:fs";
  export default { title: "Controls/${title}", render: () => ${render} };
  export const Primary = {};`;
const readsPrefix = `import fs from "node:fs";
  const titlePrefix = fs.readFileSync(new URL("./prefix.txt", import.meta.url), "utf8");
  export default { stories: [{ directory: "../specs", titlePrefix }] };`;
const options = ["--strict", "--no-changes"];
const unreadableSkip =
  (process.platform === "win32" || process.getuid?.() === 0) &&
  "the file mode does not stop a read";
const fallback = "controls-button--primary";
const linked = "library-controls-button--primary";

/** A consumer whose Storybook folder holds `files`, and `links` to a folder outside it. */
async function linkedConsumer(
  context: TestContext,
  files: Record<string, string>,
  links: Record<string, string>,
  { dir = "specs", render }: { dir?: string; render?: string } = {},
) {
  const outside = await nativeRoot(context);
  await write(
    outside,
    "main.js",
    `require("node:fs").writeFileSync(__dirname + "/ran", ""); ${stories("Outside")}`,
  );
  await write(outside, "package.json", '{"name":"outside-manifest"}');
  await write(outside, "prefix.txt", "Library");
  await write(outside, "unreadable.js", stories("Outside"));
  await fs.chmod(path.join(outside, "unreadable.js"), 0o000);
  const root = await consumer(context, {
    "mokly.config.json": JSON.stringify({
      roots: [dir ? { dir } : {}],
      storybook: { config: ".storybook", url: "https://example.com/" },
    }),
    "specs/button.stories.ts": story(render),
    ...Object.fromEntries(
      Object.entries(files).map(([name, text]) => [`.storybook/${name}`, text]),
    ),
  });
  for (const [name, target] of Object.entries(links)) {
    const link = path.join(root, ".storybook", name);
    await fs.mkdir(path.dirname(link), { recursive: true });
    await fs.symlink(path.join(outside, target), link, "file");
  }
  return { root, outside };
}

const storyUrl = (id: string) => ({
  name: "Primary",
  url: `https://example.com/?path=/story/${id}`,
});

async function publishedText(directory: string) {
  const files = await fs.readdir(directory, {
    recursive: true,
    withFileTypes: true,
  });
  const texts = files
    .filter((file) => file.isFile())
    .map((file) => fs.readFile(path.join(file.parentPath, file.name), "utf8"));
  return (await Promise.all(texts)).join("\n");
}

for (const [name, files, links, id] of [
  ["main file", {}, { "main.js": "main.js" }, fallback],
  [
    "folder manifest",
    { "main.js/index.js": stories("Library") },
    { "main.js/package.json": "package.json" },
    linked,
  ],
  ["folder entry", {}, { "main.js/index.js": "main.js" }, fallback],
  [
    "unreadable folder entry",
    {},
    { "main.js/index.js": "unreadable.js" },
    fallback,
  ],
] as const)
  test(`A build with story links accepts a Storybook ${name} linked from outside`, async (context) => {
    const { root, outside } = await linkedConsumer(context, files, links);
    const { index, output, stdout, stderr } = await build(
      root,
      options,
      "plain",
      context.signal,
    );
    assert.deepEqual(index.components[0]?.story, storyUrl(id));
    await assert.rejects(fs.access(path.join(outside, "ran")), {
      code: "ENOENT",
    });
    const text = [stdout, stderr, await publishedText(output)].join("\n");
    const target = path.join(outside, Object.values(links)[0]!);
    await fs.chmod(target, 0o600);
    const digest = createHash("sha256").update(await fs.readFile(target));
    for (const secret of [
      digest.digest("hex"),
      outside,
      await fs.realpath(outside),
      "outside-manifest",
      "titlePrefix",
    ])
      assert.equal(text.includes(secret), false, secret);
  });

test("A build whose roots come from main refuses a manifest linked from outside", async (context) => {
  const { root } = await linkedConsumer(
    context,
    { "main.js/index.js": stories("Library") },
    { "main.js/package.json": "package.json" },
    { dir: "" },
  );
  const result = await command(
    root,
    "build",
    ["--out=.context/site", ...options],
    "plain",
    {},
    context.signal,
  ).result;
  assert.equal(result.code, 1);
  assert.match(
    result.stderr,
    /\[mokly\/export-invalid\] Inputs changed during the build: .*main\.js[/\\]package\.json/,
  );
});

const render = (action: string) => `(fs.${action}, null)`;
const rewrite = render('writeFileSync(process.env.EDITED!, "Edited")');
for (const [name, files, links, edited, action, input] of [
  [
    "edits a data file",
    { "main.mjs": readsPrefix, "prefix.txt": "Library" },
    {},
    ".storybook/prefix.txt",
    rewrite,
    "prefix.txt",
  ],
  [
    "edits a data file linked from outside",
    { "main.mjs": readsPrefix },
    { "prefix.txt": "prefix.txt" },
    "prefix.txt",
    rewrite,
    "prefix.txt",
  ],
  [
    "opens an unreadable entry linked from outside",
    {},
    { "main.js/index.js": "unreadable.js" },
    "unreadable.js",
    render("chmodSync(process.env.EDITED!, 0o600)"),
    "index.js",
  ],
] as const)
  test(
    `A build stops when a render ${name} that only gives story links`,
    { skip: action !== rewrite && unreadableSkip },
    async (context) => {
      const { root, outside } = await linkedConsumer(context, files, links, {
        render: action,
      });
      const result = await command(
        root,
        "build",
        ["--out=.context/site", ...options],
        "plain",
        {
          EDITED: path.join(Object.keys(links).length ? outside : root, edited),
        },
        context.signal,
      ).result;
      assert.equal(result.code, 1);
      const message =
        "[mokly/export-invalid] Inputs changed during the build: ";
      assert.ok(result.stderr.includes(message), result.stderr);
      assert.ok(
        result.stderr.includes(`${input}. Build again.`),
        result.stderr,
      );
      const output = result.stdout + result.stderr;
      assert.equal(output.includes(path.basename(outside)), false, output);
    },
  );

test("Story links follow a data file linked from outside in each build and rebuild", async (context) => {
  const { root, outside } = await linkedConsumer(
    context,
    { "main.mjs": readsPrefix },
    { "prefix.txt": "prefix.txt" },
  );
  const built = async () => {
    const result = await build(root, options, "plain", context.signal);
    const text = [result.stdout, result.stderr];
    text.push(await publishedText(result.output));
    assert.equal(text.join("\n").includes(outside), false);
    return result.index.components[0]?.story;
  };
  assert.deepEqual(await built(), storyUrl(linked));
  await write(outside, "prefix.txt", "Edited");
  assert.deepEqual(await built(), storyUrl(`edited-${fallback}`));

  const running = await serve(context, root, process.env, [], true);
  const url = await running.ready();
  let current = await completed(url, running.signal, "button");
  assert.deepEqual(
    current.index.components[0]?.story,
    storyUrl(`edited-${fallback}`),
  );
  await write(outside, "prefix.txt", "Latest");
  await write(root, "specs/button.stories.ts", story("null", "Toggle"));
  const expected = storyUrl("latest-controls-toggle--primary").url;
  while (current.index.components[0]?.story?.url !== expected)
    current = await completed(url, running.signal, "button", fetch, {
      afterRevision: current.index.revision,
    });
  await running.close();
});

for (const [name, files, links, before, repair] of [
  [
    "the entry that the manifest names appears",
    {
      "main.js/package.json": '{"main":"lib/entry"}',
      "main.js/index.js": stories("Earlier"),
      "main.js/lib/note.txt": "The folder of the entry exists.",
    },
    {},
    "earlier-",
    "main.js/lib/entry.js",
  ],
  [
    "a file replaces an entry linked from outside",
    {},
    { "main.js/index.js": "main.js" },
    "",
    "main.js/index.js",
  ],
  [
    "a file replaces an unreadable entry linked from outside",
    {},
    { "main.js/index.js": "unreadable.js" },
    "",
    "main.js/index.js",
  ],
] as const)
  test(`Serve reads a Storybook main folder again when ${name}`, async (context) => {
    const { root } = await linkedConsumer(context, files, links);
    const running = await serve(context, root, process.env, [], true);
    const url = await running.ready();
    let current = await completed(url, running.signal, "button");
    const reaches = async (id: string) => {
      while (current.index.components[0]?.story?.url !== storyUrl(id).url)
        current = await completed(url, running.signal, "button", fetch, {
          afterRevision: current.index.revision,
        });
    };
    await reaches(before + fallback);
    await fs.rm(path.join(root, ".storybook", repair), { force: true });
    await write(root, `.storybook/${repair}`, stories("Library"));
    await reaches(linked);
    await running.close();
  });
