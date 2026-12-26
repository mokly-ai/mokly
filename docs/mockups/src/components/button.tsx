import { Button, buttonHeight } from "@firna/ui/button";
import { Label } from "@firna/ui/typography";

import { agentIcons } from "../screens/product/agent-icons";
import { commentIcons } from "../screens/product/comment-icons";
import { Icon, icons } from "../screens/product/icons";

import { BrandImage, buttonBrands } from "./brand-image";
import { LeadLabel, TooltipHolder } from "./button-parts";
import { componentInput, componentMetadata } from "./metadata";
import { staticNoop } from "./static-controls";

/**
 * Serializable glyph names an action may carry before its label, or instead
 * of it: product icons, and the agents panel's and the comments' own glyphs.
 */
export const buttonIcons = [
  "github",
  "start",
  "retry",
  "external",
  "signOut",
  "history",
  "settings",
  "close",
  "send",
  "stop",
  "attach",
  "comment",
  "pick",
  "resolve",
  "back",
] as const;

/** Every glyph a Button can draw, by its serializable name. */
const buttonGlyphs = { ...icons, ...agentIcons, ...commentIcons } as const;

/** The glyph vocabulary an action is allowed to draw. */
export type ButtonIcon = (typeof buttonIcons)[number];

/**
 * The smallest box a control draws on a touch viewport, in px. The placeholder
 * of a control reads it too, so a control and its placeholder share one box.
 */
export const touchTarget = 44;

export const buttonInput = componentInput({
  ...componentMetadata(
    "Button",
    "Actions with a clear priority and visible focus.",
  ),
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["label", "tone"],
    properties: {
      label: { type: "string" },
      tone: { enum: ["primary", "secondary", "quiet", "danger"] },
      disabled: { type: "boolean" },
      /**
       * The control's write is running: the package draws its spinner in the
       * leading slot, sets `aria-busy` and refuses the press, and the control
       * keeps focus. Its label is then its working word.
       */
      busy: { type: "boolean" },
      arrow: { type: "boolean" },
      chevron: { type: "boolean" },
      block: { type: "boolean" },
      singleLine: { type: "boolean" },
      size: { enum: ["sm", "md", "lg"] },
      icon: { enum: buttonIcons },
      /**
       * A brand's own image before the label, in the brand's fixed colours,
       * such as the Google "G". It takes the place of the icon, and a busy
       * Button draws its spinner there instead.
       */
      brand: { enum: buttonBrands },
      accessibilityLabel: { type: "string" },
      /**
       * A muted lead the Button draws before its label, with a slash between
       * them, such as a workspace before its project. It takes the place of
       * the leading icon and the arrow; a busy Button draws its working word
       * alone. Without an `accessibilityLabel`, the accessible name is the
       * lead, the slash and the label.
       */
      lead: { type: "string" },
      /**
       * Draw the icon alone in a square box, with the label as the accessible
       * name, unless an `accessibilityLabel` gives one, and that name as the
       * tooltip. It needs an `icon`; without one the Button draws its label.
       * It takes the place of the lead, the arrow and the chevron.
       */
      iconOnly: { type: "boolean" },
      /**
       * Draw the icon-only form's glyph at the package's largest icon size,
       * in the square box of the Button's own size, such as History's clock.
       */
      largeIcon: { type: "boolean" },
      /**
       * The Button opens a menu, which assistive technology announces before
       * a press, through `aria-haspopup`.
       */
      hasPopup: { enum: ["menu"] },
      /**
       * Whether the menu or the panel that the Button opens shows, as
       * `aria-expanded`.
       */
      expanded: { type: "boolean" },
      /**
       * The control is a toggle that is on, such as the offered value that
       * its field holds, or a control that shows something while it is on,
       * such as the tab that it opens: the package Button announces
       * `aria-pressed`, and a check before the label shows it, the mark a
       * chosen option carries. A given `icon` takes the check's place.
       * Without it, the Button reports no pressed state.
       */
      pressed: { type: "boolean" },
    },
  },
  props: { label: "Get started", tone: "primary" },
  /**
   * `content`: parts the Button draws inside itself in place of its label,
   * such as a reference in mono beside its state, through the package
   * Button's own content. The label stays the Button's name, unless an
   * `accessibilityLabel` gives one. It takes the place of the lead, the icon,
   * the arrow and the chevron, which the parts draw when they need them; the
   * icon-only form and a busy Button's working word take its place. It holds
   * no interactive node.
   */
  slots: ["content"],
  controls: {
    label: { kind: "text", label: "Label" },
    tone: {
      kind: "select",
      options: [
        { label: "Primary", value: "primary" },
        { label: "Secondary", value: "secondary" },
        { label: "Quiet", value: "quiet" },
        { label: "Danger", value: "danger" },
      ],
    },
    disabled: { kind: "boolean" },
    busy: { kind: "boolean" },
    arrow: { kind: "boolean" },
    chevron: { kind: "boolean" },
    block: { kind: "boolean" },
    singleLine: { kind: "boolean" },
    size: {
      kind: "select",
      options: [
        { label: "Compact", value: "sm" },
        { label: "Medium", value: "md" },
        { label: "Large", value: "lg" },
      ],
    },
    icon: {
      kind: "select",
      options: buttonIcons.map((value) => ({ label: value, value })),
    },
    brand: {
      kind: "select",
      options: buttonBrands.map((value) => ({ label: value, value })),
    },
    lead: { kind: "text", label: "Lead" },
    iconOnly: { kind: "boolean" },
    largeIcon: { kind: "boolean" },
    pressed: { kind: "boolean" },
  },
  render: (
    {
      label,
      tone,
      disabled,
      busy,
      arrow,
      chevron,
      block,
      singleLine,
      size = "lg",
      icon,
      brand,
      accessibilityLabel,
      lead,
      iconOnly,
      largeIcon,
      hasPopup,
      expanded,
      pressed,
      content,
    },
    { viewport },
  ) => {
    // The icon alone, named by the label, or by the caller's whole name.
    const glyph = iconOnly === true && icon !== undefined;
    const name = accessibilityLabel ?? label;
    const minTarget = viewport === "mobile" ? touchTarget : undefined;
    // The largest size draws the large glyph, in the box of the Button's own.
    const large = glyph && largeIcon === true;
    // The caller's parts, unless the icon alone or a working word is drawn.
    const parts = glyph || busy || content == null ? undefined : content;
    const button = (
      <Button
        accessibilityLabel={
          glyph || parts !== undefined
            ? name
            : (accessibilityLabel ??
              (lead === undefined ? undefined : lead + " / " + label))
        }
        content={
          parts ??
          (glyph || lead === undefined || busy ? undefined : (
            <LeadLabel
              lead={lead}
              label={label}
              tone={tone}
              size={size}
              chevron={chevron === true}
            />
          ))
        }
        tone={tone === "quiet" ? "plain" : tone}
        size={large ? "lg" : size}
        boxSize={
          large ? Math.max(buttonHeight(size), minTarget ?? 0) : undefined
        }
        block={block}
        numberOfLines={singleLine ? 1 : undefined}
        icon={icon ? buttonGlyphs[icon] : pressed ? icons.check : undefined}
        iconNode={
          brand === undefined || glyph ? undefined : (
            <BrandImage brand={brand} />
          )
        }
        shape={glyph ? "square" : undefined}
        minTouchTarget={minTarget}
        hitSlop={viewport === "mobile" ? undefined : 8}
        disabled={disabled}
        busy={busy}
        hasPopup={hasPopup}
        expanded={expanded}
        pressed={pressed}
        onPress={staticNoop}
        testID={"firna-button-" + tone}
        trailing={
          glyph ? undefined : arrow ? (
            <Label
              color={
                tone === "primary" || tone === "danger" ? "inverse" : "default"
              }
            >
              →
            </Label>
          ) : chevron ? (
            <Icon name="switcher" size={14} />
          ) : undefined
        }
      >
        {glyph ? undefined : label}
      </Button>
    );
    return iconOnly === undefined ? (
      button
    ) : (
      <TooltipHolder title={glyph ? name : undefined}>{button}</TooltipHolder>
    );
  },
  variants: [
    {
      slug: "danger",
      title: "Danger",
      props: { label: "Delete project", tone: "danger" },
    },
    {
      slug: "primary",
      title: "Primary",
      props: { label: "Get started", tone: "primary" },
    },
    {
      slug: "secondary",
      title: "Secondary",
      props: { label: "Read the docs", tone: "secondary" },
    },
    {
      slug: "quiet",
      title: "Quiet",
      props: { label: "View screen", tone: "quiet" },
    },
    {
      slug: "disabled",
      title: "Disabled",
      props: { label: "Continue", tone: "primary", disabled: true },
    },
  ],
});
