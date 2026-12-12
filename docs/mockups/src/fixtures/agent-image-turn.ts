import type { ChangedFile } from "./agent-files";
import type { FinishedTurnFacts } from "./agent-session";

/**
 * Mockup-only facts of Cal's second turn on his agent branch, which copied
 * the brand kit's new hero images into the app and pushed them. Both files
 * are binary, so the runner counts no lines of them, and each chip shows no
 * counts and is named by the file alone. The first one's diff is a binary
 * file, and the second one is larger than a diff read holds. Never import
 * these into the app.
 */

/** The two hero images that the turn copied, with no lines to diff. */
export const imageFiles = [
  { name: "hero.png", path: "public/hero.png", lines: [] },
  { name: "hero@2x.png", path: "public/hero@2x.png", lines: [] },
] as const satisfies readonly ChangedFile[];

/** Cal's second turn, after his first one. */
export const imageTurn = {
  prompt: "Use the new hero images from the brand kit",
  steps: [
    { kind: "search", verb: "Searched", target: "brand/hero*.png" },
    { kind: "run", verb: "Ran", target: "cp brand/hero*.png public/" },
    { kind: "view", verb: "Rendered", target: "home · Light and Dark" },
    { kind: "run", verb: "Ran", target: "git push" },
  ],
  reply: "Done. The hero shows the new images from the brand kit.",
  points: [],
  time: "46s",
  files: imageFiles,
} as const satisfies FinishedTurnFacts;
