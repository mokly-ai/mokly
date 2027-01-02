import {
  ControlPlaceholder,
  GlyphPlaceholder,
  TextBar,
} from "../components/placeholders";

import { useCompactBar } from "./bar-width";
import { Slot } from "./chrome";
import { PillChevron, PublicationPill, glyphSize } from "./pill";

/**
 * The bar's controls whose labels the answer decides, while the route reads
 * the project, as the catalogue's waiting bar draws them: each a placeholder
 * in the control's own frame, hidden from assistive technology like every
 * placeholder. The controls whose labels are known draw themselves disabled,
 * through `BarAction`'s waiting form. The publication pill waits the same way
 * while the entry resolves and nothing has named the reference: it holds no
 * control, only the placeholders of the loaded pill's parts.
 */

/** The width of the workspace and project trigger at the bar's size, in px. */
const projectTriggerWidth = 200;

/**
 * The width of the reference's placeholder, in px: its frame's 9rem, which
 * every longer name fills, the catalogue's branch name among them.
 */
const referenceTriggerWidth = 144;

/**
 * The width of the account trigger at the bar's size, in px: the box of the
 * reader's avatar, as the catalogue draws it.
 */
const accountTriggerWidth = 34;

/** The workspace and project trigger, whose label the project gives. */
export function ProjectTriggerWait() {
  return (
    <Slot name="projects" className="fo-top-project">
      <span className="fo-top-variable-control">
        <ControlPlaceholder size="sm" width={projectTriggerWidth} />
      </span>
    </Slot>
  );
}

/**
 * The publication pill's reference, while nothing has named the reference
 * yet: a placeholder in the reference's own frame, where the pill's control
 * draws the name once a read gives it.
 */
function ReferenceTriggerWait() {
  return (
    <span className="fo-top-reference">
      <ControlPlaceholder size="sm" width={referenceTriggerWidth} />
    </span>
  );
}

/** The pill's leading glyph, while a read decides which one it is. */
function PillGlyphWait() {
  return (
    <span className="fo-canvas-pill-glyph" aria-hidden="true">
      <GlyphPlaceholder size={glyphSize} />
    </span>
  );
}

/**
 * The full pill's short SHA while a read decides it: a bar in the SHA's place after
 * the hairline, and the chevron, hidden from assistive technology like every
 * placeholder.
 */
function PillMetaWait() {
  return (
    <span className="fo-top-state" aria-hidden="true">
      <span className="fo-canvas-pill-rule" />
      <span className="mono-value">
        <TextBar width="4em" />
      </span>
      <PillChevron />
    </span>
  );
}

/**
 * The publication pill while nothing has named the reference yet. The
 * reference and its SHA are a read's to tell, so the pill holds no control: it
 * keeps its frame and its hairline around the parts of the loaded pill of the
 * same bar, each in its placeholder form. The full pill draws the glyph, the
 * reference, the SHA and the chevron, and the compact pill the glyph, the
 * reference and the chevron.
 */
export function PublicationPillWait() {
  const compact = useCompactBar();
  return (
    <PublicationPill waiting>
      <PillGlyphWait />
      <ReferenceTriggerWait />
      {compact ? <PillChevron /> : <PillMetaWait />}
    </PublicationPill>
  );
}

/** The publication slot, while the route reads the project. */
export function PublicationSlotWait() {
  return (
    <Slot name="threads">
      <PublicationPillWait />
    </Slot>
  );
}

/** The account trigger, while the session read says who the reader is. */
export function AccountTriggerWait() {
  return (
    <Slot name="account" className="fo-top-fixed">
      <span className="fo-canvas-account">
        <ControlPlaceholder size="sm" width={accountTriggerWidth} />
      </span>
    </Slot>
  );
}
