import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

import { repositoryRoot } from "./root";

const document = readFileSync(
  resolve(repositoryRoot, "packages/app/public/index.html"),
  "utf8",
);

test("the document sets one strict-origin referrer policy before it loads any stylesheet or script", () => {
  const head = /<head>([\s\S]*?)<\/head>/.exec(document)?.[1] ?? "";
  const elements = [...head.matchAll(/<[a-z][^>]*>/g)].map(([tag]) => tag);
  assert.deepEqual(elements.slice(0, 2), [
    '<meta charset="utf-8" />',
    '<meta name="referrer" content="strict-origin" />',
  ]);
  assert.equal(document.match(/name="referrer"/g)?.length, 1);
});
