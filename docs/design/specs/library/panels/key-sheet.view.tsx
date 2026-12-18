import { mockLink } from "@mokly/mokly";

import { CanvasGlyph } from "../canvas/glyphs.js";
import { DesignInstances, useDesignInstance } from "../composition.js";
import { keyCap } from "../controls/key-cap.js";
import {
  isSingleKey,
  KEY_COLUMNS,
  type KeyGroup,
  type KeyPlatform,
  type KeyRow,
} from "../controls/key_table.js";

import type { KeySheetProps } from "./key-sheet.js";

/** The id of the sheet's title, one sheet per document. */
const TITLE_ID = "cv-keys-title";

/** One chord of a row, as a registered key cap with its own instance. */
function Chord({
  chord,
  name,
  platform,
}: {
  chord: readonly string[];
  name: string;
  platform: KeyPlatform;
}) {
  return (
    <keyCap.Component
      keys={chord}
      moklyInstance={useDesignInstance(name)}
      platform={platform}
    />
  );
}

/**
 * One command: its label, and its chords joined by "or". A row whose every
 * chord is a single-character key carries `data-cv-single`, so its label
 * dims with its keys while the switch is off.
 */
function Row({ platform, row }: { platform: KeyPlatform; row: KeyRow }) {
  return (
    <div
      className="cv-keys-row"
      data-cv-single={row.chords.every(isSingleKey) ? "" : undefined}
    >
      <dt>{row.label}</dt>
      <dd>
        {row.chords.map((chord, index) => (
          <span className="cv-keys-chord" key={chord.join("+")}>
            {index > 0 ? <span className="cv-keys-or">or</span> : null}
            <Chord
              chord={chord}
              name={`${row.id}-${index + 1}`}
              platform={platform}
            />
          </span>
        ))}
      </dd>
    </div>
  );
}

function Group({
  group,
  platform,
}: {
  group: KeyGroup;
  platform: KeyPlatform;
}) {
  return (
    <section aria-labelledby={`cv-keys-${group.id}`} className="cv-keys-group">
      <h3 className="cv-keys-heading" id={`cv-keys-${group.id}`}>
        {group.title}
      </h3>
      <dl className="cv-keys-list">
        {group.rows.map((row) => (
          <Row key={row.id} platform={platform} row={row} />
        ))}
      </dl>
    </section>
  );
}

/**
 * The key sheet: a modal dialog that lists every key of the shell by group,
 * in two columns that become one on a narrow sheet. Its head holds the
 * title and Close, which Escape also does, and the Single-key shortcuts
 * switch takes its own row under the head. The switch is a native switch that starts in the stored state; while it
 * is off, each single-character key dims, and ⌘, Ctrl, Escape, Enter, F6
 * and Space stay on. A static artboard runs no script, so Close links to the
 * artboard without the sheet, and a Close without one is a picture.
 */
export function KeySheetView({
  closeDestination,
  platform,
  singleKeys,
}: KeySheetProps) {
  const close = <CanvasGlyph name="close" />;
  return (
    <section
      aria-labelledby={TITLE_ID}
      aria-modal="true"
      className="cv-keys"
      role="dialog"
    >
      <header className="cv-keys-head">
        <h2 className="cv-keys-title" id={TITLE_ID}>
          Keyboard shortcuts
        </h2>
        {closeDestination === undefined ? (
          <span aria-label="Close" className="cv-keys-close" role="img">
            {close}
          </span>
        ) : (
          <a
            aria-keyshortcuts="Escape"
            aria-label="Close"
            className="cv-keys-close"
            href={mockLink(closeDestination)}
          >
            {close}
          </a>
        )}
      </header>
      <label className="cv-switch cv-keys-switch">
        <span className="cv-switch-name">Single-key shortcuts</span>
        <input defaultChecked={singleKeys} role="switch" type="checkbox" />
        <span aria-hidden="true" className="cv-switch-track" />
      </label>
      <div className="cv-keys-body">
        {KEY_COLUMNS.map((column) => (
          <div className="cv-keys-column" key={column[0]?.id}>
            {column.map((group) => (
              <DesignInstances key={group.id} name={group.id}>
                <Group group={group} platform={platform} />
              </DesignInstances>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
