import type { ReactNode } from "react";

import { MockLink } from "@mokly/mokly";

import type { ButtonBrand } from "../../components/brand-image";
import type { ButtonIcon } from "../../components/button";
import { HeldTooltip } from "../../components/button-parts";
import { Button } from "../../entries/forms/button.mockup";

import { PendingName } from "./placeholders";

/** Navigation keeps the registered Button's geometry and source attribution. */
export function Action({
  label,
  instance,
  to,
  tone = "secondary",
  disabled = false,
  busy,
  icon,
  brand,
  chevron,
  size,
  block,
  singleLine,
  whole,
  lead,
  iconOnly,
  largeIcon,
  hasPopup,
  expanded,
  pressed,
  content,
}: {
  label: string;
  /**
   * The whole value, when the label is a shortened form of it. It becomes the
   * control's accessible name, so a reader who cannot hover — which is every
   * reader on the surface where a label is shortened — still reaches it.
   */
  whole?: string;
  /** A muted lead the registered Button draws before the label. */
  lead?: string;
  /**
   * The parts the registered Button draws inside itself in place of the
   * label, its `content` slot. The label stays the control's name.
   */
  content?: ReactNode;
  instance?: string;
  to?: string;
  tone?: "primary" | "secondary" | "quiet" | "danger";
  disabled?: boolean;
  /**
   * The operation this control's write runs, while it runs. The control keeps
   * its place with the busy spinner, `label` is its working word, and a screen
   * reader hears the operation; the form around it inserts nothing.
   */
  busy?: string;
  icon?: ButtonIcon;
  /** A brand's own image before the label, such as the Google "G". */
  brand?: ButtonBrand;
  iconOnly?: boolean;
  /** Draw the icon-only form's glyph at the package's largest icon size. */
  largeIcon?: boolean;
  chevron?: boolean;
  size?: "sm" | "md" | "lg";
  block?: boolean;
  /** Keep a constrained chrome label on one ellipsized line. */
  singleLine?: boolean;
  /** The control opens a menu, which assistive technology announces. */
  hasPopup?: "menu";
  /** Whether the control's menu or panel shows in the drawing. */
  expanded?: boolean;
  /**
   * A toggle that is on, or a control whose opened part shows now: the
   * registered Button announces `aria-pressed`, and without an `icon` it
   * draws a check before the label. Without it, the control reports no
   * pressed state.
   */
  pressed?: boolean;
}) {
  // The registered Button refuses an `undefined` prop value, so each optional
  // prop reaches it only when the caller gave it one.
  const optional = {
    ...(whole === undefined ? {} : { accessibilityLabel: whole }),
    ...(busy === undefined ? {} : { busy: true }),
    ...(icon === undefined ? {} : { icon }),
    ...(brand === undefined ? {} : { brand }),
    ...(iconOnly === undefined ? {} : { iconOnly }),
    ...(largeIcon === undefined ? {} : { largeIcon }),
    ...(pressed === undefined ? {} : { pressed }),
    ...(chevron === undefined ? {} : { chevron }),
    ...(size === undefined ? {} : { size }),
    ...(block === undefined ? {} : { block }),
    ...(singleLine === undefined ? {} : { singleLine }),
    ...(lead === undefined ? {} : { lead }),
    ...(hasPopup === undefined ? {} : { hasPopup }),
    ...(expanded === undefined ? {} : { expanded }),
    ...(content === undefined ? {} : { content }),
  };
  const control = (
    <Button
      moklyInstance={
        instance ??
        label
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
      }
      label={label}
      tone={tone}
      disabled={disabled}
      {...optional}
    />
  );
  // A busy control refuses the press, so it leads nowhere while it works.
  if (busy !== undefined)
    return (
      <>
        {control}
        <PendingName label={busy} hidden />
      </>
    );
  if (!to || disabled) return control;
  const linked = (
    <MockLink asChild to={to}>
      {control}
    </MockLink>
  );
  // A link takes the control itself as its child, so an icon-only control's
  // tooltip holder goes around the link, and the Button draws none.
  return iconOnly ? (
    <span style={{ display: "contents" }} title={whole ?? label}>
      <HeldTooltip.Provider value={true}>{linked}</HeldTooltip.Provider>
    </span>
  ) : (
    linked
  );
}
