import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import type { SourcePackage } from "../packages/mokly/src/generated/sidecar/SourcePackage.js";
import { jsonObject } from "../packages/mokly/src/sidecar/config-json.js";
import { WorkspaceSources } from "../packages/mokly/src/sidecar/workspace-sources.js";

test("workspace package targets follow the shared source lookup cases", () => {
  const data: unknown = JSON.parse(
    fs.readFileSync(
      new URL("./fixtures/workspace-sources.json", import.meta.url),
      "utf8",
    ),
  );
  assert(
    jsonObject(data) &&
      jsonObject(data.files) &&
      jsonObject(data.links) &&
      Array.isArray(data.cases),
  );
  const cases: unknown[] = data.cases;
  const root = path.resolve("workspace");
  const contents = new Map(
    Object.entries(data.files).map(([file, text]) => {
      assert(typeof text === "string");
      return [
        path.resolve(root, file),
        text.replaceAll("{root}", root.replaceAll("\\", "/")),
      ];
    }),
  );
  const links = Object.entries(data.links).map(([link, target]) => {
    assert(typeof target === "string");
    return [path.resolve(root, link), path.resolve(root, target)] as const;
  });
  const real = (file: string) => {
    const link = links.find(([written]) => file.startsWith(written + path.sep));
    return link ? link[1] + file.slice(link[0].length) : file;
  };
  const regular = (file: string) => (contents.has(file) ? file : undefined);
  const files = {
    candidate: regular,
    present: (file: string) => contents.has(file),
    buildTarget: () => true,
    manifest: (file: string) => contents.get(file),
    layout: () => {},
    metadata: () => {},
    configuration: (file: string) => {
      const text = contents.get(real(file));
      return text === undefined
        ? undefined
        : { directory: path.dirname(real(file)), text };
    },
  };
  for (const entry of cases) {
    assert(jsonObject(entry));
    const {
      name,
      target,
      extensions = [],
      sourcePackages = [],
      configurationDirectory = "",
      expected,
    } = entry;
    assert(typeof name === "string");
    assert(typeof target === "string");
    assert(typeof configurationDirectory === "string");
    assert(Array.isArray(extensions) && extensions.every(isString));
    assert(expected === null || typeof expected === "string");
    assert(Array.isArray(sourcePackages) && sourcePackages.every(isPackageMap));
    const sources = new WorkspaceSources(
      root,
      extensions,
      {
        ...files,
        configurationDirectory: path.resolve(root, configurationDirectory),
      },
      sourcePackages,
    );
    assert.equal(
      sources.source(path.resolve(root, target)),
      expected === null ? undefined : path.resolve(root, expected),
      name,
    );
  }
});

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isPackageMap(value: unknown): value is Record<string, SourcePackage> {
  return (
    jsonObject(value) &&
    Object.values(value).every(
      (entry) =>
        entry === false ||
        (jsonObject(entry) && Object.values(entry).every(isString)),
    )
  );
}
