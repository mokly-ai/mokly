import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { currentDocumentPath } from "@mokly/model";

import type { LiveLinkTable } from "../packages/mokly/src/generated/sidecar/LiveLinkTable.js";

import { consumer } from "./helpers/mokly_serve.js";
import { build, json, write } from "./helpers/static_changes.js";

test("adding a link target updates the fixed tables but not existing live documents", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": '{"colorSchemes":["light","dark"]}',
    "specs/screen.mockup.ts": `import React from "react";
      import { defineScreen } from "@mokly/mokly";
      export default defineScreen({
        path: "nested/screen", title: "Screen", description: "",
        render: () => React.createElement("h1", null, "Screen"),
      });`,
  });
  const run = () =>
    build(root, ["--no-changes", "--strict"], "plain", context.signal);
  const before = await run();
  const directory = path.join(before.output, currentDocumentPath("mokly.live"));
  const names = [
    "links.desktop.dark.json",
    "links.desktop.light.json",
    "links.mobile.dark.json",
    "links.mobile.light.json",
  ];
  const list = async () =>
    (await fs.readdir(directory))
      .filter((file) => file.endsWith(".json"))
      .sort();
  assert.deepEqual(await list(), names);
  const document = path.join(
    before.output,
    currentDocumentPath("nested/screen/index.mobile.dark.html"),
  );
  const oldBytes = await fs.readFile(document);
  await write(root, "specs/target.md", "# Target\n\nA new destination.\n");
  await run();
  assert.deepEqual(await list(), names);
  assert.deepEqual(await fs.readFile(document), oldBytes);
  const table = await json<LiveLinkTable>(directory, "links.mobile.dark.json");
  assert.deepEqual(table, {
    version: 1,
    routes: {
      "nested/screen": "nested/screen/index.mobile.dark.html",
      target: "target/index.dark.html",
    },
  });
});
