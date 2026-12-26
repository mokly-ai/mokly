import { paletteColors } from "@mokly-cloud/tokens/palettes";
import { tokens } from "@mokly-cloud/tokens/tokens";
import type { CSSProperties } from "react";

import type { ColorScheme, Viewport } from "@mokly/mokly";

import { olderCommit } from "../../../fixtures/commit-history";
import {
  currentScreen,
  sampleScreen,
} from "../../../fixtures/viewer-catalogue";
import type { SampleChange } from "../../../fixtures/viewer-catalogue";

/**
 * The part of the sample that the reader selected on the canvas: the hero
 * action, an element, or the hero, a component's instance.
 */
export type SampleSelection = "action" | "hero";

/**
 * The custom properties through which `viewer-depiction.css` paints the
 * sample.
 */
type SamplePalette = CSSProperties &
  Record<
    | "--fo-sample-surface"
    | "--fo-sample-fill"
    | "--fo-sample-ink"
    | "--fo-sample-ink-muted"
    | "--fo-sample-line",
    string
  > & { "--fo-sample-accent"?: string };

/**
 * The Canvas palette of the shown view's scheme, which the viewer documents
 * bind, read from the shared tokens. The canvas shows light and dark frames
 * in every document, so the sample does not read the document's own palette.
 * A sample in the accent tone also takes the accent fill of its scheme.
 */
function samplePalette(scheme: ColorScheme, accent: boolean): SamplePalette {
  const color = paletteColors(scheme);
  return {
    ...(accent
      ? { "--fo-sample-accent": tokens.color[scheme].accentSolid }
      : {}),
    "--fo-sample-surface": color.surface,
    "--fo-sample-fill": color.surfaceMuted,
    "--fo-sample-ink": color.text,
    "--fo-sample-ink-muted": color.textMuted,
    "--fo-sample-line": color.border,
  };
}

/**
 * The drawn commit's Home screen inside a canvas frame: a sample of the
 * page that the frame would load, laid out for the frame's own viewport at
 * the frame's nominal size and painted in the scheme of the view that the
 * frame shows. It is one picture, so its title and links stay out of the
 * drawing's outline, as a framed document's would. `change` draws the
 * screen as the scenario's recorded change left it: its hero action in the
 * accent fill for the accent tone, and wider where the change widened it.
 * `selected` outlines the part that the reader selected.
 */
export function SampleScreen({
  viewport,
  scheme,
  commit,
  change,
  selected,
}: {
  viewport: Viewport;
  scheme: ColorScheme;
  commit: string | undefined;
  change?: SampleChange | undefined;
  selected?: SampleSelection | undefined;
}) {
  const accent = change?.tone === "accent";
  const banner =
    commit === olderCommit.sha ? olderCommit.homeBanner : undefined;
  const mark = (part: SampleSelection) =>
    selected === part ? " fo-sample-selected" : "";
  const cards = Array.from(
    { length: sampleScreen.cards[viewport] },
    (_, index) => index,
  );
  return (
    <div
      className={"fo-sample-screen fo-sample-" + viewport}
      role="img"
      aria-label={sampleScreen.title + " screen"}
      data-mkc-sample-screen={currentScreen.path}
      style={samplePalette(scheme, accent)}
    >
      <div className="fo-sample-bar">
        <span className="fo-sample-brand">
          <span className="fo-sample-mark" />
          {sampleScreen.brand}
        </span>
        {viewport === "desktop" ? (
          <span className="fo-sample-links">
            {sampleScreen.links.map((link) => (
              <span key={link}>{link}</span>
            ))}
          </span>
        ) : (
          <span className="fo-sample-menu" />
        )}
      </div>
      <div className={"fo-sample-hero" + mark("hero")}>
        <span className="fo-sample-title">{sampleScreen.title}</span>
        <span className="fo-sample-line" />
        <span className="fo-sample-line fo-sample-line-short" />
        <span
          className={
            "fo-sample-action" +
            (accent ? " fo-sample-action-accent" : "") +
            (change?.wide === true ? " fo-sample-action-wide" : "") +
            mark("action")
          }
        />
      </div>
      <div className="fo-sample-cards">
        {cards.map((card) =>
          card === 0 && banner !== undefined ? (
            <span className="fo-sample-card fo-sample-banner" key={card}>
              {banner}
            </span>
          ) : (
            <span className="fo-sample-card" key={card} />
          ),
        )}
      </div>
    </div>
  );
}

/**
 * A screenshot of the sample screen's hero, as a member attaches one to a
 * message: the bar, the title, two lines and the hero's action in the accent
 * fill, painted in the Canvas palette of `scheme`. `fit="cover"` fills a
 * chip's square tile, and `fit="contain"` keeps the screenshot's shape in
 * the larger view, where `label`, the file's name, names it.
 */
export function SamplePicture({
  scheme,
  fit,
  label,
}: {
  scheme: ColorScheme;
  fit: "cover" | "contain";
  label?: string;
}) {
  return (
    <span
      className={"fo-sample-picture fo-sample-picture-" + fit}
      style={samplePalette(scheme, true)}
      {...(label === undefined ? {} : { role: "img", "aria-label": label })}
    >
      <span className="fo-sample-picture-bar" />
      <span className="fo-sample-picture-brand" />
      <span className="fo-sample-picture-title" />
      <span className="fo-sample-picture-line" />
      <span className="fo-sample-picture-line fo-sample-picture-line-short" />
      <span className="fo-sample-picture-action" />
    </span>
  );
}
