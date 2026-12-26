import assert from "node:assert/strict";
import test from "node:test";

import { createViteFetch } from "../packages/mokly/src/sidecar/vite-fetch.js";
import type { ViteImports } from "../packages/mokly/src/sidecar/vite-fetch.js";
import { ViteStylesheetValues } from "../packages/mokly/src/sidecar/vite-stylesheet-values.js";
import {
  viteFile,
  viteId,
  viteUrl,
} from "../packages/mokly/src/sidecar/vite-urls.js";

// On Windows, a Vite id has forward slashes and a confined path has backslashes.
// A folder prefix makes the two forms differ on each platform here.
test("the files of a stylesheet value follow the id that the fetch confines", async () => {
  const id = "/vite/src/site.css?inline";
  const read = "/real/src/imported.css";
  const files = new Map([
    ["/real/src/site.css", Buffer.from("site")],
    [read, Buffer.from("imported")],
  ]);
  const values = new ViteStylesheetValues();
  values.record(id, [read], files);
  const imports = new Map<string, ViteImports>();
  const environment = {
    fetchModule: async (url: string) => ({
      code: "export {}",
      id: viteId(url),
      file: viteFile(viteId(url)),
      url,
      invalidate: true,
    }),
    moduleGraph: { getModuleById: () => undefined },
  };
  const input = {
    runtimeKey: "\0runtime",
    compile: { storyUses: false },
    peers: {},
    paths: {
      resolve: async (file: string) => file.replace("/vite/", "/real/"),
      repositoryOwned: () => true,
    },
    styles: {
      original: () => undefined,
      resolve: async () => undefined,
      file: () => undefined,
    },
    external: async () => undefined,
    lookup: { resolve: async () => undefined },
    files,
    pluginInputs: new Map(),
    entryImports: new Map(),
    jsxSources: { has: () => false },
  };
  const fetch = createViteFetch(
    { environments: { ssr: environment } } as never,
    input as never,
    imports,
    "test",
    {
      forModule: () => new Map(),
      nestedFiles: () => new Set(),
      nestedSources: () => [],
      lookups: () => [],
    } as never,
    values,
  );
  const result = await fetch(viteUrl(id), "/real/src/page.ts");
  assert.ok("id" in result);
  assert.equal(result.id, "/real/src/site.css?inline");
  assert.deepEqual(imports.get(result.id)?.reads, [read]);
});
