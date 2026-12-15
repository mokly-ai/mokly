import type { RenderSession } from "../authoring/runtime.js";

import { boundaryTokens, TOKEN_BYTES } from "./boundary-tokens.js";

const prefix = "mokly-boundary-";
const tokenPattern = new RegExp(`${prefix}[a-f0-9]{${2 * TOKEN_BYTES}}`, "gu");

/** One token pool for the sidecar process, shared by its render sessions. */
const nextToken = boundaryTokens();

export function markerToken(): string {
  return prefix + nextToken();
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
