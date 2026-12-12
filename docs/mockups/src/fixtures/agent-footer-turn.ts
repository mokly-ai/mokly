import type { ChangedFile } from "./agent-files";
import type { FinishedTurnFacts } from "./agent-session";

/**
 * Mockup-only facts of a second turn of Cal's on his agent branch, after his
 * first one, which gave the footer's two links the primary tone and made the
 * screen check runnable. The footer's diff has two hunks, so the second one
 * starts with its head. The script's change only sets its mode, so it adds
 * and removes no line: its chip shows no counts, and its diff says that the
 * change has no lines to show. Never import these into the app.
 */

/** The footer with its two edits, and the script that became runnable. */
export const footerFiles = [
  {
    name: "footer.tsx",
    path: "src/screens/footer.tsx",
    lines: [
      ["same", "  <nav>"],
      ["del", '-   <Link tone="secondary" to="/docs">Docs</Link>'],
      ["add", '+   <Link tone="primary" to="/docs">Docs</Link>'],
      ["same", '    <Link to="/changelog">Changelog</Link>'],
      ["hunk", "@@ -31,7 +31,7 @@ export function Footer() {"],
      ["same", "  <aside>"],
      ["del", '-   <Link tone="secondary" to="/pricing">Pricing</Link>'],
      ["add", '+   <Link tone="primary" to="/pricing">Pricing</Link>'],
      ["same", "  </aside>"],
    ],
  },
  { name: "check-screens.sh", path: "scripts/check-screens.sh", lines: [] },
] as const satisfies readonly ChangedFile[];

/** Cal's second turn, after his first one. */
export const footerTurn = {
  prompt:
    "Give both footer links the primary tone, and make the screen check runnable",
  steps: [
    { kind: "read", verb: "Read", target: "src/screens/footer.tsx" },
    { kind: "edit", verb: "Edited", target: "src/screens/footer.tsx" },
    { kind: "run", verb: "Ran", target: "chmod +x scripts/check-screens.sh" },
    { kind: "run", verb: "Ran", target: "git push" },
  ],
  reply:
    "Done. Both footer links use the primary tone, and the screen check runs on its own.",
  points: [],
  time: "38s",
  files: footerFiles,
} as const satisfies FinishedTurnFacts;
