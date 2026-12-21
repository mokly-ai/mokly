/**
 * The stage's drawings beside the build cards, read from the viewer builds
 * contract: the build address before it resolves a build.
 * `build-drawings.ts` holds the build cards.
 */

/** A build address that has not resolved a build, and what its stage says. */
export const unresolved = [
  {
    path: "app/viewer/branch/build/loading",
    stage: "Loading build…",
    actions: [],
  },
  {
    path: "app/viewer/branch/build/error",
    stage: "This build is unavailable",
    actions: [["Choose another branch", "firna-button-primary"]],
  },
  {
    path: "app/viewer/branch/build/unreadable",
    stage: "This build couldn’t load",
    actions: [["Try again", "firna-button-primary"]],
  },
] as const;
