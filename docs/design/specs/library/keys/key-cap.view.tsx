import type { ReactNode } from "react";

import type { KeyCapProps } from "./key-cap.js";
import { isSingleKey, type KeyPlatform } from "./key_table.js";

/**
 * The strokes of the Apple modifier glyphs on a 16-unit grid, drawn because
 * not every font draws the characters. The `⌘` is the search hint's.
 */
const GLYPHS = {
  Command: (
    <path d="M6 6h4v4H6zM6 6V4.5A1.5 1.5 0 1 0 4.5 6H6M10 6V4.5a1.5 1.5 0 1 1 1.5 1.5H10M10 10v1.5a1.5 1.5 0 1 0 1.5-1.5H10M6 10v1.5a1.5 1.5 0 1 1-1.5-1.5H6" />
  ),
  Control: <path d="m4.2 9.6 3.8-3.8 3.8 3.8" />,
  Shift: <path d="M8 2.6 2.9 8.1h2.8v5.1h4.6V8.1h2.8z" />,
} as const;

/** An Apple modifier glyph, named for assistive technology. */
function ModifierGlyph({ name }: { name: keyof typeof GLYPHS }) {
  return (
    <svg
      aria-label={name}
      fill="none"
      height={11}
      role="img"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={1.5}
      viewBox="0 0 16 16"
      width={11}
    >
      {GLYPHS[name]}
    </svg>
  );
}

/** The face of one key on the given platform. */
function face(key: string, platform: KeyPlatform): ReactNode {
  const apple = platform === "apple";
  switch (key) {
    case "mod":
      return apple ? <ModifierGlyph name="Command" /> : "Ctrl";
    case "ctrl":
      return apple ? <ModifierGlyph name="Control" /> : "Ctrl";
    case "shift":
      return apple ? <ModifierGlyph name="Shift" /> : "Shift";
    default:
      return key;
  }
}

/**
 * One chord: a cap for each key, modifiers first. A single-character chord
 * carries `data-cv-single`, so the key sheet dims it while its switch turns
 * single-key shortcuts off.
 */
export function KeyCapView({ keys, platform }: KeyCapProps) {
  return (
    <kbd
      className="cv-keycap"
      data-cv-single={isSingleKey(keys) ? "" : undefined}
    >
      {keys.map((key) => (
        <kbd className="cv-key" key={key}>
          {face(key, platform)}
        </kbd>
      ))}
    </kbd>
  );
}
