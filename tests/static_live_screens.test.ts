import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { currentDocumentPath } from "@mokly/model";

import {
  familyDetailPath,
  removedEntryDetailPath,
} from "../packages/viewer/src/catalogue/delivery_paths.js";
import { readCatalogueIndex } from "../packages/viewer/src/catalogue/index_reader.js";
import { snapshotSidePath } from "../packages/viewer/src/navigation/routes.js";

import {
  detailWithoutLiveMarker,
  liveMarkers,
  staticLiveIndex,
} from "./helpers/live_catalogue.js";
import { consumer } from "./helpers/mokly_serve.js";
import { verifyInventory } from "./helpers/receiver/ownership.js";
import { build, git, write } from "./helpers/static_changes.js";
import { exchange } from "./helpers/static_exchange.js";
import {
  command,
  directory,
  publicationFixture,
  removeOutput,
  workspace,
} from "./helpers/static_publication.js";
import { observeBuild } from "./helpers/static_received.js";
import { timings } from "./helpers/static_timings.js";

const liveDir = currentDocumentPath("mokly.live/");

function definition(route: string, label: string, imports = "", fields = "") {
  return `${imports}
    import { createElement } from "react";
    import { defineScreen } from "@mokly/mokly";
    export default defineScreen({
      path: "${route}", title: "${route}", description: "",
      ${fields}
      render: () => createElement("h1", null, ${label}),
    });`;
}

test(
  "publish uploads current live files and leaves before documents static",
  { timeout: 120_000 },
  async (context) => {
    const root = await publicationFixture();
    context.after(() => fs.rm(root, { recursive: true, force: true }));
    await fs.symlink(
      path.join(workspace, "node_modules"),
      path.join(root, "node_modules"),
      "junction",
    );
    for (const [file, value] of Object.entries({
      "mokly.config.json":
        '{"colorSchemes":["light"],"review":{"base":"fixture-base"}}',
      "specs/current.mockup.ts": definition("current", '"Current"'),
      "specs/retired.mockup.ts": definition("retired", '"Retired"'),
      "specs/page.mockup.ts": `import { definePage } from "@mokly/mokly";
        export default definePage({ path: "page", title: "Page", description: "",
          render: () => "<!doctype html><html><head></head><body>Page</body></html>" });`,
    }))
      await write(root, file, value);
    await git(root, "add", ".");
    await git(root, "commit", "-qm", "base");
    await git(root, "branch", "fixture-base");
    await fs.rm(path.join(root, "specs/retired.mockup.ts"));
    await git(root, "add", "-u");
    await git(root, "commit", "-qm", "remove retired screen");
    const receiver = await exchange();
    context.after(receiver.close);
    const result = await observeBuild(
      receiver,
      command(
        root,
        "publish",
        [
          "--strict",
          "--debug-timings",
          "--repository=example.com/team/site",
          `--endpoint=${receiver.endpoint}`,
          "--token=private/a==",
        ],
        "plain",
        {},
        context.signal,
      ),
    ).result;
    if (result.stdout.includes("Mokly publish build: "))
      context.after(() => removeOutput(directory(result.stdout)));
    assert.equal(result.code, 0, result.stderr);
    assert.equal(receiver.completed, 1);
    const compiles = timings(result.stderr).filter(
      ({ stage }) => stage === "live.compile",
    );
    assert.deepEqual(
      compiles.map(({ event }) => event),
      ["start", "end"],
    );
    const inventory = receiver.completedInventories[0]!;
    const ownership = verifyInventory([...inventory]);
    const text = (file: string) => {
      const bytes = inventory.get(file);
      assert.ok(bytes, file);
      return bytes.toString();
    };
    const index = readCatalogueIndex(
      JSON.parse(text("mokly-viewer/index.json")),
    );
    assert.ok(index.comparisonUrl, result.stderr);
    const current = detailWithoutLiveMarker(text(familyDetailPath("current")));
    assert.deepEqual(liveMarkers(index, "current"), [true, true]);
    assert.deepEqual(
      current.views.map((view) => [view.state, view.sameDocument]),
      [
        ["unchanged", true],
        ["unchanged", true],
      ],
    );
    const document = text(currentDocumentPath("current/index.desktop.html"));
    assert.match(
      document,
      /<meta http-equiv="Content-Security-Policy" content="form-action 'none'"><template data-mokly-live-map="">[^<]+<\/template><template data-mokly-frame-probe="">/u,
    );
    const module = /&quot;module&quot;:&quot;\/([^&]+)&quot;/u.exec(
      document,
    )?.[1];
    assert.ok(module?.startsWith(liveDir));
    assert.ok(ownership.some(({ path }) => path === module));
    assert.match(
      document,
      /&quot;linkTable&quot;:&quot;\.\.\/mokly\.live\/links\.desktop\.light\.json&quot;/u,
    );
    assert.deepEqual(JSON.parse(text(`${liveDir}links.desktop.light.json`)), {
      version: 1,
      routes: {
        current: "current/index.desktop.html",
        home: "home/index.desktop.html",
        page: "page/index.html",
      },
    });
    assert.doesNotMatch(
      text(currentDocumentPath("page/index.html")),
      /data-mokly-live-map/u,
    );
    const historical = detailWithoutLiveMarker(
      text(removedEntryDetailPath(index.comparisonUrl, "retired")),
    );
    assert.equal(historical.views.length, 2);
    const removed = index.removedEntries.find(
      ({ entry }) => entry.path === "retired",
    )?.entry;
    assert.ok(removed?.kind === "screen");
    assert.ok(removed.views.every((view) => !Object.hasOwn(view, "live")));
    const retired = `${index.comparisonUrl}${snapshotSidePath("before")}mokly-generated/retired/index.desktop.html`;
    assert.match(text(retired), /Retired/u);
    assert.doesNotMatch(text(retired), /data-mokly-live-map|form-action/u);
    assert.ok(
      ownership.every(
        ({ path }) =>
          !path.startsWith(index.comparisonUrl!) ||
          !path.includes("mokly.live/"),
      ),
    );
  },
);

test("one strict warning groups the views that stay static for each cause", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": '{"colorSchemes":["light","dark"]}',
    "specs/builtin.mockup.ts": definition(
      "builtin",
      'basename("node/Built-in")',
      'import { basename } from "node:path";',
    ),
    "specs/oversized.mockup.ts": definition(
      "oversized",
      '"Oversized"',
      "",
      `propSchema: {type:"object", additionalProperties:false, properties:{text:{type:"string"}}},
        props: {text: "界".repeat(90000)},`,
    ),
    "specs/working.mockup.ts": definition("working", '"Working"'),
  });
  const result = await build(
    root,
    ["--no-changes", "--strict", "--sidecars=1"],
    "plain",
    context.signal,
  );
  const warnings = result.stderr
    .split("\n")
    .filter((line) => line.startsWith("[mokly/warning]"));
  assert.equal(warnings.length, 1, result.stderr);
  assert.match(
    warnings[0]!,
    /live: the browser compile reached a Node built-in, so 4 views stay static/u,
  );
  assert.match(warnings[0]!, /Node built-in node:path/u);
  assert.match(
    warnings[0]!,
    /the live map is too large, so 4 views stay static/u,
  );
  assert.equal(
    (warnings[0]!.match(/builtin\/index[^, )]*\.html/gu) ?? []).length,
    3,
  );
  assert.equal(
    (warnings[0]!.match(/oversized\/index[^, )]*\.html/gu) ?? []).length,
    3,
  );
  const index = await staticLiveIndex(result.output);
  for (const [entry, marker, label] of [
    ["builtin", undefined, "Built-in"],
    ["oversized", undefined, "Oversized"],
    ["working", true, "Working"],
  ] as const) {
    assert.deepEqual(liveMarkers(index, entry), [
      marker,
      marker,
      marker,
      marker,
    ]);
    const document = await fs.readFile(
      path.join(
        result.output,
        currentDocumentPath(`${entry}/index.desktop.html`),
      ),
      "utf8",
    );
    assert.equal(document.includes("data-mokly-live-map"), marker === true);
    assert.ok(document.includes(`<h1>${label}</h1>`), entry);
  }
});

test("a Vite screen writes a live module in a strict build", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": '{"compiler":"vite","colorSchemes":["light"]}',
    "specs/screen.mockup.ts": definition("screen", '"Static view"'),
  });
  const result = await build(
    root,
    ["--no-changes", "--strict"],
    "plain",
    context.signal,
  );
  assert.doesNotMatch(result.stderr, /^\[mokly\/warning\]/mu);
  const files = await fs.readdir(path.join(result.output, liveDir));
  assert.ok(files.some((file) => /\.(?:m?js)$/u.test(file)));
  assert.ok(files.every((file) => /\.(?:m?js|json)$/u.test(file)));
  const index = await staticLiveIndex(result.output);
  assert.deepEqual(liveMarkers(index, "screen"), [true, true]);
});

test("a failed browser compile keeps only its own part static", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": JSON.stringify({
      colorSchemes: ["light"],
      parts: [{ roots: [{ dir: "broken" }] }, { roots: [{ dir: "ready" }] }],
    }),
    "package.json": JSON.stringify({
      name: "mokly-live-test-package",
      exports: {
        "./message": { browser: "./browser.js", default: "./server.js" },
      },
    }),
    "browser.js": "export const text = ;",
    "server.js": 'export const text = "Server text";',
    "broken/screen.mockup.ts": definition(
      "broken",
      "text",
      'import { text } from "mokly-live-test-package/message";',
    ),
    "ready/screen.mockup.ts": definition("ready", '"Ready"'),
  });
  const result = await build(
    root,
    ["--no-changes", "--strict"],
    "plain",
    context.signal,
  );
  const warnings = result.stderr
    .split("\n")
    .filter((line) => line.startsWith("[mokly/warning]"));
  assert.equal(warnings.length, 1, result.stderr);
  assert.match(
    warnings[0]!,
    /parts\[0\]\.live: the browser compile failed, so 2 views stay static/u,
  );
  assert.match(warnings[0]!, /browser\.js:1:/u);
  const index = await staticLiveIndex(result.output);
  assert.deepEqual(liveMarkers(index, "broken"), [undefined, undefined]);
  assert.deepEqual(liveMarkers(index, "ready"), [true, true]);
});
