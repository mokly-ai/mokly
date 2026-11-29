import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import {
  manualModule,
  mockPreview,
  mockSession,
  preview,
  realModule,
  realSession,
} from "./fixtures/storybook_mocks.js";
import {
  folder,
  renderStory,
  story,
  storyProject,
  storySidecar,
  storySource,
} from "./fixtures/storybook_vite.js";
import { viteFixtureWorker } from "./fixtures/vite/support.js";
import { generated } from "./fixtures/vite_stylesheets.js";
import { build, git, write } from "./helpers/static_changes.js";

const sessionStory = storySource(
  "session()",
  `import { session } from '../session';`,
);
const manualPreview = mockPreview(`sb.mock(import('../session.ts'));`);

test("a local Storybook mock replaces the module in a story and a screen", async (context) => {
  const root = await storyProject(context, {
    [preview]: manualPreview,
    [realModule]: realSession,
    [manualModule]: mockSession,
    [story]: sessionStory,
    "packages/ui/specs/screen.mockup.tsx": `import React from 'react';
      import { defineScreen } from '@mokly/mokly';
      import { session } from '../session';
      export default defineScreen({ title: 'Screen', description: '', relatedDocs: [],
        render: () => <output>{session()}</output> });`,
  });
  await build(root, ["--no-changes", "--strict"], "plain", context.signal);
  for (const entry of ["card", "screen"]) {
    const html = await generated(root, `${entry}/index.mobile.html`);
    assert.ok(
      html.includes("<output>mock session</output>"),
      `${entry}: ${html}`,
    );
  }
});

test("a Storybook automock replaces a function and clearAllMocks clears the spies", async (context) => {
  const fixture = await storySidecar(context, {
    [preview]: mockPreview(
      `sb.mock(import('../automock.ts'));`,
      `sb.mock(import('../session.ts'), { spy: true });`,
    ),
    "packages/ui/automock.ts": 'export const automatic = () => "original";',
    [realModule]: realSession,
    [story]: storySource(
      `(() => {
        const value = automatic();
        const real = session();
        const counted = mocked(session).mock?.calls.length;
        clearAllMocks();
        return [String(value), real, String(counted), String(mocked(session).mock?.calls.length),
          String(mocked(automatic).mock?.calls.length)].join('|');
      })()`,
      `import { automatic } from '../automock';
       import { session } from '../session';
       import { clearAllMocks, mocked } from 'storybook/test';`,
    ),
  });
  const result = await fixture.compile();
  assert.equal(
    await renderStory(fixture.worker.sidecar, result),
    "<output>undefined|real session|1|0|0</output>",
  );
});

test("restoreGeneration replays Storybook mocks without the preview or module sources", async (context) => {
  const fixture = await storySidecar(context, {
    [preview]: mockPreview(`sb.mock(import('../session.ts'), { spy: true });`),
    [realModule]: realSession,
    [story]: storySource(
      "session() + '|' + mocked(session).mock?.calls.length",
      `
      import { session } from '../session';
      import { mocked } from 'storybook/test';`,
    ),
  });
  const result = await fixture.compile();
  await fixture.worker.sidecar.call("shutdown");
  await fs.rm(path.join(fixture.root, folder), { recursive: true });
  await fs.rm(path.join(fixture.root, realModule));
  await fs.rm(path.join(fixture.root, story));
  const replay = await viteFixtureWorker(context, fixture.root);
  await replay.sidecar.call("restoreGeneration", {
    ...result,
    params: fixture.params,
  });
  assert.equal(
    await renderStory(replay.sidecar, result),
    "<output>real session|1</output>",
  );
  assert.deepEqual(replay.sidecar.operations, []);
});

test("Changes uses the real module on a base without a mock and the mock on the head", async (context) => {
  const root = await storyProject(context, {
    [preview]: "export default {};",
    [realModule]: realSession,
    [manualModule]: mockSession,
    [story]: sessionStory,
  });
  for (const args of [
    ["init", "-q"],
    ["config", "user.name", "Mokly Test"],
    ["config", "user.email", "test@example.com"],
    ["add", "."],
    ["commit", "-qm", "base without a mock"],
    ["branch", "fixture-base"],
  ])
    await git(root, ...args);
  await write(root, preview, manualPreview);
  await git(root, "commit", "-qam", "head with a mock");

  const { index, output, stderr } = await build(
    root,
    [],
    "plain",
    context.signal,
  );
  assert.ok(index.comparisonUrl, stderr);
  for (const [side, label] of [
    ["before", "real session"],
    ["after", "mock session"],
  ] as const) {
    const html: string = await fs.readFile(
      path.join(
        output,
        index.comparisonUrl,
        "snapshots",
        side,
        "mokly-generated/card/index.mobile.html",
      ),
      "utf8",
    );
    assert.ok(html.includes(`<output>${label}</output>`), `${side}: ${html}`);
  }
});
