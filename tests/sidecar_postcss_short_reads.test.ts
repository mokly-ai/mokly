import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { CssResult } from "../packages/mokly/src/generated/sidecar/CssResult.js";

import { cssParams, startSidecar } from "./helpers/sidecar.js";
import { sidecarSources } from "./helpers/sidecar_sources.js";

/** Each read of the bytes "abc" of a file, with its offset, delivered bytes, and request. */
const cases: Record<
  string,
  [read: string, ...witnesses: [number, string, number | undefined][]]
> = {
  sync: ["fs.readSync(fd,Buffer.alloc(8),0,8,1);", [1, "bc", 8]],
  callback: [
    "await promisify(fs.read)(fd,Buffer.alloc(8),0,8,1);",
    [1, "bc", 8],
  ],
  handle: [
    "const handle=await fs.promises.open(file);await handle.read(Buffer.alloc(8),2);await handle.close();",
    [0, "abc", 6],
  ],
  fraction: ["fs.readSync(fd,Buffer.alloc(8),0,2.5,0);", [0, "ab", 2]],
  wrapped: ["fs.readSync(fd,Buffer.alloc(8),0,2**32+2,0);", [0, "ab", 2]],
  text: ["fs.readSync(fd,Buffer.alloc(8),0,'8',0);", [0, "abc", 8]],
  nullSync: [
    "fs.readSync(fd,Buffer.alloc(1));fs.readSync(fd,Buffer.alloc(8),null,2,0);",
    [0, "a", 1],
    [1, "bc", 8],
  ],
  nullCallback: [
    "fs.readSync(fd,Buffer.alloc(1));await promisify(fs.read)(fd,Buffer.alloc(8),null,2,0);",
    [0, "a", 1],
    [0, "ab", 2],
  ],
  nullHandle: [
    "const handle=await fs.promises.open(file);await handle.read(Buffer.alloc(1));await handle.read(Buffer.alloc(8),null,2,0);await handle.close();",
    [0, "a", 1],
    [0, "ab", 2],
  ],
  vector: [
    "fs.readvSync(fd,[Buffer.alloc(2),Buffer.alloc(3)],0);",
    [0, "abc", 5],
  ],
  getter: [
    "const unused=Buffer.alloc(3);Object.defineProperty(unused,'byteLength',{get(){throw new Error('unused')}});fs.readvSync(fd,[Buffer.alloc(3),unused],0);",
    [0, "abc", 6],
  ],
  detached: [
    "const gone=new Uint8Array(4);structuredClone(gone.buffer,{transfer:[gone.buffer]});fs.readvSync(fd,[Buffer.alloc(3),gone],0);",
    [0, "abc", 3],
  ],
  sized: [
    "let asked=0;const own=Object.defineProperty(Buffer.alloc(8),'byteLength',{get:()=>++asked>1?8:2});const handle=await fs.promises.open(file);await handle.read(own,0,null,0);await handle.close();",
    [0, "ab", 2],
  ],
  moved: [
    "let read=0;fs.readFileSync(fd,{get encoding(){read||=fs.readSync(fd,Buffer.alloc(1));return 'utf8'}});",
    [0, "a", 1],
  ],
  filled: [
    "fs.readFileSync(fd,{buffer:Buffer.alloc(8)});",
    [0, "abc", 3],
    [3, "", undefined],
  ],
  whole: ["fs.readFileSync(fd,'utf8');", [0, "abc", 3], [3, "", undefined]],
};

test("PostCSS records the bytes that a partial read asked for", async (context) => {
  const { base } = await sidecarSources(context);
  for (const name of Object.keys(cases))
    await fs.writeFile(path.join(base, `${name}.txt`), "abc");
  await fs.writeFile(
    path.join(base, "postcss.mjs"),
    `
import fs from 'node:fs';
import {promisify} from 'node:util';
export default {plugins:[{postcssPlugin:'short',async Once(){
${Object.entries(cases)
  .map(
    ([name, [read]]) =>
      `{const file='${name}.txt';const fd=fs.openSync(file,'r');${read}fs.closeSync(fd);}`,
  )
  .join("\n")}
}}]};`,
  );
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const result = await sidecar.call<CssResult>(
    "processCss",
    cssParams({ sourceRoot: base, repositoryRoots: [], text: "a{}" }),
  );
  for (const [name, [, ...witnesses]] of Object.entries(cases))
    assert.deepEqual(
      result.readEvidence.reads
        .filter((read) => read.path === path.join(base, `${name}.txt`))
        .map((read) =>
          read.kind === "byte-range"
            ? [read.offset, read.length, read.digest, read.requested]
            : [read.kind],
        ),
      witnesses.map(([offset, bytes, requested]) => [
        offset,
        bytes.length,
        createHash("sha256").update(bytes).digest("hex"),
        requested,
      ]),
      name,
    );
});

test("PostCSS counts only the vector buffers that one native read fills", async (context) => {
  const { base } = await sidecarSources(context);
  const file = path.join(base, "long.txt");
  await fs.writeFile(file, "a".repeat(1500));
  await fs.writeFile(
    path.join(base, "postcss.mjs"),
    `
import fs from 'node:fs';
export default {plugins:[{postcssPlugin:'long',Once(){
const fd=fs.openSync('long.txt','r');
fs.readvSync(fd,Array.from({length:2000},()=>Buffer.alloc(1)),0);fs.closeSync(fd);
}}]};`,
  );
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const result = await sidecar.call<CssResult>(
    "processCss",
    cssParams({ sourceRoot: base, repositoryRoots: [], text: "a{}" }),
  );
  const [read, ...others] = result.readEvidence.reads.filter(
    (read) => read.path === file,
  );
  assert.deepEqual(others, []);
  assert.ok(read?.kind === "byte-range");
  assert.deepEqual(
    [read.length, read.requested],
    process.platform === "win32" ? [1500, 2000] : [1024, 1024],
  );
});
