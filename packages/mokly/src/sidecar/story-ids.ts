import type * as Csf from "storybook/internal/csf";
import type * as CsfTools from "storybook/internal/csf-tools";
import type * as Logger from "storybook/internal/node-logger";
import type * as Preview from "storybook/internal/preview-api";

import type { StorybookEntry } from "../generated/sidecar/StorybookEntry.js";

import { withStorybookIo } from "./storybook-load.js";

type StoryIds = ReadonlyMap<string, string>;

const emptyIds: StoryIds = new Map();
const capacity = 1024 * 1024;
const cache = new Map<string, { ids: StoryIds; charge: number }>();
let retainedBytes = 0;

/** The authored title, excluding the placeholder from portable factories. */
export function storybookTitle(
  meta: Record<string, unknown>,
  factory: boolean,
): string | undefined {
  const { title } = meta;
  if (typeof title === "string" && !(factory && title === "ComposedStory"))
    return title;
}

/** Read published IDs with the source indexer of the selected Storybook. */
export function storyIds(
  require: NodeJS.Require,
  file: { path: string; source: string },
  entries: readonly StorybookEntry[],
): StoryIds {
  try {
    const indexer = require.resolve("storybook/internal/csf-tools");
    const importPath = `./${file.path}`;
    const entry = entries.find(({ matchSource, matchFlags }) =>
      new RegExp(matchSource, matchFlags).test(importPath),
    );
    const key = JSON.stringify([indexer, file.path, entry, file.source]);
    const cached = cache.get(key);
    if (cached) {
      cache.delete(key);
      cache.set(key, cached);
      return cached.ids;
    }
    const ids = withStorybookIo(() =>
      indexedIds(require, indexer, file, entry),
    );
    const charge =
      64 +
      key.length * 2 +
      [...ids].reduce(
        (total, [name, id]) => total + 32 + (name.length + id.length) * 2,
        0,
      );
    if (charge > capacity) return ids;
    while (retainedBytes + charge > capacity) {
      const oldest = cache.entries().next().value;
      if (!oldest) break;
      cache.delete(oldest[0]);
      retainedBytes -= oldest[1].charge;
    }
    cache.set(key, { ids, charge });
    retainedBytes += charge;
    return ids;
  } catch {
    return emptyIds;
  }
}

function indexedIds(
  require: NodeJS.Require,
  indexer: string,
  file: { path: string; source: string },
  entry: StorybookEntry | undefined,
): StoryIds {
  try {
    const { sanitize }: typeof Csf = require("storybook/internal/csf");
    const { loadCsf }: typeof CsfTools = require(indexer);
    const { logger }: typeof Logger = require("storybook/internal/node-logger");
    const makeTitle = entry
      ? indexedTitle(require, file.path, entry)
      : (title: string) => title;
    const level = logger.getLogLevel();
    logger.setLogLevel("silent");
    try {
      const parsed = loadCsf(file.source, {
        fileName: file.path,
        makeTitle,
      }).parse();
      if (!entry && !parsed.meta?.title && !parsed.meta?.id) return emptyIds;
      const ids = new Map<string, string>();
      for (const record of parsed.indexInputs) {
        if ("subtype" in record && record.subtype === "test") continue;
        const id = record.__id;
        if (
          typeof id === "string" &&
          id.split("--").every((part) => part === sanitize(part)) &&
          linksExactly(id)
        )
          ids.set(record.exportName, id);
      }
      return ids;
    } finally {
      logger.setLogLevel(level);
    }
  } catch {
    return emptyIds;
  }
}

/** Whether the URL parser of a browser gives the ID of a story URL unchanged. */
function linksExactly(id: string): boolean {
  if (id === "") return false;
  const url = new URL(`?path=/story/${id}`, "https://storybook.invalid/");
  return url.searchParams.get("path") === `/story/${id}`;
}

function indexedTitle(
  require: NodeJS.Require,
  file: string,
  { directory, files, titlePrefix, matchSource, matchFlags }: StorybookEntry,
): (title: string) => string {
  const {
    userOrAutoTitleFromSpecifier,
  }: typeof Preview = require("storybook/internal/preview-api");
  const specifier = {
    directory,
    files,
    titlePrefix,
    importPathMatcher: new RegExp(matchSource, matchFlags),
  };
  return (title) =>
    userOrAutoTitleFromSpecifier(`./${file}`, specifier, title) ?? title;
}
