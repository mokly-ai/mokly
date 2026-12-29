import type { Owner } from "./runtime.js";

/** The site of the uses at the root of a nested React render. */
export const nestedSite = "nested";

/** Whether an owner is that of uses in a nested React render. */
export function isNested(owner: Owner): boolean {
  return owner.site?.startsWith(nestedSite) ?? false;
}

/**
 * The owner of slot content where it renders. `surrounding` is the owner in the
 * React context there, which a nested render does not get.
 */
export function placedOwner(owner: Owner, surrounding: Owner | null): Owner {
  const nested = !surrounding || isNested(surrounding);
  return {
    ...owner,
    ...(nested && !isNested(owner)
      ? { site: `${nestedSite}${owner.site ?? ""}` }
      : {}),
    seen: new Set(),
  };
}
