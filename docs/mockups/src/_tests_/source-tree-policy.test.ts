import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

import { createElement } from "react";

import { defineScreen } from "@mokly/mokly";

import { sourceTreeViolations } from "./catalogue-policy";
import { entryExportViolations } from "./definition-policy";
import { loadDefinitions, modulePath } from "./load-catalogue";

function FixtureScreen() {
  return createElement("main", null, "Fixture");
}

function fixture(module: string, title = "Fixture", authoredPath?: string) {
  return {
    module,
    authoredPath,
    definition: {
      ...defineScreen({
        title,
        description: "Fixture",
        relatedDocs: [],
        render: () => createElement(FixtureScreen),
      }),
      path: authoredPath ?? modulePath(module),
    },
  };
}

const index = "app/account/profile/index.mockup.tsx";
const sibling = "app/account/profile/edit.mockup.tsx";

test("canonical source directories satisfy the independent structure checks", async () => {
  assert.deepEqual(sourceTreeViolations(await loadDefinitions()), []);
  assert.deepEqual(
    sourceTreeViolations([fixture(index), fixture(sibling)]),
    [],
  );
});

for (const [name, entries, message] of [
  [
    "repeated owner name",
    [fixture("app/account/profile/profile.mockup.tsx")],
    "directory owner uses index",
  ],
  [
    "index without a sibling",
    [fixture(index)],
    "index requires a sibling module",
  ],
  [
    "nested file is not a sibling",
    [fixture(index), fixture("app/account/profile/nested/edit.mockup.tsx")],
    "index requires a sibling module",
  ],
  [
    "authored path equal to the file path",
    [fixture(sibling, "Fixture", "app/account/profile/edit")],
    "authored path is forbidden",
  ],
  [
    "module moved away from its entry path",
    [{ ...fixture(sibling), module: "elsewhere/" + sibling }],
    "module derives its entry path",
  ],
  [
    "entry path that its module does not name",
    [
      {
        ...fixture(sibling),
        definition: { ...fixture(sibling).definition, path: "somewhere/else" },
      },
    ],
    "module derives its entry path",
  ],
  [
    "callback owner title",
    [
      fixture("app/account/callback/index.mockup.tsx", "Sign-in link landing"),
      fixture("app/account/callback/email-invalid.mockup.tsx"),
    ],
    "callback owner keeps its pending title",
  ],
] as const)
  test("source tree rejects " + name, () => {
    assert.ok(
      sourceTreeViolations(entries).some((problem) =>
        problem.startsWith(message),
      ),
      name,
    );
  });

test("variants do not count as sibling source modules", () => {
  const parent = fixture(index);
  const variant = {
    ...parent,
    definition: {
      ...parent.definition,
      path: "app/account/profile/empty",
      slug: "empty",
      variantOf: "app/account/profile",
    },
  };
  assert.ok(
    sourceTreeViolations([parent, variant]).some((problem) =>
      problem.startsWith("index requires a sibling module"),
    ),
  );
});

test("each entry module exports one definition, as its default export", async () => {
  const directory = resolve(import.meta.dirname, "../entries");
  const modules = readdirSync(directory, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.mockup\.(?:ts|tsx)$/.test(file))
    .sort();
  for (const module of modules) {
    const exports: Readonly<Record<string, unknown>> = await import(
      pathToFileURL(resolve(directory, module)).href
    );
    assert.deepEqual(entryExportViolations(module, exports), [], module);
  }
  const screen = fixture(sibling).definition;
  assert.deepEqual(
    entryExportViolations(sibling, { default: screen, Wrapper: FixtureScreen }),
    [],
  );
  for (const [name, exports, message] of [
    [
      "a second definition",
      { default: screen, other: screen },
      "one definition per entry module",
    ],
    [
      "an array export",
      { default: screen, mockups: [screen] },
      "one definition per entry module",
    ],
    ["no default export", { screen }, "default export is the entry definition"],
    [
      "a default that is no definition",
      { default: FixtureScreen },
      "default export is the entry definition",
    ],
  ] as const)
    assert.ok(
      entryExportViolations(sibling, exports).some((problem) =>
        problem.startsWith(message),
      ),
      name,
    );
});
