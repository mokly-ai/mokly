import assert from "node:assert/strict";
import { SourceMap, type SourceMapPayload } from "node:module";
import test from "node:test";

import type { Plugin } from "vite";

import { JsxSites } from "../packages/mokly/src/sidecar/jsx-sites.js";

import {
  compile,
  edited,
  hookOf,
  positions,
  printed,
  run,
} from "./helpers/moved_jsx.js";

const source = `import { Card } from "./card";
export const uses = [
  <Card label="first" />,
  <Card label="last" />,
];
`;
const authored = { first: [3, 3], last: [4, 3] };
const unknown = { first: undefined, last: undefined };

test("The registration of moved JSX keeps the directives and the source map of a module", async () => {
  const text = `"use \\"quoted\\" text"; import { Card } from "./card";
export const use = <Card label="first" />;
`;
  const { code, map } = await run(
    [
      {
        name: "first-line",
        transform: (code: string) =>
          edited(code, (text) => text.prepend("/* Added */\n")),
      },
      compile,
    ],
    text,
  );
  assert.deepEqual(positions(code), { first: [2, 20] });
  assert.match(code, /^(?:\/\*.*\n)?"use \\"quoted\\" text";/u);
  const lines = code.split("\n");
  const line = lines.findIndex((text) => text.includes("{ Card }"));
  const entry = new SourceMap(map as SourceMapPayload).findEntry(
    line,
    lines[line]!.indexOf("Card }"),
  );
  assert.ok("originalLine" in entry);
  assert.deepEqual(
    [entry.originalLine, entry.originalColumn],
    [1, text.indexOf("Card }")],
  );
});

test("A call that runs before its module registers its JSX positions has no source", () => {
  const site = { fileName: "/app/use.tsx", lineNumber: 1, columnNumber: 1 };
  const sites = new JsxSites();
  assert.equal(
    sites.source({ ...site, moklyModule: "/app/use.tsx?variant" }),
    undefined,
  );
  assert.deepEqual(sites.source(site), site);
});

test("A tag that a plugin repeats has no position when its source map gives each copy the same place", async () => {
  const text = `export const uses = [ <Card label="first" />, null];\n`;
  const transform = (code: string) => ({
    code: code.replace("null", '<Card label="first" />, null'),
    map: {
      version: 3,
      sources: ["use.tsx"],
      names: [],
      mappings: "qBAAqB,wBAAA",
    },
  });
  const { code } = await run([{ name: "repeat", transform }, compile], text);
  assert.deepEqual(positions(code), { first: undefined });
});

test("A read-only plugin that compiles moved JSX gives no position", async () => {
  const { code } = await run(
    [
      { name: "print", transform: printed },
      Object.freeze({
        name: "read-only",
        transform: (code: string, id: string) => compile.transform(code, id),
      }),
      { name: "later", transform: () => undefined },
    ],
    source,
  );
  assert.deepEqual(positions(code), unknown);
});

test("A hook that only reads the result of another hook does not end the search for JSX", async () => {
  const reader = {
    name: "reader",
    async transform(this: object, code: string, id: string) {
      await hookOf(compiler as Plugin).call(this, code, id);
      return `/* Added */\n${code}`;
    },
  };
  const compiler = { ...compile };
  const { code } = await run([reader, compiler], source);
  assert.deepEqual(positions(code), authored);
});

test("A wrapped transform hook keeps its result kind and its own object", async () => {
  class Filtered {
    #filter = { id: /never/u };
    order = "post";
    handler = (code: string) => `${code}\n`;
    get filter() {
      return this.#filter;
    }
  }
  const transform = new Filtered();
  const plugin = { name: "filtered", transform };
  const inner = {
    name: "inner",
    transform: (code: string) => `/* Added */\n${code}`,
  };
  // A read-only plugin is not wrapped, so its call is the first that Mokly sees.
  const outer = Object.freeze({
    name: "outer",
    transform(this: object, code: string, id: string) {
      const result: unknown = hookOf(inner).call(this, code, id);
      assert.equal(typeof result, "string");
      return result;
    },
  });
  const { code } = await run([plugin, outer, compile], source, [inner]);
  assert.deepEqual(positions(code), authored);
  assert.equal(plugin.transform, transform);
  assert.deepEqual(transform.filter, { id: /never/u });
  transform.handler = (code) => code;
});
