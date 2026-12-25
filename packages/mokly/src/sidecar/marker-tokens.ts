import type { RenderSession } from "../authoring/runtime.js";

import { boundaryTokens, TOKEN_BYTES } from "./boundary-tokens.js";

const prefix = "mokly-boundary-";
const tokenPattern = new RegExp(`${prefix}[a-f0-9]{${2 * TOKEN_BYTES}}`, "gu");

/** Numeric references of HTML, which need no closing semicolon. */
const numericReference = /&#(?:x([\da-f]+)|(\d+));?/giu;

/** One token pool for the sidecar process, shared by its render sessions. */
const nextToken = boundaryTokens();

export function markerToken(): string {
  return prefix + nextToken();
}

/** Tokens are ASCII, and no named reference gives one of their characters. */
function decodeAscii(html: string): string {
  return html.replace(
    numericReference,
    (reference, hex: string | undefined, decimal: string) => {
      const code = hex ? Number.parseInt(hex, 16) : Number(decimal);
      return code < 0x80 ? String.fromCharCode(code) : reference;
    },
  );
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
  for (const [token] of decodeAscii(html).matchAll(tokenPattern))
    if (markers.has(token) && !authentic.delete(token))
      throw new Error("render dropped a Mokly marker");
  if (authentic.size) throw new Error("render dropped a Mokly marker");
}
