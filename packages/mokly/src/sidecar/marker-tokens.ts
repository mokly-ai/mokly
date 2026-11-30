import { randomBytes } from "node:crypto";

import type { RenderSession } from "../authoring/runtime.js";

const prefix = "mokly-boundary-";
const tokenLength = 24;
const tokenPattern = new RegExp(`${prefix}[a-f0-9]{${2 * tokenLength}}`, "gu");

export function markerToken(): string {
  return prefix + randomBytes(tokenLength).toString("hex");
}

export function checkMarkerTokens(
  html: string,
  markers: RenderSession["markers"],
  used: ReadonlySet<string>,
): void {
  for (const token of used)
    if (!used.has(markers.get(token)!.pairedToken))
      throw new Error("render dropped a Mokly marker");

  const authentic = new Set(used);
  for (const [token] of html.matchAll(tokenPattern))
    if (markers.has(token) && !authentic.delete(token))
      throw new Error("render dropped a Mokly marker");
  if (authentic.size) throw new Error("render dropped a Mokly marker");
}
