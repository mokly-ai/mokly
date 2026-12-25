import type { StatusDotTone } from "@firna/ui/status-dot";
import {
  createSharedUiTheme,
  darkSharedUiTheme,
  defaultSharedUiTheme,
} from "@firna/ui/theme";
import type {
  SharedUiColors,
  SharedUiScheme,
  SharedUiTheme,
} from "@firna/ui/theme";

import { paletteColors } from "./palettes";
import type { DocumentPalette } from "./palettes";
import { tokens } from "./tokens";
import type { NoticeFill } from "./tokens";

/** Every Firna color comes from the selected token surface family. */
export function sharedUiColors(
  scheme: SharedUiScheme,
  palette: DocumentPalette = "default",
): SharedUiColors {
  const color = tokens.color[scheme];
  const roles = paletteColors(scheme, palette);
  return {
    amber: color.warning,
    amberDeep: color.warning,
    amberSoft: color.warningSoft,
    bg: roles.background,
    bg2: roles.surfaceMuted,
    border: roles.border,
    border2: roles.border,
    controlBorder: roles.borderStrong,
    faint: roles.textMuted,
    ink: roles.text,
    ink2: roles.text,
    muted: roles.textMuted,
    onSolid: color.onAccent,
    placeholder: roles.textMuted,
    primary: color.accentSolid,
    primaryBorder: color.accentSoft,
    primaryDeep: color.accent,
    primarySoft: color.accentSoft,
    rose: color.danger,
    roseDeep: color.danger,
    roseSoft: color.dangerSoft,
    soft: roles.surfaceMuted,
    surface: roles.surface,
  };
}

/**
 * Adapt the token source's pixel radii to Firna's numeric geometry: each is
 * parsed as a number, `xl` and `xxl` both come from `xlarge`, and the avatar
 * ratio is `small / xlarge`.
 */
export const sharedUiRadii = {
  avatarRatio:
    parseFloat(tokens.radius.small) / parseFloat(tokens.radius.xlarge),
  sm: parseFloat(tokens.radius.small),
  md: parseFloat(tokens.radius.medium),
  lg: parseFloat(tokens.radius.large),
  xl: parseFloat(tokens.radius.xlarge),
  xxl: parseFloat(tokens.radius.xlarge),
  pill: parseFloat(tokens.radius.pill),
};

/**
 * Control geometry derived from shared radii. The default family takes
 * the chrome radius for a control and the medium radius for a surface, so a
 * control is 8px and a surface 10px, as the radius contract assigns by
 * component class.
 */
const chromeRadii = {
  sm: parseFloat(tokens.radius.small),
  md: parseFloat(tokens.radius.chrome),
  lg: parseFloat(tokens.radius.medium),
};
const paletteRadii: Record<DocumentPalette, Partial<typeof sharedUiRadii>> = {
  default: chromeRadii,
  paper: {},
};

/** A colour at `percent` opacity, as the `rgba()` text that Firna takes. */
function translucent(color: string, percent: number): string {
  return `rgba(${channels(color)?.join(", ")}, ${percent / 100})`;
}

/**
 * What every dialog, panel and sheet lays over the page: the scrim of the
 * Overlay role, which is the Canvas ink at 24% in light and the Canvas
 * background at 60% in dark. The Canvas depth sheet of the drawings mixes the
 * same colours as `--fo-canvas-scrim`.
 */
const scrims: Record<SharedUiScheme, string> = {
  light: translucent(tokens.color.light.text, 24),
  dark: translucent(tokens.color.dark.background, 60),
};

/**
 * The dark scheme extends the dark preset, including package-owned chart
 * roles; a theme built from the light preset with only `scheme` changed is
 * not a dark theme.
 */
function theme(
  scheme: SharedUiScheme,
  palette: DocumentPalette,
): SharedUiTheme {
  const fonts = tokens.font;
  return createSharedUiTheme(
    {
      colors: sharedUiColors(scheme, palette),
      fonts: { sans: fonts.sans, mono: fonts.mono },
      radii: { ...sharedUiRadii, ...paletteRadii[palette] },
      scrim: scrims[scheme],
    },
    scheme === "dark" ? darkSharedUiTheme : defaultSharedUiTheme,
  );
}

/** Default Canvas themes shared by the catalogue and the application. */
export const sharedUiThemes = {
  light: theme("light", "default"),
  dark: theme("dark", "default"),
};

/** One document palette's complete control theme: its colors, type and geometry. */
export function paletteUiTheme(
  scheme: SharedUiScheme,
  palette: DocumentPalette = "default",
): SharedUiTheme {
  return palette === "default"
    ? sharedUiThemes[scheme]
    : theme(scheme, palette);
}

/** Static pages need the package's browser-outline fallback without hydration. */
export function staticUiTheme(
  scheme: SharedUiScheme,
  palette: DocumentPalette = "default",
): SharedUiTheme {
  return createSharedUiTheme(
    { focusIndicator: "outline" },
    paletteUiTheme(scheme, palette),
  );
}

/** The editorial header uses the same control with the shared pill radius. */
export function pillUiTheme(base: SharedUiTheme): SharedUiTheme {
  return createSharedUiTheme({ radii: { md: sharedUiRadii.pill } }, base);
}

/** Primary actions keep their resting solid fill on hover. */
export function primaryActionUiTheme(base: SharedUiTheme): SharedUiTheme {
  return createSharedUiTheme(
    { colors: { primaryDeep: base.colors.primary } },
    base,
  );
}

/** The red, green and blue channels of an opaque `#rrggbb` colour. */
function channels(color: string): number[] | undefined {
  if (!/^#[0-9a-f]{6}$/iu.test(color)) return undefined;
  return [1, 3, 5].map((start) =>
    Number.parseInt(color.slice(start, start + 2), 16),
  );
}

/**
 * `percent` of the opaque `front` over the opaque `back`, mixed in sRGB as
 * `color-mix(in srgb, …)` mixes, with each channel rounded. A colour that is
 * not `#rrggbb` leaves `back` unchanged.
 */
function mixed(front: string, percent: number, back: string): string {
  const over = channels(front);
  const under = channels(back);
  if (over === undefined || under === undefined) return back;
  return (
    "#" +
    over
      .map((value, index) =>
        Math.round(
          (value * percent + (under[index] ?? 0) * (100 - percent)) / 100,
        )
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

/**
 * A quiet Button that fills a frame on the muted surface, such as the
 * publication pill's. The library draws a plain Button's hover and press
 * washes in `soft` and `bg2`, which the mapping binds to that same surface, so
 * they show nothing there. This theme makes them the ink at 5% and at 7% over it: a
 * hover fill of the Folio chrome rule, and a press one step deeper that keeps
 * muted text at 4.5:1. The Button draws no focus indicator, because its frame
 * draws the focus in the frame's own shape. Other colors, fonts and radii stay
 * unchanged.
 */
export function quietOnMutedUiTheme(base: SharedUiTheme): SharedUiTheme {
  const { ink, soft } = base.colors;
  return createSharedUiTheme(
    {
      colors: { soft: mixed(ink, 5, soft), bg2: mixed(ink, 7, soft) },
      focusIndicator: "none",
    },
    base,
  );
}

/** Whether a notice color has a fill of its own, as neutral and an unknown color do not. */
function hasNoticeFill(color: string | undefined): color is NoticeFill {
  return color !== undefined && Object.hasOwn(tokens.color.light.notice, color);
}

/**
 * The theme of a quiet Button on the operator's notice bar. `inverse` is the
 * theme of the scheme that the page does not have, which the neutral bar's
 * inverted ink takes. On a colored bar the glyph takes the bar's ink, and the
 * hover and press washes are that ink at 12% and at 18% over the fill. The
 * focus is the browser's outline, because the library's translucent ring has
 * less than 3:1 on the fills.
 */
export function noticeUiTheme(
  inverse: SharedUiTheme,
  color: string | undefined,
): SharedUiTheme {
  if (!hasNoticeFill(color)) return inverse;
  const { fill, ink } = tokens.color.light.notice[color];
  return createSharedUiTheme(
    {
      colors: {
        ink,
        soft: mixed(ink, 12, fill),
        bg2: mixed(ink, 18, fill),
      },
      focusIndicator: "outline",
    },
    inverse,
  );
}

/**
 * The status tone of a cloud row, dot, badge or state mark, and the Firna
 * tone that colours it. Firna names the positive accent `primary`, which the
 * cloud's status roles call success.
 */
export const statusTones = {
  neutral: "neutral",
  success: "primary",
  warning: "warning",
  danger: "danger",
} as const satisfies Record<string, StatusDotTone>;

/** The status tones a row, dot, badge or state mark may report. */
export type StatusTone = keyof typeof statusTones;
