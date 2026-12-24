import { Button, buttonHeight } from "@firna/ui/button";
import { SharedUiThemeProvider, useSharedUiTheme } from "@firna/ui/theme";
import { Label } from "@firna/ui/typography";
import { primaryActionUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { useRouter } from "expo-router";
import { useCallback, useMemo } from "react";
import type { ComponentProps, ReactNode } from "react";

import { useCompact } from "../layout/viewport";
import { follow } from "../navigation/follow";
import type { Write } from "../settings/write";

import { primaryHoverLift } from "./action-hover";
import { LeadLabel } from "./action-label";
import { agentIcons } from "./agent-icons";
import { BrandImage } from "./brand-image";
import type { ActionBrand } from "./brand-image";
import { commentIcons } from "./comment-icons";
import { Icon, icons } from "./icons";
import type { IconName } from "./icons";
import { PendingName } from "./pending-name";

/**
 * The glyphs an action may carry before its label, or instead of it: product
 * icons, and the Agent tab's and the comments' own glyphs, as the catalogue's
 * Button draws them.
 */
export type ActionIcon =
  | Extract<
      IconName,
      | "github"
      | "start"
      | "retry"
      | "external"
      | "signOut"
      | "history"
      | "settings"
      | "close"
      | "back"
    >
  | keyof typeof agentIcons
  | keyof typeof commentIcons;

/** Every glyph an action can draw, by its name. */
const actionGlyphs = { ...icons, ...agentIcons, ...commentIcons } as const;

/** One tone vocabulary covers every surface, as the control contract requires. */
export type ActionTone = "primary" | "secondary" | "quiet" | "danger";

/**
 * The smallest box an action draws on a compact surface, in px. A control's
 * placeholder reads it too, so the control and its placeholder share one box.
 */
export const touchTarget = 44;

/**
 * What a control announces, named by the package that renders it.
 *
 * `Button` destructures a fixed prop list and spreads nothing, so a DOM-style
 * spelling — `aria-label`, `aria-expanded` — is accepted by TypeScript as an
 * excess prop on a JSX element and then silently dropped before it reaches the
 * page. Taking these fields from the package's own props means a wrong name is
 * a compile error rather than a control that quietly announces nothing, and
 * every future member of the family is covered by the same line. `buttonRef`
 * rides along for a control that has to take focus when it appears.
 */
export type ActionSemantics = Pick<
  ComponentProps<typeof Button>,
  "accessibilityLabel" | "buttonRef" | "expanded" | "hasPopup" | "pressed"
>;

/**
 * The write a control sends, and the operation that the write runs, as a
 * screen reader hears it: "Creating workspace". The control takes its write's
 * refusal from the write, together with the write's wait. At rest it refuses a
 * press while the write has nothing to send. While the write works, the
 * control is its Write in progress: it keeps its place and its focus, the
 * package draws its spinner and refuses the press, and the operation is
 * announced once beside it. Its label is then its working word, which the
 * write's own label gives. A control that sends no write takes neither.
 */
type ActionWrite =
  | { write?: undefined; operation?: undefined }
  | { write: Pick<Write, "working" | "sendable">; operation: string };

export type ActionProps = ActionSemantics &
  ActionWrite & {
    label: string;
    /**
     * A muted lead before the label, with a slash between them, such as a
     * workspace before its project. It takes the place of the leading icon
     * and the arrow. While the control's write works, it draws its working
     * word alone.
     */
    lead?: string;
    /**
     * Parts the Button draws inside itself in place of its label, through the
     * package Button's own content, such as a reference in mono beside its
     * state. The label stays the control's name, unless an
     * `accessibilityLabel` gives one. It takes the place of the lead, the
     * icon, the arrow and the chevron, which the parts draw when they need
     * them; the icon-only form and a working word take its place. It holds no
     * interactive node.
     */
    content?: ReactNode;
    icon?: ActionIcon;
    /** A brand's own image in place of the icon, such as the Google "G". */
    brand?: ActionBrand;
    /**
     * Draw the icon alone in a square box, with the label as the accessible
     * name, unless an `accessibilityLabel` gives one, and that name as the
     * tooltip. It needs an `icon`; without one the control draws its label.
     * It takes the place of the lead, the arrow and the chevron. A control
     * that switches between the two drawings keeps the prop set, `false` for
     * the labelled one, so it stays mounted and keeps its focus.
     */
    iconOnly?: boolean;
    /**
     * Draw the icon-only form's glyph at the package's largest icon size, in
     * the square box of the control's own size, such as History's clock.
     */
    largeIcon?: boolean;
    /**
     * Whether an element around the control shows its tooltip, such as a key
     * tooltip, so the icon-only form draws none of its own.
     */
    heldTooltip?: boolean;
    arrow?: boolean;
    tone?: ActionTone;
    size?: "sm" | "md" | "lg";
    block?: boolean;
    /**
     * Whether the control refuses a press while it is at rest, for a reason
     * other than its own write, such as a permission the reader lacks. Its
     * write's own refusal comes with `write`. A busy control stays enabled, so
     * it keeps its focus, and refuses the press because it is busy.
     */
    disabled?: boolean;
    chevron?: boolean;
    /**
     * Where a press goes when the action has no `onPress`: an application
     * route, pushed through the router, or an address outside the application
     * — another site, or another program's scheme — opened in this tab.
     */
    href?: string;
    onPress?: () => void;
    testID?: string;
    /** Keep a constrained chrome label on one ellipsized line. */
    singleLine?: boolean;
  };

/**
 * Every action in the product is the package Button through one mapping:
 * emphasis chooses the size, the viewport chooses the target, and a
 * destination is followed on press rather than drawn as a second kind of
 * control. The Button renders no anchor, so an address outside the
 * application is still this one control: pressing it opens the address in
 * this tab. A primary action sits in its scoped theme, whose boundary draws
 * no box, so its hover keeps the resting fill and the lift above stands in
 * for a darker one. A control with a lead draws it through the Button's own
 * content, and without an `accessibilityLabel` it is named by the lead, the
 * slash and the label. A control with content draws its parts the same way,
 * named by its label. An icon-only control draws the package Button's own
 * square icon box, and the element around it carries its tooltip.
 */
export function Action({
  label,
  lead,
  content,
  tone = "secondary",
  size = "lg",
  block,
  disabled,
  icon,
  brand,
  iconOnly,
  largeIcon,
  heldTooltip,
  chevron,
  arrow,
  href,
  onPress,
  testID,
  singleLine,
  write,
  operation,
  ...semantics
}: ActionProps) {
  const router = useRouter();
  const compact = useCompact();
  const theme = useSharedUiTheme();
  const primaryTheme = useMemo(() => primaryActionUiTheme(theme), [theme]);
  const press = useCallback(() => {
    if (onPress) {
      onPress();
      return;
    }
    if (href) follow(href, router);
  }, [onPress, href, router]);
  // The operation, while the write this control sends is working.
  const running = write?.working === true ? operation : undefined;
  // At rest, the control refuses a press for its own reason or while its
  // write has nothing to send. While the write works, `busy` refuses it.
  const refused = disabled === true || write?.sendable === false;
  // The icon alone, named by the label, or by the caller's whole name.
  const glyph = iconOnly === true && icon !== undefined;
  const name = semantics.accessibilityLabel ?? label;
  // A compact surface clears the 44px touch target.
  const minTarget = compact ? touchTarget : undefined;
  // The largest size draws the large glyph, in the box of the control's own.
  const large = glyph && largeIcon === true;
  // The caller's parts, unless the icon alone or a working word is drawn.
  const parts =
    glyph || running !== undefined || content == null ? undefined : content;
  const button = (
    <Button
      tone={tone === "quiet" ? "plain" : tone}
      size={large ? "lg" : size}
      boxSize={large ? Math.max(buttonHeight(size), minTarget ?? 0) : undefined}
      block={block}
      disabled={running === undefined && refused}
      busy={running !== undefined}
      // A pressed toggle with no glyph of its own draws the check before its
      // label, the mark a chosen option carries in an open list.
      icon={
        icon ? actionGlyphs[icon] : semantics.pressed ? icons.check : undefined
      }
      iconNode={brand === undefined ? undefined : <BrandImage brand={brand} />}
      shape={glyph ? "square" : undefined}
      // A compact surface clears the 44px touch target; a pointer surface
      // keeps the control's own scale and widens the hit area instead.
      minTouchTarget={minTarget}
      hitSlop={compact ? undefined : 8}
      onPress={press}
      testID={testID}
      numberOfLines={singleLine ? 1 : undefined}
      style={tone === "primary" ? primaryHoverLift : undefined}
      {...semantics}
      accessibilityLabel={
        glyph || parts !== undefined
          ? name
          : (semantics.accessibilityLabel ??
            (lead === undefined ? undefined : lead + " / " + label))
      }
      content={
        parts ??
        (glyph || lead === undefined || running !== undefined ? undefined : (
          <LeadLabel
            lead={lead}
            label={label}
            tone={tone}
            size={size}
            chevron={chevron === true}
          />
        ))
      }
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
  const themed =
    tone === "primary" ? (
      <SharedUiThemeProvider theme={primaryTheme}>
        {button}
      </SharedUiThemeProvider>
    ) : (
      button
    );
  return (
    <>
      {/* The tooltip's holder takes no box. It stays while the prop is set,
          so a change between the two drawings keeps the control mounted. */}
      {iconOnly === undefined || heldTooltip === true ? (
        themed
      ) : (
        <span style={{ display: "contents" }} title={glyph ? name : undefined}>
          {themed}
        </span>
      )}
      {/* The status is out of the layout, so the form around the control
          inserts nothing while the write works, and the control keeps its
          place in the tree, so it keeps its focus. */}
      {running !== undefined && <PendingName label={running} hidden />}
    </>
  );
}
