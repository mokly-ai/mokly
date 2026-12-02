import fs from "node:fs/promises";
import path from "node:path";
import type { TestContext } from "node:test";

import { removeFixture } from "../../scripts/large/fixture_cache.js";
import { generateLargeFixture } from "../fixtures/large/generate.js";

import { repositoryRoot } from "./fixture.js";

const cacheVariable =
  process.platform === "darwin"
    ? "HOME"
    : process.platform === "win32"
      ? "LOCALAPPDATA"
      : "XDG_CACHE_HOME";
const namespaceParts = [
  ...(process.platform === "darwin" ? ["Library", "Caches"] : []),
  "mokly",
  "fixture-namespace",
];

export function fakeCacheNamespace(home: string) {
  return path.join(home, ...namespaceParts);
}

export async function largeFixtureWithCli(
  t: TestContext,
  label: string,
  buildSource: string,
) {
  const root = await fs.mkdtemp(
    path.join(repositoryRoot, `.context/${label}-`),
  );
  t.after(() => removeFixture(root));
  const fixture = await generateLargeFixture(root, {
    areas: 1,
    screens: 2,
    rows: 1,
  });
  await fs.mkdir(path.join(root, ".context"));
  const cli = path.join(root, "node_modules/@mokly/mokly/bin/mokly.mjs");
  await fs.mkdir(path.dirname(cli), { recursive: true });
  await fs.writeFile(
    cli,
    `import fs from 'node:fs';
import path from 'node:path';
const cacheDirectory = path.join(process.env.${cacheVariable}, ...${JSON.stringify(namespaceParts)});
fs.mkdirSync(cacheDirectory, { recursive: true });
process.stdout.write('Mokly cache: ' + cacheDirectory + '\\n');
if (process.argv[2] === 'build') {
${buildSource}
}
`,
  );
  return {
    cli,
    fixture: {
      ...fixture,
      toolchain: { mode: "workspace" as const, installMs: null },
      baseline: "test",
      setupMs: 0,
    },
  };
}
