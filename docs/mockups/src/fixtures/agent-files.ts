/**
 * The files that the drawn turns changed, each with the lines of its diff. A
 * turn's foot draws a chip for each file with the added and the removed lines
 * of its diff, and a press on the chip opens the diff under the turn.
 */

/**
 * One line of a diff: its kind and its text, with the mark in front, or the
 * head of a hunk after the first, which no count of the chip or of the diff
 * takes.
 */
export type DiffLine = readonly ["add" | "del" | "same" | "hunk", string];

/** One file that a turn changed: its name, its path and its diff. */
export interface ChangedFile {
  /** The file's name, which its chip shows. */
  name: string;
  /** The file's path in the repository, which its diff's head shows. */
  path: string;
  lines: readonly DiffLine[];
}

/**
 * The two files of Cal's first turn: the tone of the hero's Get started
 * button, and the width of the hero's action.
 */
export const turnFiles = [
  {
    name: "home.tsx",
    path: "src/screens/home.tsx",
    lines: [
      ["same", '  <Hero title="Home">'],
      ["del", '-   <Button tone="secondary">Get started</Button>'],
      ["add", '+   <Button tone="primary">Get started</Button>'],
      ["same", "  </Hero>"],
    ],
  },
  {
    name: "hero.css",
    path: "src/styles/hero.css",
    lines: [
      ["same", "  .hero-action {"],
      ["del", "-   min-width: 128px;"],
      ["add", "+   min-width: 160px;"],
      ["same", "  }"],
    ],
  },
] as const satisfies readonly ChangedFile[];

/** The file of Alex's turn: the hero's subtitle in dark mode. */
export const alexFiles = [
  {
    name: "hero.css",
    path: "src/styles/hero.css",
    lines: [
      ["same", "  .dark .hero-subtitle {"],
      ["del", "-   color: #8a8f98;"],
      ["add", "+   color: #c9ced6;"],
      ["add", "+   font-weight: 500;"],
      ["add", "+   text-shadow: none;"],
      ["same", "  }"],
    ],
  },
] as const satisfies readonly ChangedFile[];
