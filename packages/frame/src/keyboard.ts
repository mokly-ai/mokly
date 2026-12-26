import { closestToTarget, elementMethods, propertyOf } from "./dom_methods.js";
import type { CanvasKeyEvent } from "./frame_adapter.js";
import type { WireVersion } from "./probe/schema.js";

/** The keyboard fields used to match a key name. */
export type ShellKeyStroke = Pick<
  KeyboardEvent,
  "altKey" | "code" | "ctrlKey" | "key" | "metaKey" | "shiftKey"
>;

const CHARACTER_KEYS = "abcdefghijklmnopqrstuvwxyz0123456789/?+=-";
const NAMED_KEYS = ["Escape", "Enter", "Space", "F6"];
const SHIFT_INSENSITIVE = new Set(["/", "?", "+", "=", "-", "Escape"]);
const LATIN_LETTER = /^[a-z]$/u;
const DIGIT = /^[0-9]$/u;
const LETTERS_AND_MARKS = /^[\p{L}\p{M}]+$/u;
const LATIN_SCRIPT = /\p{Script=Latin}/u;

function keyParts(name: string) {
  const mod = name.startsWith("Mod+");
  const ctrl = name.startsWith("Ctrl+");
  const unmodified = name.slice(mod ? 4 : ctrl ? 5 : 0);
  const shift = unmodified.startsWith("Shift+");
  return { mod, ctrl, shift, key: shift ? unmodified.slice(6) : unmodified };
}

declare const canonical: unique symbol;

/** The one spelling that stands for all names of the same key binding. */
export type CanonicalKeyName = string & { readonly [canonical]: true };

function canonicalKeyName(name: unknown): CanonicalKeyName | undefined {
  if (typeof name !== "string") return undefined;
  const { mod, ctrl, shift, key } = keyParts(name);
  if (
    !(key.length === 1 && CHARACTER_KEYS.includes(key)) &&
    !NAMED_KEYS.includes(key)
  )
    return undefined;
  const modifier = mod ? "Mod+" : ctrl ? "Ctrl+" : "";
  return `${modifier}${shift && !SHIFT_INSENSITIVE.has(key) ? "Shift+" : ""}${key}` as CanonicalKeyName;
}

/** The bindings of the valid names in a list, for comparison with each other. */
export function canonicalKeyNames(
  names: readonly string[],
): readonly CanonicalKeyName[] {
  return names.flatMap((name) => canonicalKeyName(name) ?? []);
}

/** Mod and Ctrl overlap on Control, so a host command cannot claim both. */
export function shellKeyCollisionName(name: unknown): string | undefined {
  return canonicalKeyName(name)?.replace(/^Mod\+/u, "Ctrl+");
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
    return (
      event.key.toLowerCase() === key ||
      (LETTERS_AND_MARKS.test(event.key) &&
        !LATIN_SCRIPT.test(event.key) &&
        event.code === `Key${key.toUpperCase()}`)
    );
  return event.key === (key === "Space" ? " " : key);
}

/** An unmodified digit may be typed with Shift, as for the compare modes. */
export function matchesFrameKey(name: string, event: ShellKeyStroke): boolean {
  return matchesShellKey(name, event, event.shiftKey && !DIGIT.test(name));
}

/** The fields shared by a reported key and a keydown in the host. */
export function frameKeyStroke(event: CanvasKeyEvent): ShellKeyStroke {
  return {
    key: event.key,
    code: event.code,
    shiftKey: event.shift,
    ctrlKey: event.mod === "ctrl",
    metaKey: event.mod === "meta",
    altKey: false,
  };
}

/** The names that a frame forwards before a host supplies its key list. */
export const DEFAULT_CANVAS_KEYS = [
  "+",
  "=",
  "-",
  "Shift+0",
  "Shift+1",
  "Escape",
  "/",
  "Mod+k",
] as const;

/** The key list has one place per distinct binding in its wire grammar. */
function canvasKeyCount(version: WireVersion): number {
  const keys = CHARACTER_KEYS.length + NAMED_KEYS.length;
  // A key can have no modifier, Ctrl or Mod. Shift adds a separate
  // binding only for keys whose matching depends on Shift.
  return version >= 10 ? 3 * (2 * keys - SHIFT_INSENSITIVE.size) : 0;
}

/** Validate the complete wire list before replacing the current list. */
export function validCanvasKeyList(
  value: unknown,
  version: WireVersion,
): value is string[] {
  if (
    version < 10 ||
    !Array.isArray(value) ||
    value.length > canvasKeyCount(version)
  )
    return false;
  const seen = new Set<string>();
  for (const name of value) {
    const binding = canonicalKeyName(name);
    if (binding === undefined || seen.has(binding)) return false;
    seen.add(binding);
  }
  return true;
}

/** Keep the first name of each valid binding in a list supplied by a host. */
export function normalizeCanvasKeys(keys: readonly string[]): string[] {
  const seen = new Set<string>();
  return keys.filter((name) => {
    const binding = canonicalKeyName(name);
    if (binding === undefined || seen.has(binding)) return false;
    seen.add(binding);
    return true;
  });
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
        type?: string;
      })
    | null = event.composedPath()[0] ?? event.target;
  if (!field) return false;
  if (propertyOf(field as HTMLElement, "isContentEditable")) return true;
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

/** Whether the key name uses Enter or Space. */
export function isActivationKeyName(name: string): boolean {
  const { key } = keyParts(name);
  return key === "Enter" || key === "Space";
}

/** Whether Enter and Space press the control where the keydown started. */
export function ownsActivationKey(event: KeyEventPath): boolean {
  const path = event.composedPath();
  if (path.length > 0)
    return (path as Node[]).some(
      (node) =>
        propertyOf(node, "nodeType") === 1 &&
        elementMethods(propertyOf(node, "ownerDocument")!).matches.call(
          node,
          ACTIVATION_CONTROLS,
        ),
    );
  return !!closestToTarget(event, ACTIVATION_CONTROLS);
}
