import { paletteColors } from "@mokly-cloud/tokens/palettes";
import { tokens } from "@mokly-cloud/tokens/tokens";
import type { CSSProperties } from "react";

import type { ColorScheme, Viewport } from "@mokly/mokly";

import {
  currentScreen,
  sampleScreen,
} from "../../../fixtures/viewer-catalogue";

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
 * An edited sample also takes the accent fill of its scheme.
 */
function samplePalette(scheme: ColorScheme, edited: boolean): SamplePalette {
  const color = paletteColors(scheme);
  return {
    ...(edited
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
 * The publication's current screen inside a canvas frame: a sample of the
 * page that the frame would load, laid out for the frame's own viewport at
 * the frame's nominal size and painted in the scheme of the view that the
 * frame shows. It is one picture, so its title and links stay out of the
 * drawing's outline, as a framed document's would. `edited` draws the
 * screen as an agent session changed it: its hero action in the accent fill
 * and wider.
 */
export function SampleScreen({
  viewport,
  scheme,
  edited = false,
}: {
  viewport: Viewport;
  scheme: ColorScheme;
  edited?: boolean;
}) {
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
      style={samplePalette(scheme, edited)}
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
      <div className="fo-sample-hero">
        <span className="fo-sample-title">{sampleScreen.title}</span>
        <span className="fo-sample-line" />
        <span className="fo-sample-line fo-sample-line-short" />
        <span
          className={
            "fo-sample-action" + (edited ? " fo-sample-action-edited" : "")
          }
        />
      </div>
      <div className="fo-sample-cards">
        {cards.map((card) => (
          <span className="fo-sample-card" key={card} />
        ))}
      </div>
    </div>
  );
}
