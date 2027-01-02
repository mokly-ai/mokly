import { randomBytes } from "node:crypto";

/** Marks the tokens of the compiles in this process. Another sidecar can send its own in props. */
const issuer = randomBytes(8).toString("hex");
const prefix = "mock:mokly-reference-";

/** Stands for a link to a definition until a render resolves it. */
export function linkToken(compiled: boolean): string {
  return compiled
    ? `${prefix}${issuer}${randomBytes(16).toString("hex")}`
    : `${prefix}${randomBytes(24).toString("hex")}`;
}

/**
 * The link for a token that a compile of this process made, or nothing for each
 * other value. The composition knows this name and explains the failure.
 */
export function earlierCompileLink(value: string): string | undefined {
  const own = `${prefix}${issuer}`;
  if (value.startsWith(own))
    return `mock:mokly-earlier-compile-${value.slice(prefix.length)}`;
}
