import type { PostcssRead } from "../generated/sidecar/PostcssRead.js";

/**
 * Add `read` to `ledger` as its last entry. Only equal witnessed versions coalesce, and a
 * conflicting version remains evidence. So the last version of a file is the last one that a
 * plugin read, also when it read that version before.
 */
export function witness(
  ledger: Map<string, PostcssRead>,
  read: PostcssRead,
): void {
  const key = JSON.stringify(read);
  ledger.delete(key);
  ledger.set(key, read);
}
