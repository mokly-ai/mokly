import { readFile, stat } from "node:fs/promises";
import path from "node:path";

import { LLMS_PATH } from "../../src/docs/content-types.mjs";
import { twinRoute } from "../../src/docs/twins.js";
import { canonicalUrl } from "../../src/metadata.js";

/** The built file at a site path. */
function outputFile(root: string, sitePath: string): string {
  return path.join(root, ...sitePath.split("/").filter(Boolean));
}

async function isFile(file: string): Promise<boolean> {
  try {
    return (await stat(file)).isFile();
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return false;
    throw error;
  }
}

/** The link of each list item of `/llms.txt`, or nothing without the file. */
async function listedLinks(root: string): Promise<Set<string> | undefined> {
  let text: string;
  try {
    text = await readFile(outputFile(root, LLMS_PATH), "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return undefined;
    throw error;
  }
  return new Set(
    [...text.matchAll(/^- \[[^\]\n]*\]\(([^)\s]+)\)/gm)].map(
      ([, link]) => link ?? "",
    ),
  );
}

/**
 * Check that every documentation page of the merged page list has its
 * Markdown twin in the built output and an entry in `/llms.txt` that links
 * the twin's absolute URL. Returns the number of pages checked.
 */
export async function checkAgentDocs(
  root: string,
  origin: string,
  routes: readonly string[],
): Promise<number> {
  const listed = await listedLinks(root);
  const errors = listed ? [] : [`${LLMS_PATH}: missing`];
  for (const route of routes) {
    const twin = twinRoute(route);
    if (!(await isFile(outputFile(root, twin))))
      errors.push(`${route}: no Markdown twin at ${twin}`);
    if (listed && !listed.has(canonicalUrl(twin, origin)))
      errors.push(`${route}: no ${LLMS_PATH} entry for ${twin}`);
  }
  if (errors.length)
    throw new Error(`site:links failed:\n${errors.join("\n")}`);
  return routes.length;
}
