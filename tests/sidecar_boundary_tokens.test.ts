import assert from "node:assert/strict";
import test from "node:test";

import {
  boundaryTokens,
  POOLED_TOKENS,
  TOKEN_BYTES,
} from "../packages/mokly/src/sidecar/boundary-tokens.js";

test("boundary tokens use each drawn byte once and draw again when the pool is empty", () => {
  const draws: Buffer[] = [];
  const token = boundaryTokens((size) => {
    const draw = draws.length;
    const bytes = Buffer.from(
      Array.from({ length: size }, (_, index) => (index + 7 * draw) % 256),
    );
    draws.push(bytes);
    return bytes;
  });
  const first = token();
  const second = token();
  assert.equal(first, "000102030405060708090a0b0c0d0e0f1011121314151617");
  assert.equal(second, "18191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f");
  const rest = Array.from({ length: POOLED_TOKENS - 2 }, () => token());
  assert.equal(draws.length, 1);
  assert.equal(draws[0]!.length, TOKEN_BYTES * POOLED_TOKENS);
  assert.equal([first, second, ...rest].join(""), draws[0]!.toString("hex"));
  const refilled = token();
  assert.equal(draws.length, 2);
  assert.equal(refilled, "0708090a0b0c0d0e0f101112131415161718191a1b1c1d1e");
});

test("boundary tokens from the system random source differ", () => {
  const token = boundaryTokens();
  const first = token();
  const second = token();
  assert.match(first, /^[0-9a-f]{48}$/);
  assert.match(second, /^[0-9a-f]{48}$/);
  assert.notEqual(first, second);
});
