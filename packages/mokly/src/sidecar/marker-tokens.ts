import type { RenderSession } from "../authoring/runtime.js";

import { boundaryTokens, TOKEN_BYTES } from "./boundary-tokens.js";

const prefix = "mokly-boundary-";

/** A token in raw HTML, each character literal or as a numeric reference. */
const tokenPattern = new RegExp(
  Array.from(prefix, characterPattern).join("") +
    `(?:${Array.from("0123456789abcdef", characterPattern).join("|")}){${2 * TOKEN_BYTES}}`,
  "gu",
);

/** One token pool for the sidecar process, shared by its render sessions. */
const nextToken = boundaryTokens();

export function markerToken(): string {
  return prefix + nextToken();
}

/** HTML needs no semicolon after a reference and accepts leading zeros. */
function characterPattern(character: string): string {
  const code = character.charCodeAt(0);
  const hex = code
    .toString(16)
    .replace(/[a-f]/gu, (digit) => `[${digit}${digit.toUpperCase()}]`);
  return `(?:${character}|&#(?:[xX]0*${hex}|0*${code});?)`;
}

function decodeReferences(token: string): string {
  return token.replace(
    /&#(?:x([\da-f]+)|(\d+));?/giu,
    (_, hex: string | undefined, decimal: string) =>
      String.fromCharCode(hex ? Number.parseInt(hex, 16) : Number(decimal)),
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
  for (const [text] of html.matchAll(tokenPattern)) {
    const token = decodeReferences(text);
    if (markers.has(token) && !authentic.delete(token))
      throw new Error("render dropped a Mokly marker");
  }
  if (authentic.size) throw new Error("render dropped a Mokly marker");
}
