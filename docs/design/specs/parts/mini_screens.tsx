import type { ReactNode } from "react";

import { HighlightLayer } from "../components/parts/highlight.js";

import { MiniInstances, type MiniEdits, type MiniForm } from "./mini_views.js";
import { SketchLink, useSketchTargets } from "./sketch_links.js";

interface MiniScreenProps {
  compact?: boolean;
  /**
   * Shown where links do nothing, such as in a comparison or on a branch of
   * its own, so it carries none. Elsewhere its links follow the depicted
   * tab: they open their screens' artboards on Browse, and stay inert on
   * Inspect, on the Changes tab, and in a library sample.
   */
  inert?: boolean;
  restyled?: boolean;
  revised?: boolean;
}

/** Welcome's heading and the revision's new introduction. */
function WelcomeHeading({ revised }: { revised?: boolean | undefined }) {
  return (
    <>
      <h2>{revised ? "Welcome to the Mokly example" : "Welcome to Mokly"}</h2>
      {revised ? <p>A short introduction now welcomes new readers.</p> : null}
    </>
  );
}

/**
 * A mini screen's sheet: the screen's surface, which a phone marks compact,
 * and the highlight of the depicted view over it, whose labels an inert
 * screen draws as pictures.
 */
function Shot({
  children,
  compact,
  inert,
  restyled,
}: {
  children: ReactNode;
  compact?: boolean | undefined;
  inert?: boolean | undefined;
  restyled?: boolean | undefined;
}) {
  const flags = `${compact ? " mbk-shot--compact" : ""}${restyled ? " mbk-shot--restyled" : ""}`;
  return (
    <div className={`mbk-shot${flags}`}>
      <div className="mbk-shot-pad">{children}</div>
      <HighlightLayer inert={inert} viewport={compact ? "mobile" : "desktop"} />
    </div>
  );
}

/**
 * Miniature depiction of the example Welcome fragment, with the Action and
 * the Toolbar that the real screen renders.
 */
export function MiniWelcome({
  compact,
  edits,
  inert,
  restyled,
  revised,
}: MiniScreenProps & {
  /** The props that a reader edited on the screen's instances. */
  edits?: MiniEdits | undefined;
}) {
  const form: MiniForm = revised ? "welcome-revised" : "welcome";
  const targets = useSketchTargets(inert);
  return (
    <Shot compact={compact} inert={inert} restyled={restyled}>
      <div className="mbk-shot-nav">
        {compact ? "Menu" : "Example navigation"}
      </div>
      <WelcomeHeading revised={revised} />
      <MiniInstances
        edits={edits}
        form={form}
        link={
          <SketchLink className="mbk-shot-link" to={targets.details}>
            Open the details screen
          </SketchLink>
        }
        targets={targets}
      />
    </Shot>
  );
}

/**
 * Miniature depiction of the example Details fragment, with the Action and
 * the Toolbar that the real screen renders.
 */
export function MiniDetails({ compact, inert }: MiniScreenProps) {
  const targets = useSketchTargets(inert);
  return (
    <Shot compact={compact} inert={inert}>
      <h2>{compact ? "Details" : "Example catalogue details"}</h2>
      <p className="mbk-shot-text">
        This screen is synthetic and belongs only to the package example.
      </p>
      <MiniInstances
        form="details"
        link={
          <SketchLink className="mbk-shot-link" to={targets.welcome}>
            Return to welcome
          </SketchLink>
        }
        targets={targets}
      />
    </Shot>
  );
}
