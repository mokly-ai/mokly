import { SharedUiThemeProvider, useSharedUiTheme } from "@firna/ui/theme";
import { quietOnMutedUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import type { ReactNode } from "react";

import "../../../../styles/product/viewer-bar-depiction.css";
import { Icon } from "../icons";

import type { SlotBar } from "./published-bar";

/** The kind of reference a pill names, which its leading glyph shows. */
export type ReferenceKind = "branch" | "pullRequest";

/** The size of the pill's glyphs, in px: its leading glyph and chevron. */
export const glyphSize = 14;

/**
 * What the pill says after its reference: the short SHA of the commit that the
 * stage shows, once a read gives one. The pill names no state: the stage
 * shows a start or a failure itself.
 */
export interface PillMeta {
  sha?: string;
}

/**
 * The pill's accessible name and tooltip: the whole reference and the short
 * SHA, in the order the full pill shows them. The compact pill and a narrower
 * bar leave the SHA out, so the name holds it.
 */
export function pillName(reference: string, meta: PillMeta): string {
  return meta.sha ? reference + ", " + meta.sha : reference;
}

/**
 * The publication pill's frame: one rounded box on the muted surface with a
 * hairline. Once a read names the reference, the pill holds one quiet
 * registered Button that fills it, so
 * the pill is the control the reader presses, and the frame gives the
 * Button's name as its tooltip. The Button stands on the muted surface, so
 * the frame scopes the theme whose hover and press washes darken that
 * surface, as the application's does; a static drawing draws no hover, so
 * its pill keeps its look at rest. While a read decides the reference, the
 * pill holds no control: the reference's placeholder, which takes the muted
 * surface itself, so the pill takes the bar's surface. A desktop drawing
 * draws one pill for each composition, which carries the composition's class.
 */
export function Pill({
  waiting = false,
  part,
  title,
  children,
}: {
  waiting?: boolean;
  part?: SlotBar["part"];
  title?: string;
  children: ReactNode;
}) {
  const quiet = quietOnMutedUiTheme(useSharedUiTheme());
  return (
    <span
      className={["fo-canvas-pill", waiting && "fo-canvas-pill-waiting", part]
        .filter(Boolean)
        .join(" ")}
      title={title}
    >
      {waiting ? (
        children
      ) : (
        <SharedUiThemeProvider theme={quiet}>{children}</SharedUiThemeProvider>
      )}
    </span>
  );
}

/** The pill's leading glyph: the branch or the pull request icon. */
export function PillGlyph({ kind }: { kind: ReferenceKind }) {
  return (
    <span className="fo-canvas-pill-glyph">
      <Icon name={kind} size={glyphSize} />
    </span>
  );
}

/**
 * The reference as the pill draws it, on one line cut with an ellipsis: a
 * branch in regular mono, as a reference reads; a pull request's number in
 * semibold, then its title in sans; and a name that stands in for a
 * reference, such as This build, in sans.
 */
export function PillReference({
  reference,
  kind,
}: {
  reference: string;
  kind?: ReferenceKind;
}) {
  // A pull request's name starts with its number, which never holds a space.
  const space = reference.indexOf(" ");
  const number = space > 0 ? reference.slice(0, space) : reference;
  const branch = kind === "branch";
  return (
    <span className="fo-top-reference">
      {kind === "pullRequest" ? (
        <span className="fo-canvas-pill-name" dir="auto">
          <span className="fo-canvas-pill-number">{number}</span>
          {space > 0 && reference.slice(space)}
        </span>
      ) : (
        <span
          className={
            "fo-canvas-pill-name" + (branch ? " fo-canvas-pill-branch" : "")
          }
          dir="auto"
        >
          {reference}
        </span>
      )}
    </span>
  );
}

/**
 * A thread as the pill draws it: its title in semibold sans, then, in the
 * full pill, a hairline and its branch in small muted mono. The branch gives
 * way first where the bar is narrow.
 */
export function PillThread({
  title,
  reference,
}: {
  title: string;
  reference?: string;
}) {
  return (
    <>
      <span className="fo-canvas-pill-name fo-canvas-pill-thread" dir="auto">
        {title}
      </span>
      {reference !== undefined && (
        <span className="fo-canvas-pill-of">
          <span className="fo-canvas-pill-rule" />
          <code className="fo-canvas-pill-of-branch">{reference}</code>
        </span>
      )}
    </>
  );
}

/**
 * What the full pill shows after its reference: a hairline and the short SHA
 * in mono when the stage shows a commit, then the chevron at the pill's end.
 * The compact pill leaves it out and draws its chevron after the reference.
 */
export function PillState({ meta }: { meta: PillMeta }) {
  return (
    <span className="fo-top-state">
      {meta.sha && <span className="fo-canvas-pill-rule" />}
      {meta.sha && <code className="mono-value">{meta.sha}</code>}
      <PillChevron />
    </span>
  );
}

/**
 * The chevron at the end of the pill, the project control's glyph too. In a
 * waiting pill that serves both compositions, it carries the class of the
 * composition that it belongs to.
 */
export function PillChevron({ part }: { part?: SlotBar["part"] }) {
  return (
    <span
      className={["fo-canvas-pill-chevron", part].filter(Boolean).join(" ")}
    >
      <Icon name="switcher" size={glyphSize} />
    </span>
  );
}
