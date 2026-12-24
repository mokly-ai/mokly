/**
 * The key caps of one key name: a cap for each modifier, then the key, in the
 * mono face. A key name is the form of the shell keys, such as `n`,
 * `Shift+n`, `Mod+k` or `Ctrl+Shift+?`: the modifiers `Mod`, `Ctrl` and
 * `Shift`, each followed by `+`, then one key. On Apple's platforms the caps
 * draw ⌘ for `Mod`, ⌃ for `Ctrl` and ⇧ for `Shift`; on the other platforms
 * they read Ctrl and Shift. A letter shows as its capital, Escape as Esc, and
 * `-` as `−`.
 */

import type { KeyPlatform } from "./key-platform.js";

export {
  keyPlatform,
  useKeyPlatform,
  type KeyPlatform,
} from "./key-platform.js";

/** A modifier of a key name. */
type KeyModifier = "Ctrl" | "Mod" | "Shift";

/** A key name split into its modifiers and its key. */
interface ParsedKey {
  modifiers: readonly KeyModifier[];
  key: string;
}

const MODIFIERS: readonly KeyModifier[] = ["Mod", "Ctrl", "Shift"];

/** The keys that type no character, which the off switch leaves on. */
const NAMED_KEYS = new Set(["Enter", "Escape", "F6", "Space"]);

/** Split a key name into its modifiers, in their order, and its key. */
function parseKey(name: string): ParsedKey {
  const modifiers: KeyModifier[] = [];
  let rest = name;
  for (const modifier of MODIFIERS) {
    // `+` alone is a key, so a modifier needs a key after its `+`.
    if (rest.startsWith(`${modifier}+`) && rest.length > modifier.length + 1) {
      modifiers.push(modifier);
      rest = rest.slice(modifier.length + 1);
    }
  }
  return { modifiers, key: rest };
}

/**
 * Whether a key name is a single-character key, which the off switch turns
 * off: a name without `Mod` or `Ctrl` whose key types a character. Shift does
 * not change it, so `Shift+n` is one, and `Shift+F6` is none.
 */
export function isSingleCharacterKey(name: string): boolean {
  const { modifiers, key } = parseKey(name);
  if (modifiers.includes("Mod") || modifiers.includes("Ctrl")) return false;
  return !NAMED_KEYS.has(key);
}

/**
 * The key names that act now, in their order: every name while single-key
 * shortcuts are on, and only the names that are not single-character keys
 * while they are off.
 */
export function actingKeys(
  names: readonly string[],
  singleKeys: boolean,
): readonly string[] {
  return singleKeys
    ? names
    : names.filter((name) => !isSingleCharacterKey(name));
}

/** The names of the modifiers in `aria-keyshortcuts`. */
function ariaModifier(modifier: KeyModifier, platform: KeyPlatform): string {
  if (modifier === "Shift") return "Shift";
  return modifier === "Mod" && platform === "apple" ? "Meta" : "Control";
}

/**
 * One key name as `aria-keyshortcuts` names it, such as `b`, `Shift+N`,
 * `Meta+K` or `Shift+0`. `+` joins that attribute's keys, so the plus key is
 * `Plus`, as WAI-ARIA spells it.
 */
function ariaKey(name: string, platform: KeyPlatform): string {
  const { modifiers, key } = parseKey(name);
  const shown =
    key === "+"
      ? "Plus"
      : /^[a-z]$/u.test(key) && modifiers.length > 0
        ? key.toUpperCase()
        : key;
  return [...modifiers.map((m) => ariaModifier(m, platform)), shown].join("+");
}

/**
 * The `aria-keyshortcuts` value of a control's keys that act now, each in
 * that attribute's form, or `undefined` when no key acts. While single-key
 * shortcuts are off, it leaves out each single-character key.
 */
export function ariaKeyShortcuts(
  names: readonly string[],
  platform: KeyPlatform,
  singleKeys: boolean,
): string | undefined {
  const shortcuts = actingKeys(names, singleKeys).map((name) =>
    ariaKey(name, platform),
  );
  return shortcuts.length === 0 ? undefined : shortcuts.join(" ");
}

/**
 * The stroke paths of the Apple modifier glyphs on a 16-unit grid, drawn
 * because not every font draws the characters. The `⌘` is the search hint's.
 * They stay strings, not elements, so that the module creates no element when
 * it loads.
 */
const GLYPHS = {
  Command:
    "M6 6h4v4H6zM6 6V4.5A1.5 1.5 0 1 0 4.5 6H6M10 6V4.5a1.5 1.5 0 1 1 1.5 1.5H10M10 10v1.5a1.5 1.5 0 1 0 1.5-1.5H10M6 10v1.5a1.5 1.5 0 1 1-1.5-1.5H6",
  Control: "m4.2 9.6 3.8-3.8 3.8 3.8",
  Shift: "M8 2.6 2.9 8.1h2.8v5.1h4.6V8.1h2.8z",
} as const;

/** An Apple modifier glyph, named for assistive technology. */
function ModifierGlyph({ name }: { name: keyof typeof GLYPHS }) {
  return (
    <svg
      aria-label={name}
      className="mbk-reset"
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
      <path d={GLYPHS[name]} />
    </svg>
  );
}

/** The glyph or the word of a modifier on a platform. */
function modifierFace(modifier: KeyModifier, platform: KeyPlatform) {
  if (platform === "other") return modifier === "Shift" ? "Shift" : "Ctrl";
  if (modifier === "Mod") return <ModifierGlyph name="Command" />;
  return <ModifierGlyph name={modifier === "Ctrl" ? "Control" : "Shift"} />;
}

/** The face of the key itself. */
function keyFace(key: string): string {
  if (/^[a-z]$/u.test(key)) return key.toUpperCase();
  if (key === "Escape") return "Esc";
  if (key === "-") return "−";
  return key;
}

/**
 * One key name as its caps. A single-character key carries
 * `data-key-single`, so the key sheet dims it while single-key shortcuts are
 * off.
 */
export function KeyCap({
  name,
  platform,
}: {
  /** The key name, such as `Shift+n`. */
  name: string;
  platform: KeyPlatform;
}) {
  const { modifiers, key } = parseKey(name);
  return (
    <kbd
      className="mbk-keycap mbk-reset"
      data-key-single={isSingleCharacterKey(name) ? "" : undefined}
    >
      {modifiers.map((modifier) => (
        <kbd className="mbk-key mbk-reset" key={modifier}>
          {modifierFace(modifier, platform)}
        </kbd>
      ))}
      <kbd className="mbk-key mbk-reset">{keyFace(key)}</kbd>
    </kbd>
  );
}
