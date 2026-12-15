import { randomBytes } from "node:crypto";

/** The random bytes of one boundary token. */
export const TOKEN_BYTES = 24;

/** The tokens that one draw from the random source serves. */
export const POOLED_TOKENS = 256;

/**
 * A source of boundary tokens. Each token is the hex of 24 bytes of the
 * random source that no other token uses: one draw gives the bytes of
 * `POOLED_TOKENS` tokens, each byte serves one token, and an empty pool
 * draws again. A token never derives from another token, so a consumer that
 * sees one token learns nothing about the others.
 */
export function boundaryTokens(
  random: (size: number) => Buffer = randomBytes,
): () => string {
  let pool: Buffer = Buffer.alloc(0);
  let offset = 0;
  return () => {
    if (offset + TOKEN_BYTES > pool.length) {
      pool = random(TOKEN_BYTES * POOLED_TOKENS);
      offset = 0;
    }
    const token = pool.toString("hex", offset, offset + TOKEN_BYTES);
    offset += TOKEN_BYTES;
    return token;
  };
}
