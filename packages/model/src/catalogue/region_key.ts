/**
 * The key form of an `instance` or a `slot` region of the
 * [frame probe](../../../../docs/protocol/mokly-frame-probe.md#range-markers).
 */

const REGION_KEY = /^[0-9a-f]{64}$/;

/** Whether the key of an `instance` or a `slot` region has 64 lowercase hexadecimal digits. */
export function isRegionKey(key: string): boolean {
  return REGION_KEY.test(key);
}
