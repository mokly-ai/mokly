# Tokens Package

`@mokly-cloud/tokens` owns Mokly Cloud's typed visual tokens, surface families,
CSS custom properties and `@firna/ui` control themes. The catalogue, application
and static site import this private npm workspace package. Canvas is the default
family. Its shared colors and sans and mono font stacks come from
`@mokly/ui/palette`, with no copied values. The focus color is the Canvas accent
ink, `signalDeep`. The package owns the status, notice, paper, art and window colors,
the display serif, and the other token tables.

The contract is [Design tokens](../../docs/protocol/cloud/design-tokens.md)
with its [color tables](../../docs/protocol/cloud/design-tokens-color.md).

## Responsibilities

- Hold the typed tokens for both schemes, type, space, radii, shadows, layout
  and motion.
- Bind semantic surface, text and line roles to the default Canvas family or
  the paper family of Design components.
- Emit every `--mk-*` property on the document root, or the caller's selector,
  with the paper scope rule.
- Derive live, static, primary-action, header-pill, muted-surface and notice control themes from the same tokens.
- Map each status tone to its Firna tone in one place, `statusTones`, so every dot and badge of the app and the mockups takes one colour per state.

The package ships no stylesheet. The styles under `docs/mockups/styles` use
its properties. Each surface loads its own self-hosted Geist and Geist Mono.
No consumer copies a value, and no stylesheet declares a token.

## What This Package Does

| Entry point                           | Owns                                                               |
| ------------------------------------- | ------------------------------------------------------------------ |
| `@mokly-cloud/tokens/tokens`          | `tokens`, `TokenColorScheme` and `TokenViewport`                   |
| `@mokly-cloud/tokens/palettes`        | `DocumentPalette`, `documentPalettes`, `paletteColors`             |
| `@mokly-cloud/tokens/token-css`       | `cssVariables`, `tokenCss`, `responsiveTokenCss`                   |
| `@mokly-cloud/tokens/shared-ui-theme` | Firna mapping and theme variants, including `primaryActionUiTheme` |

`DocumentPalette` is `"default" | "paper"`. `paletteColors(scheme, palette?)`
returns the surface, text and line roles. Omitting the family selects Canvas.
`documentPalettes.paper` names the `paper-scope` class. This scope changes only
the surface, text and line roles. Accent, status, focus and font tokens stay
shared. `font.display` stays `Georgia, "Times New Roman", serif`.

`tokenCss(scheme, viewport)` emits every token on `:root` and bakes one
viewport's type ramp. `responsiveTokenCss(scheme, selector?)` emits the same
tokens with the desktop ramp, then the mobile ramp below the shared breakpoint.
Both emit `.paper-scope`. The scoped responsive output qualifies that rule
with the caller's selector. Running app code omits the selector. The static
site supplies one to compose system and explicit light/dark rules.

### Control Theme Mapping

`sharedUiColors(scheme, palette?)` supplies every Firna color role from the
scheme's token table. The default family uses this mapping. The paper family
rebinds the semantic surface, text and line roles before the same mapping.

| SharedUiColors keys            | Token source   |
| ------------------------------ | -------------- |
| `bg`                           | `background`   |
| `bg2`, `soft`                  | `surfaceMuted` |
| `surface`                      | `surface`      |
| `border`, `border2`            | `border`       |
| `controlBorder`                | `borderStrong` |
| `faint`                        | `textMuted`    |
| `ink`, `ink2`                  | `text`         |
| `muted`, `placeholder`         | `textMuted`    |
| `onSolid`                      | `onAccent`     |
| `primary`                      | `accentSolid`  |
| `primaryDeep`                  | `accent`       |
| `primarySoft`, `primaryBorder` | `accentSoft`   |
| `amber`, `amberDeep`           | `warning`      |
| `amberSoft`                    | `warningSoft`  |
| `rose`, `roseDeep`             | `danger`       |
| `roseSoft`                     | `dangerSoft`   |

`primary` is the solid fill and `primaryDeep` is accent ink. The ghost pressed
wash is `primaryBorder`, so it takes the soft tint. Both schemes use the same
green fill and white `onSolid` label. Fonts use `font.sans` and `font.mono`.

`primaryActionUiTheme(base: SharedUiTheme): SharedUiTheme` scopes a primary
Button to a constant fill. It sets only `primaryDeep` to the base theme's
`primary`, so resting and hovered primary actions keep the same green fill
and white label in both schemes. Other colors, fonts and radii stay unchanged.
The base theme keeps `primaryDeep` as accent ink for ghost labels and soft
badges. Product code draws no solid Firna badge because its dark fills cannot
support the white label at 4.5:1.

`quietOnMutedUiTheme(base: SharedUiTheme): SharedUiTheme` scopes a quiet
Button that fills a frame on the muted surface, such as the publication
pill's. The plain hover and press washes are `soft` and `bg2`, which the mapping binds to
that same surface. The theme sets them to the base `ink` at 5% and at 7% over
the base `soft`, mixed in sRGB, so a hover shows on the muted surface and
muted text keeps 4.5:1 on the press wash. It sets `focusIndicator: "none"`, so
the frame must draw the keyboard's focus. Other colors, fonts and radii stay
unchanged.

`noticeUiTheme(inverse: SharedUiTheme, color?: string): SharedUiTheme` scopes
the quiet Close of the operator's notice bar. A neutral or unknown color keeps
`inverse`, the theme of the other scheme. For `blue`, `green`, `amber` and
`red`, the glyph takes the `ink` of `color.notice`, the hover and press washes
are that ink at 12% and at 18% over its `fill`, and `focusIndicator` is
`"outline"`, because the translucent ring has less than 3:1 on the fills.

Each theme sets `scrim`, the backdrop of every Firna dialog, panel and sheet,
to the scrim of the Overlay role: `text` at 24% in light and `background` at
60% in dark, in both families. The Canvas depth sheet of the drawings mixes
the same colors as `--fo-canvas-scrim`.

`sharedUiRadii` parses the pixel radius tokens as numbers. It maps `sm` from
`small`, `md` from `medium`, `lg` from `large`, `xl` and `xxl` from `xlarge`,
and `pill` from `pill`. `avatarRatio` is `small / xlarge`, or 0.25. The paper
theme uses these radii. The default theme replaces `md` with `chrome` and `lg`
with `medium`, so a control is 8px and a surface is 10px.

`sharedUiThemes.light` and `.dark` are the default Canvas themes.
`paletteUiTheme(scheme, palette?)` returns the selected family's complete live
theme. Live themes keep `focusIndicator: "ring"`. `staticUiTheme(scheme,
palette?)` sets `"outline"` for unhydrated documents. `pillUiTheme(base)`
changes only `md` to the pill radius. Each dark theme extends Firna's dark
preset, so package-owned dark roles stay intact.

## Quick Start

```ts
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { responsiveTokenCss } from "@mokly-cloud/tokens/token-css";
import { tokens } from "@mokly-cloud/tokens/tokens";

document.head.append(
  Object.assign(document.createElement("style"), {
    textContent: responsiveTokenCss("light"),
  }),
);
const theme = paletteUiTheme("light");
const gutter = tokens.layout.gutterDesktop;
```

## Development

```sh
npm ci
npm run typecheck --workspace @mokly-cloud/tokens
```

The package ships TypeScript sources for consumers to bundle. It extends the
exact-pinned `@firna/ui` 5.5.0 and imports the built workspace `@mokly/ui`
palette. Run `npm run build` before a consumer bundles it. Keep the mapping
table above aligned with the theme module. The catalogue policy test reads it.

### Key Code

- `src/tokens.ts` — `tokens` imports Canvas values and font stacks, adds semantic accent names, and holds the token-owned tables.
- `src/palettes.ts` — `DocumentPalette`, `documentPalettes` and `paletteColors` select default Canvas or paper surface roles.
- `src/token-css.ts` — `cssVariables` flattens token trees, including people colors. `tokenCss` and `responsiveTokenCss` emit root tokens and the paper scope.
- `src/shared-ui-theme.ts` — `sharedUiColors`, `sharedUiRadii`, `sharedUiThemes`, `paletteUiTheme`, `staticUiTheme` and `pillUiTheme` derive the Firna themes. `primaryActionUiTheme` keeps a primary Button's hover fill equal to its resting fill, and `quietOnMutedUiTheme` gives a quiet Button in a frame on the muted surface its hover and press washes, and leaves its focus to the frame.

### Related Docs

- [Architecture](../../docs/architecture/cloud-public-components.md#design-system-and-mockups)
- [Design tokens](../../docs/protocol/cloud/design-tokens.md) and [Design token colors](../../docs/protocol/cloud/design-tokens-color.md)
- [Viewer palette](../../docs/protocol/mokly-viewer-palette.md#canvas-palette)
- [Shared controls](../../docs/protocol/cloud/shared-controls.md)
- [npm workspace guide](../../apps/README.md)
