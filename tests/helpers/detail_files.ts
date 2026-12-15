import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

import type { EntryDetail } from "@mokly/model";

import { familyDetailPath } from "../../packages/viewer/src/catalogue/delivery_paths.js";
import {
  decodeEntryDetail,
  readEntryDetail,
} from "../../packages/viewer/src/catalogue/detail_reader.js";

/** Read one member of a wire file. Omit the path to read the file's parent. */
export function readDetailEntry(value: unknown, member?: string): EntryDetail {
  const file = readEntryDetail(value);
  const requested = member ?? file.path;
  const detail = decodeEntryDetail(file).find(
    ({ entry }) => entry.path === requested,
  );
  assert.ok(detail, `Missing detail member ${requested} in ${file.path}`);
  return detail;
}

/** Read a decoded member from a static detail file. */
export async function detailJson(
  root: string,
  file: string,
  member?: string,
): Promise<EntryDetail> {
  return readDetailEntry(
    JSON.parse(await fs.readFile(path.join(root, file), "utf8")),
    member,
  );
}

/** Read a current member from the detail file owned by its family. */
export function currentDetail(root: string, member: string, family = member) {
  return detailJson(root, familyDetailPath(family), member);
}
