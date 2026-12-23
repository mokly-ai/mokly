import assert from "node:assert/strict";
import test from "node:test";

import {
  mainPublication,
  screenAddress,
} from "../scripts/gallery-pictures.mjs";

test("gallery pictures show the ready target of main, not of the first branch", () => {
  assert.equal(
    mainPublication({
      items: [
        { latestPublicationId: "feature-ready", name: "cal/feature" },
        { latestPublicationId: "main-ready", name: "main" },
      ],
    }),
    "main-ready",
  );
});

test("gallery pictures refuse a project whose main has no ready publication", () => {
  assert.throws(
    () =>
      mainPublication({
        items: [{ latestPublicationId: "feature-ready", name: "cal/feature" }],
      }),
    /main has no ready publication/,
  );
  assert.throws(
    () =>
      mainPublication({ items: [{ latestPublicationId: null, name: "main" }] }),
    /main has no ready publication/,
  );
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
