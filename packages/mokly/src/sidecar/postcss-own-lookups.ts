/** The lookups that Mokly makes itself. It moves their results to its side, so no hook does. */
export const ownLookups = {
  active: false,
  run<T>(lookup: () => T): T {
    const outer = ownLookups.active;
    ownLookups.active = true;
    try {
      return lookup();
    } finally {
      ownLookups.active = outer;
    }
  },
};
