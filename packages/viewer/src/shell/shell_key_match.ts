/** The keyboard fields used by the shell's key-name matcher. */
export type ShellKeyStroke = Pick<
  KeyboardEvent,
  "altKey" | "code" | "ctrlKey" | "key" | "metaKey" | "shiftKey"
>;

const LATIN_LETTER = /^[a-z]$/iu;
const DIGIT = /^[0-9]$/u;
const SHIFT_INSENSITIVE = new Set(["/", "?", "+", "=", "-", "Escape"]);

/** Match a key name from the shell key contract. */
export function matchesShellKey(
  name: string,
  event: ShellKeyStroke,
  shiftKey = event.shiftKey,
): boolean {
  if (event.altKey) return false;
  const mod = name.startsWith("Mod+");
  const ctrl = name.startsWith("Ctrl+");
  if (
    mod
      ? event.metaKey === event.ctrlKey
      : event.metaKey || event.ctrlKey !== ctrl
  )
    return false;

  const unmodified = name.slice(mod ? 4 : ctrl ? 5 : 0);
  const shift = unmodified.startsWith("Shift+");
  const key = shift ? unmodified.slice(6) : unmodified;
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

/** Whether the target owns typed text, including in another document. */
export function inTextField(target: EventTarget | null): boolean {
  const field:
    | (EventTarget & {
        localName?: string;
        isContentEditable?: boolean;
        type?: string;
      })
    | null = target;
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
export function ownsActivationKey(target: EventTarget | null): boolean {
  const element: (EventTarget & Partial<Pick<Element, "closest">>) | null =
    target;
  return Boolean(element?.closest?.(ACTIVATION_CONTROLS));
}
