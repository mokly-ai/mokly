/**
 * The drawn key tooltip: the control's name and the caps of a key on the ink
 * fill. `KeyTooltip` draws it alone, as a static depiction places it, and
 * `FloatingTooltip` shows it in the top layer beside its control.
 */

import {
  useLayoutEffect,
  type PointerEvent,
  type Ref,
  type RefObject,
} from "react";

import { KeyCap, type KeyPlatform } from "../key-cap/key-cap.js";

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
  keyOff = false,
  label,
  onPointerLeave,
  placement = "anchored",
  platform,
  ref,
  side,
}: {
  /** The key name whose caps follow the name; without it, the name alone. */
  keyName?: string | undefined;
  /** Whether the key does not act now, which dims its caps. */
  keyOff?: boolean | undefined;
  label: string;
  /** Hears the pointer leave a floating tooltip. */
  onPointerLeave?: ((event: PointerEvent) => void) | undefined;
  placement?: "anchored" | "floating";
  platform: KeyPlatform;
  ref?: Ref<HTMLSpanElement> | undefined;
  side: KeyTooltipSide;
}) {
  return (
    <span
      aria-hidden="true"
      className="mbk-key-tip mbk-reset"
      data-key-off={keyOff ? "" : undefined}
      data-placement={placement}
      data-side={side}
      onPointerLeave={onPointerLeave}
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

/**
 * A shown tooltip in the top layer, so no scrolling or clipping box of its
 * control cuts it, at the control's centre and inside the window. It moves
 * below a control that leaves no room above it.
 */
export function FloatingTooltip({
  anchor,
  keyName,
  keyOff,
  label,
  onPointerLeave,
  platform,
  side,
  tip,
}: {
  anchor: Element;
  keyName: string | undefined;
  keyOff: boolean;
  label: string;
  onPointerLeave(event: PointerEvent): void;
  platform: KeyPlatform;
  side: KeyTooltipSide;
  tip: RefObject<HTMLSpanElement | null>;
}) {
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
  }, [anchor, side, tip]);
  return (
    <KeyTooltip
      keyName={keyName}
      keyOff={keyOff}
      label={label}
      onPointerLeave={onPointerLeave}
      placement="floating"
      platform={platform}
      ref={tip}
      side={side}
    />
  );
}
