import assert from "node:assert/strict";
import test from "node:test";

import {
  defaultPublication,
  screenAddress,
} from "../scripts/gallery-pictures.mjs";

test("gallery pictures show the ready target of the default branch, which the list puts first", () => {
  assert.equal(
    defaultPublication({
      items: [
        { latestPublicationId: "trunk-ready", name: "trunk" },
        { latestPublicationId: "main-ready", name: "main" },
      ],
    }),
    "trunk-ready",
  );
});

test("gallery pictures refuse a project whose default branch has no ready publication", () => {
  assert.throws(
    () =>
      defaultPublication({
        items: [
          { latestPublicationId: null, name: "trunk" },
          { latestPublicationId: "main-ready", name: "main" },
        ],
      }),
    /trunk has no ready publication/,
  );
  assert.throws(
    () => defaultPublication({ items: [] }),
    /the project has no branch/,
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
