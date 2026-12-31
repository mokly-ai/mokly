import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { snapshotSidePath } from "../packages/viewer/src/navigation/routes.js";

import { detailJson } from "./helpers/detail_files.js";
import { build, git, screen, write } from "./helpers/static_changes.js";
import { files } from "./helpers/static_faults.js";
import { publicationFixture, workspace } from "./helpers/static_publication.js";

test(
  "static Changes skips equal HTML and keeps before CSS and changed component markup",
  { timeout: 120_000 },
  async (context) => {
    const root = await publicationFixture();
    try {
      await fs.symlink(
        path.join(workspace, "node_modules"),
        path.join(root, "node_modules"),
        "junction",
      );
      await write(
        root,
        "mokly.config.json",
        JSON.stringify({
          colorSchemes: ["light"],
          review: { base: "fixture-base" },
          stylesheets: [{ match: "styled/**", stylesheets: ["theme.css"] }],
        }),
      );
      const css = ".subject{color:red}";
      const card = (body: string) =>
        "---\ntitle: Card\nelement: ui-card\npropSchema: {type: object, additionalProperties: false, properties: {}}\n---\n" +
        body;
      await write(root, "specs/card.component.html", card("<em>Card</em>"));
      await write(
        root,
        "specs/consumer.screen.html",
        screen('<ui-card mokly-instance="card"></ui-card>'),
      );
      await write(root, "specs/stable.screen.html", screen("<h1>Stable</h1>"));
      await write(
        root,
        "specs/styled.screen.html",
        screen('<h1 class="subject">Styled</h1>'),
      );
      const page = (head: string, body: string) =>
        "---\ntitle: Page\n---\n<!doctype html><html><head>" +
        head +
        "</head><body>" +
        body +
        "</body></html>";
      await write(
        root,
        "specs/historical.page.html",
        page('<base href="../target/">', '<iframe src="index.html"></iframe>'),
      );
      await write(root, "specs/target.page.html", page("", "<p>Target</p>"));
      await write(root, "theme.css", css);
      await git(root, "add", "-A");
      await git(root, "commit", "-qm", "base views");
      await git(root, "branch", "fixture-base");

      await write(root, "specs/home.screen.html", screen("<h1>Changed</h1>"));
      await write(
        root,
        "specs/card.component.html",
        card("<strong>Card</strong>"),
      );
      await write(root, "theme.css", ".subject{color:blue}");
      await fs.unlink(path.join(root, "specs/historical.page.html"));
      const built = await build(root, [], "rich", context.signal);
      assert.ok(built.index.comparisonUrl);
      for (const [entry, state, marker] of [
        ["card", "changed", undefined],
        ["consumer", "unchanged", undefined],
        ["home", "changed", undefined],
        ["stable", "unchanged", true],
        ["styled", "changed", true],
      ] as const) {
        const detail = await detailJson(
          built.output,
          "mokly-viewer/entries/" + entry + ".json",
        );
        assert.deepEqual(
          detail.views.map((view) => [
            view.viewport,
            view.colorScheme,
            view.state,
            view.sameDocument,
          ]),
          [
            ["mobile", "light", state, marker],
            ["desktop", "light", state, marker],
          ],
          entry,
        );
      }

      const prefix = built.index.comparisonUrl + snapshotSidePath("before");
      const output = await files(built.output);
      assert.ok(
        [...output.keys()].every(
          (name) => !name.replaceAll("\\", "/").includes("mokly.live/"),
        ),
      );
      const before = new Map(
        [...output]
          .map(([name, bytes]) => [name.replaceAll("\\", "/"), bytes] as const)
          .filter(([name]) => name.startsWith(prefix))
          .map(([name, bytes]) => [name.slice(prefix.length), bytes]),
      );
      assert.deepEqual([...before.keys()].sort(), [
        "mokly-generated/card/index.desktop.html",
        "mokly-generated/card/index.mobile.html",
        "mokly-generated/consumer/index.desktop.html",
        "mokly-generated/consumer/index.mobile.html",
        "mokly-generated/historical/index.html",
        "mokly-generated/home/index.desktop.html",
        "mokly-generated/home/index.mobile.html",
        "mokly-generated/styles/theme.css",
        "mokly-generated/target/index.html",
      ]);
      assert.match(
        before.get("mokly-generated/consumer/index.desktop.html")!.toString(),
        /<em>Card<\/em>/u,
      );
      assert.match(
        before.get("mokly-generated/styles/theme.css")!.toString(),
        /\.subject\s*\{\s*color:\s*red\b/u,
      );
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  },
);
