/**
 * The key tooltip of a control: the control's name and the caps of its first
 * key on the ink fill, above or below the control. It shows while a fine
 * pointer hovers the control and while the control has keyboard focus.
 * Assistive technology skips it, because the control names its keys in
 * `aria-keyshortcuts`. `useKeyTooltip` gives a control the handlers, the
 * attribute value and the tooltip; `KeyTooltip` draws the tooltip alone, as a
 * static depiction places it.
 */

import {
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from "react";

import {
  ariaKeyShortcuts,
  KeyCap,
  type KeyPlatform,
} from "../key-cap/key-cap.js";

/**
 * The keys of a component's controls, as its host binds them: the key names
 * of each control, the platform whose caps the tooltips draw, and whether
 * single-key shortcuts are on.
 */
export interface KeyHints<Control extends string> {
  /** The key names of each control, such as `["n"]`; the first shows. */
  keys: Partial<Record<Control, readonly string[]>>;
  platform: KeyPlatform;
  /** Whether single-key shortcuts are on; off dims a drawn single key. */
  singleKeys: boolean;
}

/** The side of its control on which a tooltip stands. */
export type KeyTooltipSide = "above" | "below";

/** The gap between a tooltip and its control, and the window's edge. */
const GAP = 8;

/**
 * The tooltip itself. `placement` `anchored` centres it above or below the
 * control that holds it, which a static depiction positions; `floating`
 * leaves its place to `useKeyTooltip`.
 */
export function KeyTooltip({
  keyName,
  label,
  placement = "anchored",
  platform,
  ref,
  side,
}: {
  /** The key name whose caps follow the name; without it, the name alone. */
  keyName?: string | undefined;
  label: string;
  placement?: "anchored" | "floating";
  platform: KeyPlatform;
  ref?: Ref<HTMLSpanElement> | undefined;
  side: KeyTooltipSide;
}) {
  return (
    <span
      aria-hidden="true"
      className="mbk-key-tip mbk-reset"
      data-placement={placement}
      data-side={side}
      popover={placement === "floating" ? "manual" : undefined}
      ref={ref}
    >
      {label}
      {keyName === undefined ? null : (
        <KeyCap name={keyName} platform={platform} />
      )}
    </span>
  );
}

/** Whether focus came from the keyboard, as `:focus-visible` says. */
function keyboardFocus(target: Element): boolean {
  try {
    return target.matches(":focus-visible");
  } catch {
    return true;
  }
}

/**
 * A shown tooltip in the top layer, so no scrolling or clipping box of its
 * control cuts it, at the control's centre and inside the window. It moves
 * below a control that leaves no room above it.
 */
function FloatingTooltip({
  anchor,
  keyName,
  label,
  platform,
  side,
}: {
  anchor: Element;
  keyName: string | undefined;
  label: string;
  platform: KeyPlatform;
  side: KeyTooltipSide;
}) {
  const tip = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const element = tip.current;
    if (!element) return;
    try {
      element.showPopover();
    } catch {
      // A browser without popovers draws it fixed in place.
    }
    const control = anchor.getBoundingClientRect();
    const own = element.getBoundingClientRect();
    const view = element.ownerDocument.documentElement;
    const above = control.top - GAP - own.height;
    const top = side === "above" && above >= GAP ? above : control.bottom + GAP;
    const centred = control.left + control.width / 2 - own.width / 2;
    const left = Math.max(
      GAP,
      Math.min(centred, view.clientWidth - own.width - GAP),
    );
    element.style.left = `${Math.round(left)}px`;
    element.style.top = `${Math.round(top)}px`;
  }, [anchor, side]);
  return (
    <KeyTooltip
      keyName={keyName}
      label={label}
      placement="floating"
      platform={platform}
      ref={tip}
      side={side}
    />
  );
}

/** The handlers that a control, or the element around it, takes. */
export interface KeyTooltipAnchor {
  onBlur(event: FocusEvent): void;
  onFocus(event: FocusEvent): void;
  onKeyDown(event: KeyboardEvent): void;
  onPointerDown(): void;
  onPointerEnter(event: PointerEvent): void;
  onPointerLeave(): void;
}

/**
 * A control's key tooltip. A control with keys shows its name and its
 * first key; one without keys shows its name only when it shows no text of
 * its own, as an icon button does. Escape and a press hide it.
 */
export function useKeyTooltip({
  keys,
  label,
  named = false,
  platform = "apple",
  side = "above",
}: {
  /** The control's key names; the first shows its caps. */
  keys?: readonly string[] | undefined;
  /** The control's name. */
  label: string;
  /** Whether the control's own text names it. */
  named?: boolean;
  platform?: KeyPlatform | undefined;
  side?: KeyTooltipSide;
}): {
  anchor: KeyTooltipAnchor;
  keyShortcuts: string | undefined;
  tooltip: ReactNode;
} {
  const [anchor, setAnchor] = useState<Element>();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const keyName = keys?.[0];
  const hint = keyName !== undefined || !named;
  const shown = hint && anchor !== undefined && (hovered || focused);
  const handlers: KeyTooltipAnchor = {
    onBlur: () => setFocused(false),
    onFocus: (event) => {
      if (!keyboardFocus(event.target)) return;
      setAnchor(event.currentTarget);
      setFocused(true);
    },
    onKeyDown: (event) => {
      if (event.key !== "Escape") return;
      setHovered(false);
      setFocused(false);
    },
    onPointerDown: () => {
      setHovered(false);
      setFocused(false);
    },
    onPointerEnter: (event) => {
      if (event.pointerType !== "mouse") return;
      setAnchor(event.currentTarget);
      setHovered(true);
    },
    onPointerLeave: () => setHovered(false),
  };
  return {
    anchor: handlers,
    keyShortcuts:
      keys === undefined ? undefined : ariaKeyShortcuts(keys, platform),
    tooltip: shown ? (
      <FloatingTooltip
        anchor={anchor}
        keyName={keyName}
        label={label}
        platform={platform}
        side={side}
      />
    ) : null,
  };
}
