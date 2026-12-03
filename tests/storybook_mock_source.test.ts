import assert from "node:assert/strict";
import test from "node:test";

import {
  manualModule,
  mockPreview,
  mockSession,
  preview,
  realModule,
  realSession,
} from "./fixtures/storybook_mocks.js";
import { story, storyProject, storySource } from "./fixtures/storybook_vite.js";
import { command } from "./helpers/static_publication.js";

test("a used Storybook manual mock is a protected source in a static build", async (context) => {
  const root = await storyProject(context, {
    [realModule]: realSession,
    [manualModule]: mockSession,
    [preview]: mockPreview("sb.mock(import('../session.ts'));"),
    [story]: storySource("session()", "import { session } from '../session';"),
    "packages/ui/specs/source.screen.html": `---\ntitle: Mock source\n---\n<a href="../../${manualModule}">Mock source</a>`,
  });
  const result = await command(
    root,
    "build",
    ["--no-changes", "--strict"],
    "plain",
    {},
    context.signal,
  ).result;
  assert.equal(result.code, 1, result.stderr);
  assert.match(result.stderr, /protected target .*__mocks__\/session\.ts/);
});
