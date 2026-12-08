import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { currentDocumentPath } from "../packages/model/src/catalogue/delivery_paths.js";

import {
  mockPreview,
  preview,
  realModule,
  realSession,
} from "./fixtures/storybook_mocks.js";
import {
  configFile,
  folder,
  story,
  storyProject,
  storySource,
} from "./fixtures/storybook_vite.js";
import { command } from "./helpers/static_publication.js";

const config = "tools/mokly.config.json";
const calls = mockPreview(
  `sb.mock(import('../session.ts'));`,
  `export const unused = () => sb.mock('../session.ts');`,
);

for (const { scenario, compiler, source, strict, code, warning } of [
  {
    scenario: "reports one configuration warning for multiple calls",
    compiler: "mokly",
    source: calls,
    strict: false,
    code: 0,
    warning: true,
  },
  {
    scenario: "makes a strict build fail",
    compiler: "mokly",
    source: mockPreview("sb.mock((import(`../session.ts`)));"),
    strict: true,
    code: 1,
    warning: true,
  },
  {
    scenario: "ignores mentions that are not calls",
    compiler: "mokly",
    source: `// sb.mock('../session.ts')\nexport default { parameters: { note: "sb.mock('somewhere')" } };`,
    strict: true,
    code: 0,
    warning: false,
  },
  {
    scenario: "gives no warning with the Vite adapter",
    compiler: "vite",
    source: calls,
    strict: true,
    code: 0,
    warning: false,
  },
]) {
  test(`sb.mock() ${scenario}`, async (context) => {
    const root = await storyProject(context, {
      [config]: JSON.stringify({
        repoRoot: "..",
        compiler,
        roots: [
          { dir: `../${path.posix.dirname(story)}`, storybook: `../${folder}` },
        ],
      }),
      [preview]: source,
      [`${folder}/preview.tsx`]: mockPreview(`sb.mock('../session.ts');`),
      [realModule]: realSession,
    });
    const result = await command(
      root,
      "build",
      [
        `--config=${config}`,
        "--no-changes",
        "--out=.context/site",
        ...(strict ? ["--strict"] : []),
      ],
      "plain",
      {},
      context.signal,
    ).result;
    assert.equal(result.code, code, result.stderr);
    const warnings = result.stderr
      .split(/\r?\n/)
      .filter((line) => line.startsWith("[mokly/warning] "));
    assert.deepEqual(
      warnings,
      warning
        ? [
            '[mokly/warning] configuration "tools/mokly.config.json": preview file "packages/ui/.storybook/preview.ts" calls sb.mock(), which has no effect without the Vite adapter. Turn on the Vite adapter, or remove the sb.mock() calls.',
          ]
        : [],
      result.stderr,
    );
    assert.equal(
      result.stderr.includes(
        "[mokly/build-invalid] 1 build warning with --strict",
      ),
      code === 1,
      result.stderr,
    );
  });
}

test("an optional app() setup renders the real module and gives no mock warning in a strict build", async (context) => {
  const root = await storyProject(context, {
    "mokly.config.json": JSON.stringify({
      compiler: { name: "vite", config: configFile },
      roots: [{ dir: path.posix.dirname(story), storybook: folder }],
    }),
    [configFile]: `import { defineMoklyVite } from '@mokly/mokly/vite';
      export default defineMoklyVite(({ app }) => app());`,
    [preview]: mockPreview("sb.mock(import('../session.ts'));"),
    [realModule]: realSession,
    [story]: storySource(
      "String(session())",
      "import { session } from '../session';",
    ),
  });
  const output = ".context/site";
  const build = await command(
    root,
    "build",
    ["--no-changes", "--strict", `--out=${output}`],
    "plain",
    {},
    context.signal,
  ).result;
  assert.equal(build.code, 0, build.stderr);
  assert.doesNotMatch(
    build.stderr,
    /\[mokly\/warning\]|storybook-mock-without-vite/,
  );
  const document = await fs.readFile(
    path.join(root, output, currentDocumentPath("card/index.mobile.html")),
    "utf8",
  );
  assert.ok(document.includes("<output>real session</output>"), document);
});
