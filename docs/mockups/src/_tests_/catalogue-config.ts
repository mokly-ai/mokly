/**
 * The cloud part of the root `mokly.config.json`. The root configuration has
 * the parts shape: the cloud catalogue is the part whose base folder is
 * `docs/mockups`, and each other part is another product of the same
 * catalogue. The paths of a part resolve from its base folder, so these
 * readers return them as repository paths. The site's tests in `apps/site`
 * read the same rules through `site-stylesheets.ts`.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";

/** Root of the repository that owns the mockups. */
const repositoryRoot = resolve(import.meta.dirname, "../../../..");

/** The base folder of the cloud part, `docs/mockups`. */
const cloudPartDirectory = resolve(import.meta.dirname, "../..");

/** One stylesheet rule of the cloud part, with repository paths. */
export interface CloudStylesheetRule {
  match: string;
  stylesheets: string[];
}

/** Whether a parsed JSON value is an object with named fields. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Whether a parsed JSON value is a list of strings. */
function isStringList(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

/** The repository path of one path that the cloud part names. */
function repositoryPath(path: string): string {
  return relative(repositoryRoot, resolve(cloudPartDirectory, path))
    .split(sep)
    .join("/");
}

/**
 * A stylesheet entry as a repository path. A URL and the
 * `$componentStylesheets` token stay as they are.
 */
function stylesheetPath(entry: string): string {
  return entry.startsWith("$") || /^https?:\/\//i.test(entry)
    ? entry
    : repositoryPath(entry);
}

/** The cloud part of the root configuration, as parsed JSON. */
function cloudPart(): Record<string, unknown> {
  const config: unknown = JSON.parse(
    readFileSync(resolve(repositoryRoot, "mokly.config.json"), "utf8"),
  );
  const parts: unknown[] =
    isRecord(config) && Array.isArray(config.parts) ? config.parts : [];
  const part = parts.find(
    (candidate) =>
      isRecord(candidate) &&
      typeof candidate.dir === "string" &&
      resolve(repositoryRoot, candidate.dir) === cloudPartDirectory,
  );
  assert.ok(
    isRecord(part),
    "mokly.config.json has no part with the base folder docs/mockups",
  );
  return part;
}

/** The stylesheet rules of the cloud part, in order, with repository paths. */
export function cloudStylesheetRules(): CloudStylesheetRule[] {
  const rules = cloudPart().stylesheets;
  assert.ok(Array.isArray(rules), "the cloud part has no stylesheet rules");
  return rules.map((rule: unknown) => {
    assert.ok(
      isRecord(rule) &&
        typeof rule.match === "string" &&
        isStringList(rule.stylesheets),
      "a stylesheet rule of the cloud part has no match or no stylesheet list",
    );
    return {
      match: rule.match,
      stylesheets: rule.stylesheets.map(stylesheetPath),
    };
  });
}
