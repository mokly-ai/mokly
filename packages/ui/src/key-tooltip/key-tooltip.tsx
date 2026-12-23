/**
 * The key tooltip of a control: the control's name and the caps of its first
 * key that acts on the ink fill, above or below the control. It shows while a
 * fine pointer hovers the control or the tooltip and while the control has
 * keyboard focus, at most one in each document, and Escape hides it wherever
 * focus is. Assistive technology skips it, because the control names its keys
 * that act in `aria-keyshortcuts`. `useKeyTooltip` gives a control the
 * handlers, the attribute value and the tooltip; `KeyTooltip` draws the
 * tooltip alone, as a static depiction places it.
 */

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

import {
  actingKeys,
  ariaKeyShortcuts,
  type KeyPlatform,
} from "../key-cap/key-cap.js";

import { claimKeyTooltip, releaseKeyTooltip } from "./key-tooltip-owner.js";
import { FloatingTooltip, type KeyTooltipSide } from "./key-tooltip-view.js";

export { hideKeyTooltips } from "./key-tooltip-owner.js";
export { KeyTooltip, type KeyTooltipSide } from "./key-tooltip-view.js";

/**
 * The keys of a component's controls, as its host binds them: the key names
 * of each control, the platform whose caps the tooltips draw, and whether
 * single-key shortcuts are on.
 */
export interface KeyHints<Control extends string> {
  /** The key names of each control, such as `["n"]`; the first that acts shows. */
  keys: Partial<Record<Control, readonly string[]>>;
  platform: KeyPlatform;
  /**
   * Whether single-key shortcuts are on. While they are off, a control's
   * single-character keys do not act, so its hint names only its other keys.
   */
  singleKeys: boolean;
}

/** Whether focus came from the keyboard, as `:focus-visible` says. */
function keyboardFocus(target: Element): boolean {
  try {
    return target.matches(":focus-visible");
  } catch {
    return true;
  }
}

/** The pointers that hover: a mouse, a trackpad and a pen, but not a touch. */
const FINE_POINTERS = new Set(["mouse", "pen"]);

/** Whether an event's other target lies in an element, such as a tooltip. */
function inside(
  element: Element | null | undefined,
  target: EventTarget | null,
): boolean {
  return element != null && target instanceof Node && element.contains(target);
}

/** The handlers that a control, or the element around it, takes. */
export interface KeyTooltipAnchor {
  onBlur(event: FocusEvent): void;
  onFocus(event: FocusEvent): void;
  onPointerDown(): void;
  onPointerEnter(event: PointerEvent): void;
  onPointerLeave(event: PointerEvent): void;
}

/**
 * Show a shown tooltip alone in its document, and hide it on an Escape
 * anywhere in that document. The listener cancels nothing, so the Escape
 * still reaches the key sheet and the shell.
 */
function useShownTooltip(
  anchor: Element | undefined,
  shown: boolean,
  hide: () => void,
): void {
  useLayoutEffect(() => {
    if (!shown || anchor === undefined) return;
    const document = anchor.ownerDocument;
    claimKeyTooltip(document, hide);
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("keydown", escape, true);
      releaseKeyTooltip(document, hide);
    };
  }, [anchor, hide, shown]);
}

/**
 * A control's key tooltip, from the hints of its part. A control with keys
 * shows its name and its first key that acts, or its first key dimmed when
 * none acts; one without keys shows its name only when it shows no text of
 * its own, as an icon button does. The pointer can move onto the tooltip.
 * Escape and a press hide it.
 */
export function useKeyTooltip<Control extends string>({
  control,
  keyHints,
  label,
  named = false,
  side = "above",
}: {
  /** The control whose keys `keyHints` gives. */
  control: Control;
  /** The keys of the part, with the platform and the off switch's state. */
  keyHints: KeyHints<Control> | undefined;
  /** The control's name. */
  label: string;
  /** Whether the control's own text names it. */
  named?: boolean;
  side?: KeyTooltipSide;
}): {
  anchor: KeyTooltipAnchor;
  keyShortcuts: string | undefined;
  tooltip: ReactNode;
} {
  const [anchor, setAnchor] = useState<Element>();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const tip = useRef<HTMLSpanElement>(null);
  const platform = keyHints?.platform ?? "apple";
  const singleKeys = keyHints?.singleKeys ?? true;
  const keys = keyHints?.keys[control];
  const acting = keys === undefined ? [] : actingKeys(keys, singleKeys);
  const keyName = acting[0] ?? keys?.[0];
  const hint = keyName !== undefined || !named;
  const shown = hint && anchor !== undefined && (hovered || focused);
  const hide = useCallback(() => {
    setHovered(false);
    setFocused(false);
  }, []);
  useShownTooltip(anchor, shown, hide);
  const handlers: KeyTooltipAnchor = {
    onBlur: () => setFocused(false),
    onFocus: (event) => {
      if (!keyboardFocus(event.target)) return;
      setAnchor(event.currentTarget);
      setFocused(true);
    },
    onPointerDown: hide,
    onPointerEnter: (event) => {
      if (!FINE_POINTERS.has(event.pointerType)) return;
      setAnchor(event.currentTarget);
      setHovered(true);
    },
    onPointerLeave: (event) => {
      if (!inside(tip.current, event.relatedTarget)) setHovered(false);
    },
  };
  return {
    anchor: handlers,
    keyShortcuts:
      keys === undefined
        ? undefined
        : ariaKeyShortcuts(keys, platform, singleKeys),
    tooltip: shown ? (
      <FloatingTooltip
        anchor={anchor}
        keyName={keyName}
        keyOff={acting.length === 0 && keyName !== undefined}
        label={label}
        onPointerLeave={(event) => {
          if (!inside(anchor, event.relatedTarget)) setHovered(false);
        }}
        platform={platform}
        side={side}
        tip={tip}
      />
    ) : null,
  };
}
