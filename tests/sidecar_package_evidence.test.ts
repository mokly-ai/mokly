import assert from "node:assert/strict";
import test from "node:test";

import type { ModulePaths } from "../packages/mokly/src/sidecar/module-paths.js";
import { LookupRecord } from "../packages/mokly/src/sidecar/resolution-lookups.js";
import { withPackages } from "../packages/mokly/src/sidecar/template-evidence.js";

/** A request with a name for each file, and the lookups of `record`. */
function request(record: (lookups: LookupRecord) => void): ModulePaths {
  const lookups = new LookupRecord();
  record(lookups);
  const name = (file: string) => file.slice(1);
  return { lookups, name } as unknown as ModulePaths;
}

test("a folder of a passed package copy has a name of its own beside the start folders", () => {
  const starts = { "/kit": "/real/kit" };
  const paths = request((lookups) => {
    lookups.folder("/kit", "/real/kit");
    lookups.folder("/ui/dist", "/real/dist");
  });
  assert.deepEqual(withPackages({ templateStarts: starts }, paths), {
    templateStarts: { ...starts, "/ui/dist": "/real/dist" },
    passedFolders: ["/ui/dist"],
  });
});

test("a limited place that another lookup needs has no limit", () => {
  const first = request((lookups) => {
    for (const name of ["read", "missing", "vacant", "a", "b.js"])
      lookups.limit(`/ui/${name}`);
    lookups.vacancy("/ui/b.js/index.js");
  });
  const second = request((lookups) => {
    lookups.file("/ui/read");
    lookups.absence("/ui/missing");
    lookups.vacancy("/ui/vacant");
    lookups.vacancy("/ui/vacant/index.js");
    lookups.limit("/ui/a");
  });
  assert.deepEqual(withPackages({}, first, second), {
    limitedPlaces: ["ui/a", "ui/b.js"],
  });
});
