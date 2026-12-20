/** The keyboard fields used by the shell's key-name matcher. */
export type ShellKeyStroke = Pick<
  KeyboardEvent,
  "altKey" | "code" | "ctrlKey" | "key" | "metaKey" | "shiftKey"
>;

const LATIN_LETTER = /^[a-z]$/iu;
const DIGIT = /^[0-9]$/u;
const KEY_VALUE = /^(?:[a-z0-9/?+=-]|Escape|Enter|Space|F6)$/u;
const SHIFT_INSENSITIVE = new Set(["/", "?", "+", "=", "-", "Escape"]);

function keyParts(name: string) {
  const mod = name.startsWith("Mod+");
  const ctrl = name.startsWith("Ctrl+");
  const unmodified = name.slice(mod ? 4 : ctrl ? 5 : 0);
  const shift = unmodified.startsWith("Shift+");
  return { mod, ctrl, shift, key: shift ? unmodified.slice(6) : unmodified };
}

/** Group valid names that match the same key, including Mod and Ctrl on Control. */
export function shellKeyCollisionName(name: unknown): string | undefined {
  if (typeof name !== "string") return undefined;
  const { mod, ctrl, shift, key } = keyParts(name);
  if (!KEY_VALUE.test(key)) return undefined;
  return `${mod || ctrl ? "Ctrl+" : ""}${shift && !SHIFT_INSENSITIVE.has(key) ? "Shift+" : ""}${key}`;
}

/** Whether a name matches by the physical digit before the typed character. */
export function isShiftedDigitKey(name: string): boolean {
  const { key, shift } = keyParts(name);
  return shift && DIGIT.test(key);
}

/** Match a key name from the shell key contract. */
export function matchesShellKey(
  name: string,
  event: ShellKeyStroke,
  shiftKey = event.shiftKey,
): boolean {
  if (event.altKey) return false;
  const { mod, ctrl, key, shift } = keyParts(name);
  if (
    mod
      ? event.metaKey === event.ctrlKey
      : event.metaKey || event.ctrlKey !== ctrl
  )
    return false;

  if (!SHIFT_INSENSITIVE.has(key) && shiftKey !== shift) return false;
  if (shift && DIGIT.test(key)) return event.code === `Digit${key}`;
  if (LATIN_LETTER.test(key))
    return LATIN_LETTER.test(event.key)
      ? event.key.toLowerCase() === key
      : event.code === `Key${key.toUpperCase()}`;
  return event.key === (key === "Space" ? " " : key);
}

const NON_TEXT_INPUTS = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

type KeyEventPath = Pick<KeyboardEvent, "composedPath" | "target">;

/** Whether the control where the keydown started owns typed text. */
export function inTextField(event: KeyEventPath): boolean {
  const field:
    | (EventTarget & {
        localName?: string;
        isContentEditable?: boolean;
        type?: string;
      })
    | null = event.composedPath()[0] ?? event.target;
  if (!field) return false;
  if (field.isContentEditable) return true;
  if (field.localName === "input")
    return !NON_TEXT_INPUTS.has(field.type ?? "text");
  return field.localName === "textarea" || field.localName === "select";
}

const ACTIVATION_CONTROLS = [
  "a[href]",
  "button",
  "input",
  "summary",
  '[role="button"]',
  '[role="link"]',
  '[role="tab"]',
  '[role="switch"]',
  '[role="treeitem"]',
  '[role="checkbox"]',
  '[role="radio"]',
].join(", ");

/** Whether Enter and Space press the focused control. */
export function ownsActivationKey(event: KeyEventPath): boolean {
  const path = event.composedPath();
  if (path.length > 0)
    return path.some((node: EventTarget & Partial<Pick<Element, "matches">>) =>
      node.matches?.(ACTIVATION_CONTROLS),
    );
  const element: (EventTarget & Partial<Pick<Element, "closest">>) | null =
    event.target;
  return Boolean(element?.closest?.(ACTIVATION_CONTROLS));
}
