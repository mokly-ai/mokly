import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { fileDigest, missingFile } from "./file-digests.js";
import type { ViteInputs } from "./vite-plugin.js";
import { candidateLocation } from "./vite-setup-input.js";
import { viteFile } from "./vite-urls.js";

/** A confined file with the bytes that a transform consumed. */
export interface ConsumedFile {
  file: string;
  bytes: Uint8Array;
}

/** The file of a module, when this request recorded its bytes. */
export async function consumedFile(
  input: ViteInputs,
  id: string,
): Promise<ConsumedFile | undefined> {
  const file = viteFile(id);
  if (!file) return;
  const confined = await input.paths.resolve(file).catch(() => undefined);
  const bytes = confined && input.files.get(confined);
  if (bytes) return { file: confined, bytes };
}

export function reportFile(
  input: ViteInputs,
  file: string,
): string | undefined {
  try {
    try {
      return input.paths.resolveSync(file);
    } catch (error) {
      if (!missingFile(error)) throw error;
      return input.paths.location(candidateLocation(file)).file;
    }
  } catch {
    input.diagnostic(
      `Skipped plugin input ${path.basename(file)} outside sourceRoot and selected dependency roots`,
    );
  }
}

export function reportDigest(file: string, bytes?: Uint8Array) {
  const kind = fileKind(file);
  if (kind === "other") return undefined;
  if (bytes !== undefined)
    return createHash("sha256").update(bytes).digest("hex");
  if (kind === "absent") return null;
  try {
    const content = fs.readFileSync(file, {
      flag: fs.constants.O_RDONLY | fs.constants.O_NONBLOCK,
    });
    return createHash("sha256").update(content).digest("hex");
  } catch (error) {
    if (missingFile(error)) return null;
    throw error;
  }
}

/** Read a reported file and distinguish an absent path from a non-file path. */
export async function currentViteReportDigest(
  file: string,
): Promise<string | null | undefined> {
  const kind = fileKind(file);
  if (kind === "other") return undefined;
  return kind === "absent" ? null : fileDigest(file);
}

function fileKind(file: string): "file" | "absent" | "other" {
  try {
    const stat = fs.statSync(file, { throwIfNoEntry: false });
    if (!stat) return "absent";
    return stat.isFile() ? "file" : "other";
  } catch (error) {
    if (missingFile(error)) return "absent";
    throw error;
  }
}
