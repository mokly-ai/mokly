import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { resolve } from "node:path";

import type { CatalogueReadModel } from "@mokly/model";

import type { ViewerScheme, ViewerView } from "../../../viewer/host";
import type { BranchEntry } from "../../../viewer/panels/branch-entries";
import type { ThreadOpening } from "../../../viewer/panels/open-thread";
import type { PaletteActionInput } from "../../../viewer/panels/palette-actions";
import { repositoryRoot } from "../../root";
import { attempt } from "../build-fixtures";

/**
 * The fixtures of the command palette's tests: the palette's modules, loaded
 * through the press doubles, the protocol's catalogue index, a branch entry,
 * the actions with every control offered, and the labels of each group.
 */

// The package Button and Expo Router resolve to the doubles before the
// palette's modules load, so they load in Node. The hook belongs to this
// file's own test process.
const doubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@firna/ui/button" || specifier === "expo-router")
      return { url: doubles, shortCircuit: true };
    return next(specifier, context);
  },
});

/** The palette's modules that draw rows, loaded through the doubles. */
export async function palette() {
  const actions = await import("../../../viewer/panels/palette-actions");
  const all = await import("../../../viewer/panels/palette-all");
  const screens = await import("../../../viewer/panels/palette-screens");
  return { ...actions, ...all, ...screens };
}

/** The protocol's catalogue index fixture, as the app reads an index. */
export const index = JSON.parse(
  readFileSync(
    resolve(repositoryRoot, "docs/protocol/fixtures/catalogue.json"),
    "utf8",
  ),
) as CatalogueReadModel;

/** A branch of the Branches group, whose newest attempt is at `time`. */
export function branch(name: string, time?: string): BranchEntry {
  return {
    kind: "branch",
    row: {
      ref: { kind: "branch", name },
      title: name,
      ready: null,
      newest: time ? attempt({ publishedAt: time }) : null,
      newestBuild: null,
    },
  };
}

/** No open of a reference as a thread runs or failed. */
export const noOpening: ThreadOpening = {
  open: () => undefined,
  restore: () => undefined,
  opening: undefined,
  error: undefined,
  cause: undefined,
};

/** What the actions read, with every control offered unless a case says. */
export function actionInput(
  over: Partial<PaletteActionInput> = {},
): PaletteActionInput {
  const nothing = () => undefined;
  return {
    newThread: nothing,
    share: nothing,
    copyLink: async () => true,
    view: "all" as ViewerView,
    comparable: true,
    onView: nothing,
    projects: nothing,
    settings: nothing,
    scheme: "light" as ViewerScheme,
    onTheme: nothing,
    feedback: nothing,
    signOut: nothing,
    ...over,
  };
}

/** The labels of each group's rows. */
export function titles(
  groups: readonly { label: string; rows: { title: string }[] }[],
) {
  return groups.map((group) => [
    group.label,
    group.rows.map((row) => row.title),
  ]);
}
