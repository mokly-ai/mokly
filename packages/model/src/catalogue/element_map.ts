/**
 * The rules of the [element map](../../../../docs/protocol/mokly-element-map.md)
 * that the frame and the viewer both apply: the element limit, the
 * [tag checksum](../../../../docs/protocol/mokly-element-map-checksum.md), and
 * the key form of an `instance` or a `slot` region.
 */

/**
 * The most elements of one element map. It also bounds the element numbers
 * and the element count that the frame wire carries.
 */
export const MAX_ELEMENT_COUNT = 1_000_000;

/** The initial value of a tag checksum and of a tag digest. */
export const FNV1A_OFFSET_BASIS = 2166136261;

const FNV1A_PRIME = 16777619;
const REGION_KEY = /^[0-9a-f]{64}$/;
const encoder = new TextEncoder();

function extendHash(hash: number, byte: number): number {
  return Math.imul(hash ^ byte, FNV1A_PRIME) >>> 0;
}

/** The 32-bit FNV-1a hash of the UTF-8 bytes of a tag name. */
export function tagDigest(tag: string): number {
  let hash = FNV1A_OFFSET_BASIS;
  for (const byte of encoder.encode(tag)) hash = extendHash(hash, byte);
  return hash;
}

/**
 * Extend a tag checksum with the four little-endian bytes of one tag digest.
 * A checksum starts at `FNV1A_OFFSET_BASIS` and takes the digest of each
 * element's tag in element order.
 */
export function extendTagChecksum(hash: number, digest: number): number {
  for (let shift = 0; shift < 32; shift += 8)
    hash = extendHash(hash, (digest >>> shift) & 0xff);
  return hash;
}

/** Whether the key of an `instance` or a `slot` region has 64 lowercase hexadecimal digits. */
export function isRegionKey(key: string): boolean {
  return REGION_KEY.test(key);
}
