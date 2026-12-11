import assert from "node:assert/strict";
import { test } from "node:test";

import { EntryInspectHead } from "../src/shell/inspect_head.js";

import {
  publishedComponent,
  publishedPage,
  publishedScreen,
  publishedUseCase,
} from "./published_entries_fixture.js";
import { publishedCatalogue } from "./published_model_fixture.js";
import { storeMarkup } from "./shell_markup.js";

/** One routed entry of each kind, each with a related document. */
const records = {
  pages: [publishedPage("page", "Example")],
  screens: [
    { ...publishedScreen("screen", "Example"), useCasePaths: ["flow"] },
  ],
  useCases: [publishedUseCase("flow", "Example", ["screen"])],
  components: [publishedComponent("component", "Example")],
};
const PATHS = ["page", "screen", "flow", "component"] as const;
const catalogue = publishedCatalogue({
  ...records,
  relatedDocs: Object.fromEntries(PATHS.map((path) => [path, ["notes.md"]])),
  tree: PATHS.map((path) => ({ kind: "entry", path })),
});

test("details omit authoring dependencies for every routed entry kind", () => {
  for (const path of PATHS) {
    const entry = catalogue.byPath.get(path);
    assert.ok(entry, path);
    const legacyEntry = {
      ...entry,
      dependencies: ["legacy/source-only.ts"],
      ...(entry.kind === "component"
        ? { ownedDependencies: ["legacy/owned.css"] }
        : {}),
    } as unknown as typeof entry;
    const markup = storeMarkup(
      <EntryInspectHead catalogue={catalogue} entry={legacyEntry} />,
    );
    assert.match(markup, /<span class="mbk-meta-k mbk-reset">Source<\/span>/);
    assert.match(
      markup,
      /<span class="mbk-meta-k mbk-reset">Related docs<\/span>/,
    );
    assert.doesNotMatch(
      markup,
      /Dependencies|legacy\/source-only\.ts|legacy\/owned\.css/,
    );
  }
});
