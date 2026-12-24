import assert from "node:assert/strict";
import test from "node:test";

import {
  captureTargets,
  defaultPublication,
  screenAddress,
} from "../scripts/gallery-pictures.mjs";
import { GALLERY_PROJECTS } from "../src/gallery.js";

test("gallery pictures show the ready target of the confirmed default branch", () => {
  assert.equal(
    defaultPublication(
      {
        items: [
          { latestPublicationId: "trunk-ready", name: "trunk" },
          { latestPublicationId: "main-ready", name: "main" },
        ],
      },
      "trunk",
    ),
    "trunk-ready",
  );
});

test("gallery pictures refuse a list that does not start with the default branch", () => {
  const topic = { latestPublicationId: "topic-ready", name: "topic" };
  assert.throws(
    () => defaultPublication({ items: [topic] }, "trunk"),
    /the first branch is topic, not trunk/,
  );
  assert.throws(
    () => defaultPublication({ items: [] }, "trunk"),
    /the first branch is missing, not trunk/,
  );
});

test("gallery pictures refuse a default branch with no ready publication", () => {
  assert.throws(
    () =>
      defaultPublication(
        {
          items: [
            { latestPublicationId: null, name: "trunk" },
            { latestPublicationId: "main-ready", name: "main" },
          ],
        },
        "trunk",
      ),
    /trunk has no ready publication/,
  );
});

test("a capture names each listed project with its default branch", () => {
  const [listed] = GALLERY_PROJECTS;
  assert.ok(listed);
  const address = `${listed.workspace}/${listed.project}`;
  assert.deepEqual(captureTargets([`${address}=release/next`]), [
    { defaultBranch: "release/next", source: listed },
  ]);
  for (const args of [[], [address], [`${address}=`], ["acme/unlisted=main"]])
    assert.throws(() => captureTargets(args), Error, args.join(" "));
});

test("gallery pictures open the published desktop view of each scheme", () => {
  assert.deepEqual(
    (["light", "dark"] as const).map((scheme) =>
      screenAddress("01a2", "marketing-site/home", scheme),
    ),
    [
      "https://p-01a2.moklyusercontent.com/static/mokly-generated/marketing-site/home/index.desktop.html",
      "https://p-01a2.moklyusercontent.com/static/mokly-generated/marketing-site/home/index.desktop.dark.html",
    ],
  );
});
