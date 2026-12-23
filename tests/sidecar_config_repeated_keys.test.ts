import assert from "node:assert/strict";
import test from "node:test";

import { build } from "esbuild";

import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";

import { editSource } from "./helpers/sidecar_edit.js";

const first = '"paths":{"@x":["./one/x.js","./two/x.js"]}';
const last = '"paths":{"@x":["./two/x.js"]}';

for (const [key, text] of [
  [
    "compilerOptions",
    `{"compilerOptions":{${first}},"compilerOptions":{${last}}}`,
  ],
  ["paths", `{"compilerOptions":{${first},${last}}}`],
  [
    "pattern",
    '{"compilerOptions":{"paths":{"@x":["./one/x.js"],"@x":["./two/x.js"]}}}',
  ],
  [
    "pattern after another value",
    '{"compilerOptions":{"paths":{"@x":["./zero/x.js"],"@x":["./one/x.js","./two/x.js"]}}}',
  ],
  [
    "pattern after a string",
    '{"compilerOptions":{"paths":{"@x":"./zero/x.js","@x":["./one/x.js","./two/x.js"]}}}',
  ],
  ["extends array", '{"extends":["./first.json"],"extends":["./last.json"]}'],
  ["extends", '{"extends":"./first.json","extends":"./last.json"}'],
] as const)
  for (const capture of ["serveEdit", "full"] as const)
    test(`an earlier target of a repeated ${key} ends the reuse of a ${capture} recipe`, async (context) => {
      const { params, write } = await editSource(context);
      await write("tsconfig.json", text);
      await write("first.json", `{"compilerOptions":{${first}}}`);
      await write("last.json", `{"compilerOptions":{${last}}}`);
      await write("entry.ts", 'export {value} from "@x";');
      await write("two/x.js", "export const value='two';");
      const { generation } = await bundle(
        params,
        build,
        undefined,
        undefined,
        capture,
      );
      const unchanged = await reuse([generation], params, capture);
      assert.equal(unchanged?.runtimeKey, generation.runtimeKey);
      await write("one/x.js", "export const value='one';");
      const changed = await reuse([generation], params, capture);
      assert.equal(changed?.runtimeKey, undefined);
    });
