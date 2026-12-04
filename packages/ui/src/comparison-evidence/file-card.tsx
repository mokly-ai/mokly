/**
 * One file of the comparison evidence as a card. A file with outcomes is a
 * native disclosure: its header names the file and counts its changed
 * styles, and opens and closes the body, which holds each outcome sentence
 * and its selectors. A file without outcomes, such as a changed font, and an
 * examined and excluded stylesheet are static cards with the header alone.
 */

import { Fragment } from "react";

import { count } from "../count/count.js";
import { CanvasIcon } from "../icons/canvas-icons.js";

import type { EvidenceOutcome } from "./evidence-files.js";
import { EvidenceList } from "./evidence-list.js";
import { isSpace, pathParts, selectorParts } from "./wrap-parts.js";

/**
 * The parts of a folder or a selector: each part a span that a line breaks
 * around, and each run of whitespace the text between two parts.
 */
function Parts({ parts }: { parts: readonly string[] }) {
  return parts.map((part, index) =>
    isSpace(part) ? (
      part
    ) : (
      <span className="mbk-evidence-part mbk-reset" key={index}>
        {part}
      </span>
    ),
  );
}

/** The file's name over its folder, which a path at the root leaves out. */
function FileTitle({ path }: { path: string }) {
  const { folder, name } = pathParts(path);
  return (
    <span className="mbk-evidence-file-title mbk-reset">
      <span className="mbk-evidence-file-name mbk-reset">{name}</span>
      {folder.length ? (
        <>
          {" "}
          <span className="mbk-evidence-file-folder mbk-reset">
            <Parts parts={folder} />
          </span>
        </>
      ) : null}
    </span>
  );
}

/**
 * The count of a file's changed styles in a pill. The pill shows the number,
 * which assistive technology skips, and its words name the count.
 */
function StyleCount({ value }: { value: number }) {
  return (
    <span className="mbk-evidence-count mbk-reset">
      <span aria-hidden="true" className="mbk-reset">
        {value}
      </span>
      <span className="mbk-evidence-count-text mbk-reset">
        {count(value, "changed style")}
      </span>
    </span>
  );
}

/**
 * A file with outcomes: the header is the whole toggle, with the chevron, the
 * title, and the count of the distinct selectors across the outcomes. A
 * selector that two outcomes list counts once, and a file without selectors
 * shows no count. The body holds each outcome sentence, then its selectors in
 * one code block, one selector on each line.
 */
export function FileCard({
  open,
  outcomes,
  path,
}: {
  /** Whether the card starts open; a reader's toggle holds until it changes. */
  open: boolean;
  outcomes: readonly EvidenceOutcome[];
  path: string;
}) {
  const selectors = new Set(outcomes.flatMap((outcome) => outcome.selectors));
  return (
    <details className="mbk-evidence-file mbk-reset" open={open}>
      <summary className="mbk-evidence-file-head mbk-reset">
        <CanvasIcon name="chevron" size={14} /> <FileTitle path={path} />
        {selectors.size ? (
          <>
            {" "}
            <StyleCount value={selectors.size} />
          </>
        ) : null}
      </summary>
      <div className="mbk-evidence-file-body mbk-reset">
        {outcomes.map((outcome) => (
          <Fragment key={outcome.lead}>
            <p className="mbk-reset">{outcome.lead}</p>
            {outcome.selectors.length ? (
              <EvidenceList kind="selectors">
                {outcome.selectors.map((selector) => (
                  <li className="mbk-reset" key={selector}>
                    <code className="mbk-reset">
                      <Parts parts={selectorParts(selector)} />
                    </code>
                  </li>
                ))}
              </EvidenceList>
            ) : null}
          </Fragment>
        ))}
      </div>
    </details>
  );
}

/** A file with nothing to open: the file glyph and the title, without a toggle. */
export function StaticFileCard({ path }: { path: string }) {
  return (
    <div className="mbk-evidence-file mbk-reset">
      <div className="mbk-evidence-file-head mbk-reset">
        <CanvasIcon name="document" size={14} /> <FileTitle path={path} />
      </div>
    </div>
  );
}
