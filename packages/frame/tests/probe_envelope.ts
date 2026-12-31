import type { WireVersion } from "../src/probe/schema.js";

/**
 * The wire version of the current probe, as a literal. A probe test never takes
 * its expected version from the production `WIRE_VERSION`, so a bump of that
 * constant must also move this line and the tests whose messages change.
 */
export const CURRENT_WIRE_VERSION = 11;

/** Every wire version that a mounted session supports, the current one last. */
export const WIRE_VERSIONS = [4, 5, 6, 7, 8, 9, 10, 11] as const;

/**
 * One probe message as an object. It has the current version unless a test of
 * an earlier session names its version.
 */
export function envelope(
  nonce: string,
  body: object,
  version: WireVersion = CURRENT_WIRE_VERSION,
): Record<string, unknown> {
  return { channel: "mokly-frame-probe", version, nonce, ...body };
}

/** The JSON text of one probe message, as a host or a probe posts it. */
export function envelopeText(
  nonce: string,
  body: object,
  version: WireVersion = CURRENT_WIRE_VERSION,
): string {
  return JSON.stringify(envelope(nonce, body, version));
}
