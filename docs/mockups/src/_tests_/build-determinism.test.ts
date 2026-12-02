import assert from "node:assert/strict";
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import test, { after, before } from "node:test";
import type { TestContext } from "node:test";

import { checkBuildDeterminism } from "../../../../apps/mockups/scripts/determinism.mjs";
import { createMoklyCache } from "../../../../tests/helpers/mokly_cache.mjs";

import { indexPath, screenView } from "./catalogue-paths";
import { copyDeterminismScripts } from "./determinism-command-fixture";
import {
  outputDirectory,
  outputFixture,
  repository,
} from "./generated-output-fixture";
import { policyFixture } from "./policy-fixture";

const document = screenView("screen", "desktop");

let seed: Awaited<ReturnType<typeof outputFixture>>;
before(async () => {
  seed = await outputFixture();
  await seed.cli("build", "--strict", "--no-changes");
});
after(() => seed?.cleanup());

/** Each check has its own snapshot parent and copies the output before edits. */
async function sampleTree(t: TestContext, writable = false) {
  const fixture = await policyFixture();
  t.after(fixture.cleanup);
  const output = writable
    ? path.join(fixture.root, outputDirectory)
    : seed.output;
  if (writable) await cp(seed.output, output, { recursive: true });
  return {
    output,
    generatedFont: seed.generatedFont,
    snapshots: path.join(fixture.root, ".context/snapshots"),
  };
}

test("independent identical builds pass and only the owned snapshot is removed", async (t) => {
  const fixture = await sampleTree(t);
  await mkdir(fixture.snapshots, { recursive: true });
  await writeFile(path.join(fixture.snapshots, "keep.txt"), "Unrelated\n");
  const built = await readFile(path.join(fixture.output, document));
  let rebuilds = 0;
  await checkBuildDeterminism({
    output: fixture.output,
    snapshots: fixture.snapshots,
    rebuild: async () => {
      rebuilds++;
    },
  });
  assert.equal(rebuilds, 1);
  assert.deepEqual(await readdir(fixture.snapshots), ["keep.txt"]);
  assert.deepEqual(await readFile(path.join(fixture.output, document)), built);
});

test("index, document, binary and membership drift list the differing paths", async (t) => {
  const fixture = await sampleTree(t, true);
  await assert.rejects(
    checkBuildDeterminism({
      output: fixture.output,
      snapshots: fixture.snapshots,
      rebuild: async () => {
        await writeFile(path.join(fixture.output, indexPath), "changed\n");
        // One byte of the font changes, and its size stays the same.
        const font = path.join(fixture.output, fixture.generatedFont);
        const bytes = await readFile(font);
        bytes[0] ^= 1;
        await writeFile(font, bytes);
        await rm(path.join(fixture.output, document));
        // The walk meets `extra/extra.html` before `extra.html`, so only a
        // sort lists them in path order.
        await mkdir(path.join(fixture.output, "extra"));
        await writeFile(path.join(fixture.output, "extra/extra.html"), "x\n");
        await writeFile(path.join(fixture.output, "extra.html"), "extra\n");
      },
    }),
    (error: Error) => {
      assert.ok(
        error.message.includes("missing:\n  " + document + "\n"),
        error.message,
      );
      assert.ok(
        error.message.includes("extra:\n  extra.html\n  extra/extra.html\n"),
        error.message,
      );
      assert.ok(
        error.message.includes(
          "changed:\n  " + indexPath + "\n  " + fixture.generatedFont + "\n",
        ),
        error.message,
      );
      return true;
    },
  );
  assert.deepEqual(await readdir(fixture.snapshots), []);
});

test("missing output gives the root build command before any rebuild", async (t) => {
  const fixture = await policyFixture();
  t.after(fixture.cleanup);
  let rebuilds = 0;
  await assert.rejects(
    checkBuildDeterminism({
      output: path.join(fixture.root, "missing"),
      snapshots: path.join(fixture.root, ".context/snapshots"),
      rebuild: async () => {
        rebuilds++;
      },
    }),
    /Mockup output is missing\. Run npm run mockups:build from the repository root\./,
  );
  assert.equal(rebuilds, 0);
});

test("a failed second compilation fails the guard and cleans its copy", async (t) => {
  const fixture = await sampleTree(t);
  await assert.rejects(
    checkBuildDeterminism({
      output: fixture.output,
      snapshots: fixture.snapshots,
      rebuild: async () => {
        throw new Error("Build rejected");
      },
    }),
    /Build rejected/,
  );
  assert.deepEqual(await readdir(fixture.snapshots), []);
});

test("the determinism command rejects changed renderer output with a warm cache", async (t) => {
  const fixture = await outputFixture();
  t.after(fixture.cleanup);
  const cache = createMoklyCache();
  t.after(cache.cleanup);
  await copyDeterminismScripts(fixture);
  await fixture.write(
    "package.json",
    '{"private":true,"workspaces":["apps/mockups"]}',
  );
  const manifest = "apps/mockups/package.json";
  await fixture.write(
    manifest,
    await readFile(path.join(repository, manifest), "utf8"),
  );
  const rendererInput = ".context/renderer-value.txt";
  await fixture.write(
    "entries/screen.mockup.tsx",
    `import {readFileSync} from 'node:fs'; import {defineScreen} from '@mokly/mokly'; export default defineScreen({title:'Screen',description:'Fixture',relatedDocs:[],render:()=><main>{readFileSync(${JSON.stringify(path.join(fixture.root, rendererInput))},'utf8')}</main>});\n`,
  );
  const run = (script: string) =>
    fixture.run(
      "npm",
      ["run", script, "--workspace", "@mokly-cloud/mockups"],
      cache.env,
    );
  const rendered = path.join(fixture.output, document);
  await fixture.write(rendererInput, "First render");
  await run("mockups:build");
  assert.match(await readFile(rendered, "utf8"), /<main>First render<\/main>/);
  await fixture.write(rendererInput, "Second render");
  await assert.rejects(
    run("test:determinism"),
    (error: Error & { stderr?: string }) => {
      const message = error.stderr ?? "";
      assert.match(message, /^Independent mockup builds differ:\nchanged:/);
      assert.ok(message.includes("\n  " + document + "\n"), message);
      return true;
    },
  );
  assert.match(await readFile(rendered, "utf8"), /<main>Second render<\/main>/);
});
