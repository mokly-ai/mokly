/**
 * One control of the people in the bar: the button that a person's avatar,
 * the count of the rest, or the compact face draws, and the popover of the
 * menu that it opened, which stands under it with its end edge on the
 * control's end edge.
 */

import type { CSSProperties, ReactNode, Ref } from "react";

export function StackControl({
  children,
  containerRef,
  disabled,
  expanded,
  followed = false,
  hasPopup,
  kind,
  label,
  menu,
  onPress,
  ref,
  style,
  title,
}: {
  /** What the button draws: an avatar, the count, or the compact face. */
  children: ReactNode;
  /** Receives the control and its popover together for focus restoration. */
  containerRef?: Ref<HTMLSpanElement> | undefined;
  disabled: boolean;
  /** Whether the control's menu is open, as a popover or in a sheet. */
  expanded: boolean;
  /** Whether the control stands for the person whom the reader follows. */
  followed?: boolean | undefined;
  hasPopup: "dialog" | "menu";
  kind: "compact" | "others" | "person";
  /** The control's name: the person and their place, or the count's words. */
  label: string;
  /** The open popover, if the control opened one. */
  menu?: ReactNode;
  onPress(): void;
  /** Receives the button, which takes focus back when its menu closes. */
  ref?: Ref<HTMLButtonElement> | undefined;
  /** The person's colour, which a followed control's ring reads. */
  style?: CSSProperties | undefined;
  title: string;
}) {
  return (
    <span
      className="mbk-avatar-stack-control mbk-reset"
      data-followed={followed ? "" : undefined}
      data-kind={kind}
      ref={containerRef}
      style={style}
    >
      <button
        aria-expanded={expanded}
        aria-haspopup={hasPopup}
        aria-label={label}
        className="mbk-avatar-stack-button mbk-reset"
        disabled={disabled}
        onClick={onPress}
        ref={ref}
        title={title}
        type="button"
      >
        {children}
      </button>
      {menu === undefined ? null : (
        <span className="mbk-avatar-stack-popover mbk-reset">{menu}</span>
      )}
    </span>
  );
}
