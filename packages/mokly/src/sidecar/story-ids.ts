import type * as Csf from "storybook/internal/csf";
import type * as CsfTools from "storybook/internal/csf-tools";
import type * as Logger from "storybook/internal/node-logger";
import type * as Preview from "storybook/internal/preview-api";

import type { StorybookMain } from "../generated/sidecar/StorybookMain.js";

/** The authored title, excluding the placeholder from portable factories. */
export function storybookTitle(
  meta: Record<string, unknown>,
  factory: boolean,
): string | undefined {
  const { title } = meta;
  if (typeof title === "string" && !(factory && title === "ComposedStory"))
    return title;
}

/** Get a published ID for each included export using its own annotations. */
export function storyIds(
  csf: typeof Csf,
  require: NodeJS.Require,
  file: { path: string; source: string },
  main: StorybookMain | undefined,
  meta: Record<string, unknown>,
  factory: boolean,
): (exportName: string, input: Record<string, unknown>) => string | undefined {
  if (!main) return () => undefined;
  const title = storybookTitle(meta, factory);
  const kind =
    (typeof meta.id === "string" && meta.id) ||
    indexedTitle(require, file.path, main.entries, title) ||
    title;
  const prefix = kind && csf.sanitize(kind);
  let indexed: Map<string, string | undefined> | undefined;
  return (exportName, input) => {
    if (!kind) return;
    const parameters: unknown = Object.getOwnPropertyDescriptor(
      input,
      "parameters",
    )?.value;
    if (parameters && typeof parameters === "object") {
      const override: unknown = Object.getOwnPropertyDescriptor(
        parameters,
        "__id",
      )?.value;
      if (typeof override === "string") {
        indexed ??= indexedIds(require, file, kind);
        if (indexed.get(exportName) === override) return override;
      }
    }
    const name = csf.storyNameFromExport(exportName);
    if (prefix && (!name || csf.sanitize(name))) return csf.toId(prefix, name);
  };
}

function indexedIds(
  require: NodeJS.Require,
  file: { path: string; source: string },
  title: string,
): Map<string, string | undefined> {
  try {
    const {
      loadCsf,
    }: typeof CsfTools = require("storybook/internal/csf-tools");
    const { logger }: typeof Logger = require("storybook/internal/node-logger");
    const level = logger.getLogLevel();
    logger.setLogLevel("silent");
    try {
      const parsed = loadCsf(file.source, {
        fileName: file.path,
        makeTitle: () => title,
      }).parse();
      return new Map(
        parsed.indexInputs.map(({ exportName, __id }) => [exportName, __id]),
      );
    } finally {
      logger.setLogLevel(level);
    }
  } catch {
    return new Map();
  }
}

function indexedTitle(
  require: NodeJS.Require,
  file: string,
  entries: StorybookMain["entries"],
  title: string | undefined,
): string | undefined {
  if (!entries.length) return;
  const {
    userOrAutoTitleFromSpecifier,
  }: typeof Preview = require("storybook/internal/preview-api");
  for (const {
    directory,
    files,
    titlePrefix,
    matchSource,
    matchFlags,
  } of entries) {
    const resolved = userOrAutoTitleFromSpecifier(
      `./${file}`,
      {
        directory,
        files,
        titlePrefix,
        importPathMatcher: new RegExp(matchSource, matchFlags),
      },
      title,
    );
    if (resolved !== undefined) return resolved;
  }
}
