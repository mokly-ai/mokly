import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { consumer, serve } from "./helpers/mokly_serve.js";
import { command } from "./helpers/static_publication.js";

const failed = (view: string) =>
  `[mokly/warning] entry/Down/index.${view}.html: story "specs/entry.stories.tsx#Down" could not render; add the "!mokly" tag to leave it out: server is down`;

test("a loader of a failed story does not change the next story of a build", async (context) => {
  const root = await consumer(context, {
    "specs/entry.stories.tsx": `
      const next = new Promise((done) => { globalThis.started = done; });
      export default { title: "entry", render: () => <p>mark={globalThis.mark ?? "clear"}</p> };
      export const First = {};
      export const Down = { loaders: [
        async () => { throw new Error("server is down"); },
        async () => { await next; globalThis.mark = "late"; },
      ] };
      export const Next = { loaders: [async () => {
        globalThis.started();
        await new Promise(setImmediate);
      }] };`,
  });
  const result = await command(
    root,
    "build",
    ["--no-changes", "--sidecars", "1"],
    "plain",
    {},
    context.signal,
  ).result;
  assert.equal(result.code, 0, result.stderr);
  const warnings = result.stderr
    .split(/\r?\n/)
    .filter((line) => line.startsWith("[mokly/"));
  assert.deepEqual(warnings.sort(), [failed("desktop"), failed("mobile")]);
  for (const file of ["entry", "entry/Down", "entry/Next"]) {
    const html = await fs.readFile(
      path.join(
        root,
        "mokly-static/static/mokly-generated",
        file,
        "index.mobile.html",
      ),
      "utf8",
    );
    assert.match(
      html.replaceAll("<!-- -->", ""),
      file === "entry/Down" ? /server is down/ : /<p>mark=clear<\/p>/,
    );
  }
});

test("one edit replaces a process with a late loader and another React of the setup", async (context) => {
  const story = `
    export default { title: "entry", render: () => <p /> };
    export const Down = { loaders: [
      async () => { throw new Error("server is down"); },
      () => new Promise(() => {}),
    ] };`;
  const root = await consumer(context, {
    "mokly.config.json": '{"compiler":"vite","storybook":".storybook"}',
    "specs/entry.stories.tsx": story,
    ".storybook/main.mjs":
      'export default { framework: "@storybook/react-vite", stories: ["../specs/*.stories.tsx"] };',
    "installed/node_modules/fixture-common/package.json":
      '{"name":"fixture-common"}',
    "installed/node_modules/fixture-common/index.js":
      'exports.React = require("react");',
    "vite.config.mjs": `
      import path from "node:path";
      import "./installed/node_modules/fixture-common/index.js";
      const file = (name) => path.resolve(import.meta.dirname, name);
      export default { resolve: { alias: {
        react: file("selected/node_modules/react"),
        "react-dom": file("selected/node_modules/react-dom"),
        "fixture-common": file("installed/node_modules/fixture-common"),
      } } };`,
  });
  for (const name of ["react", "react-dom", "scheduler"])
    await fs.cp(
      path.resolve("node_modules", name),
      path.join(root, "selected/node_modules", name),
      { recursive: true },
    );
  const server = await serve(context, root, process.env, [], true);
  const url = await server.ready();
  const { signal } = server;
  const shown = async (file: string, text: string) => {
    const page = `${url}/static/mokly-generated/${file}.html`;
    const events = await fetch(`${url}/mokly-viewer/events`, { signal });
    const stream = events.body!.getReader();
    for (;;) {
      const html = await (await fetch(page, { signal })).text();
      if (html.replaceAll("<!-- -->", "").includes(text)) break;
      await stream.read();
    }
    await stream.cancel();
  };
  // The process that gets the edit holds the loader of the last of these views.
  for (const view of ["desktop", "mobile"])
    await shown(`entry/index.${view}`, "server is down");
  await fs.writeFile(
    path.join(root, "specs/entry.stories.tsx"),
    `import React from "react"; import common from "fixture-common"; ${story}
     export const Good = { render: () => <p>{String(common.React === React)}</p> };`,
  );
  await shown("entry/Good/index.mobile", "<p>true</p>");
  await server.close();
});
