import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import {
  mockPreview,
  preview,
  realModule,
  realSession,
} from "./fixtures/storybook_mocks.js";
import { folder, story, storyProject } from "./fixtures/storybook_vite.js";
import { command } from "./helpers/static_publication.js";

const config = "tools/mokly.config.json";
const calls = mockPreview(
  `sb.mock(import('../session.ts'));`,
  `export const unused = () => sb.mock('../session.ts');`,
);

for (const { scenario, vite, source, strict, code, warning } of [
  {
    scenario: "reports one configuration warning for multiple calls",
    vite: false,
    source: calls,
    strict: false,
    code: 0,
    warning: true,
  },
  {
    scenario: "makes a strict build fail",
    vite: false,
    source: mockPreview("sb.mock((import(`../session.ts`)));"),
    strict: true,
    code: 1,
    warning: true,
  },
  {
    scenario: "ignores mentions that are not calls",
    vite: false,
    source: `// sb.mock('../session.ts')\nexport default { parameters: { note: "sb.mock('somewhere')" } };`,
    strict: true,
    code: 0,
    warning: false,
  },
  {
    scenario: "gives no warning with the Vite adapter",
    vite: true,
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
        vite,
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
