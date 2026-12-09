import assert from "node:assert/strict";
import test from "node:test";

import { consumer } from "./helpers/mokly_serve.js";
import { command } from "./helpers/static_publication.js";

const message = "rationale was removed. Move its text into the description.";
const javascriptConfig =
  '{"roots":[{"dir":"specs","files":["**/*.mockup.mjs","**/*.component.html"]}]}';

test("HTML entries and screen variants warn once at their resolved paths", async (context) => {
  const root = await consumer(context, {
    "specs/home.screen.html": `---
title: Home
path: account/inbox
rationale: {ignored: [true, null]}
variants:
  - slug: empty
    title: Empty
    rationale: Old variant text.
  - slug: full
    title: Full
---
<h1>Home</h1>`,
  });
  const result = await command(
    root,
    "build",
    ["--no-changes", "--sidecars=1"],
    "plain",
    {},
    context.signal,
  ).result;
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(warningLines(result.stderr), [
    `[mokly/warning] entry "account/inbox": ${message}`,
    `[mokly/warning] entry "account/inbox/empty": ${message}`,
  ]);
  const strict = await command(
    root,
    "build",
    ["--no-changes", "--sidecars=1", "--strict"],
    "plain",
    {},
    context.signal,
  ).result;
  assert.equal(strict.code, 1, strict.stderr);
  assert.match(strict.stderr, /2 build warnings with --strict/u);
});

test("JavaScript definitions and screen variants warn without reading the removed value", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": javascriptConfig,
    "specs/home.mockup.mjs": `import React from 'react';
import {defineScreen} from '@mokly/mokly';
export default defineScreen({
  title: 'Home', description: 'Inbox', relatedDocs: [], path: 'account/inbox',
  get rationale() { throw new Error('Do not read the entry value'); },
  variants: [
    {slug: 'empty', title: 'Empty', props: {},
     get rationale() { throw new Error('Do not read the variant value'); }},
    {slug: 'full', title: 'Full', props: {}},
  ],
  render: () => React.createElement('h1', null, 'Home'),
});`,
  });
  const result = await command(
    root,
    "build",
    ["--no-changes", "--sidecars=1"],
    "plain",
    {},
    context.signal,
  ).result;
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(warningLines(result.stderr), [
    `[mokly/warning] entry "account/inbox": ${message}`,
    `[mokly/warning] entry "account/inbox/empty": ${message}`,
  ]);
});

test("HTML and JavaScript component variants still reject rationale as an unknown field", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": javascriptConfig,
    "specs/card.component.html": `---
title: Card
element: ui-card
propSchema: {type: object, additionalProperties: false}
variants:
  - {slug: saved, title: Saved, props: {}, rationale: Old text.}
---
<strong>Card</strong>`,
    "specs/badge.mockup.mjs": `import React from 'react';
import {defineComponent} from '@mokly/mokly';
export default defineComponent({
  title: 'Badge', description: '', relatedDocs: [],
  propSchema: {type: 'object', additionalProperties: false},
  variants: [{slug: 'saved', title: 'Saved', props: {}, rationale: 'Old text.'}],
  render: () => React.createElement('strong', null, 'Badge'),
});`,
  });
  const result = await command(
    root,
    "build",
    ["--no-changes", "--sidecars=1"],
    "plain",
    {},
    context.signal,
  ).result;
  assert.equal(result.code, 1, result.stderr);
  assert.match(
    result.stderr,
    /\[mokly\/invalid-field\] card\/saved: unknown field rationale/u,
  );
  assert.match(
    result.stderr,
    /\(badge\/saved\): \[mokly\/invalid-field\] unknown field rationale/u,
  );
  assert.deepEqual(warningLines(result.stderr), []);
});

function warningLines(stderr: string): string[] {
  return stderr
    .split("\n")
    .filter((line) => line.startsWith("[mokly/warning]"));
}
