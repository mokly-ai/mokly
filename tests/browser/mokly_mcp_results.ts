import { expect } from "@playwright/test";

import { pngSize, type ToolResult } from "./mokly_mcp_process.js";

/** The end of the line of a picture of a browser without Chromium's sandbox. */
export const SERVE_ONLY = " · without content from other sites";

/**
 * The end of the line of each picture of a server with the error output
 * `stderr`. Where Chromium's sandbox cannot start, such as on a CI runner
 * without user namespaces, the server warns that its browser runs without the
 * sandbox, and that browser loads only serve. The line then says so.
 */
export function lineEnd(stderr: string): string {
  return stderr.includes(
    "! The picture browser runs without Chromium's sandbox:",
  )
    ? SERVE_ONLY
    : "";
}

/** The one text of a tool result. */
export function text(result: ToolResult): string {
  const texts = result.content.flatMap((part) =>
    part.type === "text" ? [part.text] : [],
  );
  expect(texts).toHaveLength(1);
  return texts[0] ?? "";
}

/** The size of the PNG of a picture result, after its checks. */
export function pictureSize(result: ToolResult): {
  width: number;
  height: number;
} {
  expect(result.isError, text(result)).toBe(false);
  const [image] = result.content;
  if (image?.type !== "image")
    throw new Error("The result starts with no image");
  expect(image.mimeType).toBe("image/png");
  return pngSize(image.data);
}

/** The entries of a `list_entries` result. */
export function entries(result: ToolResult): { path: string }[] {
  expect(result.isError).toBe(false);
  const listed: unknown = JSON.parse(text(result));
  if (typeof listed !== "object" || listed === null || !("entries" in listed))
    throw new Error("The entry list has no entries");
  const found: unknown = listed.entries;
  if (!Array.isArray(found)) throw new Error("The entries are not a list");
  return found.map((entry: unknown) => {
    if (typeof entry !== "object" || entry === null || !("path" in entry))
      throw new Error("An entry has no path");
    return { ...entry, path: String(entry.path) };
  });
}
