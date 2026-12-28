/**
 * The foot of a finished turn: its time, then a chip for each file that the
 * turn changed, with the lines added and removed. A file with no added and
 * no removed line, such as a changed binary file, shows no counts, so its
 * chip does not read as a file with no change. A chip is a toggle that
 * reports whether its file's diff shows under the turn: a press on a chip
 * asks for that file's diff, and a press on the pressed chip asks to close
 * it. The host holds the open file and draws its `AgentDiff` under the foot.
 * A static depiction keeps each chip a toggle that reports its pressed state,
 * because a link reports none.
 */

import type { ReactNode } from "react";

import { AgentGlyph } from "../agent-shared/agent-shared.js";
import { PlainList } from "../plain-list/plain-list.js";

export {
  AgentDiff,
  type AgentDiffBody,
  type AgentDiffCounts,
  type AgentDiffLine,
} from "./agent-diff.js";

/** One file that the turn changed. */
export interface AgentChangedFile {
  /** The file's key, which `openFile` and `onOpenFile` name. */
  key: string;
  /** The file's name, which the chip shows. */
  name: string;
  added: number;
  removed: number;
  /**
   * The chip's accessible name: the file's name with its counts in words,
   * such as "home.tsx, 1 added, 1 removed", or the name alone where the chip
   * shows no counts.
   */
  label: string;
}

/**
 * One file's chip: its glyph, its name, and its counts in mono, unless the
 * file has no added and no removed line.
 */
function FileChip({
  file,
  glyph,
  onOpenFile,
  open,
}: {
  file: AgentChangedFile;
  glyph: ReactNode;
  onOpenFile: ((key: string | undefined) => void) | undefined;
  open: boolean;
}) {
  return (
    <button
      aria-label={file.label}
      aria-pressed={open}
      className="mbk-agent-file mbk-reset"
      onClick={() => onOpenFile?.(open ? undefined : file.key)}
      type="button"
    >
      <AgentGlyph>{glyph}</AgentGlyph>
      <span className="mbk-agent-file-name mbk-reset" dir="auto">
        {file.name}
      </span>
      {(file.added !== 0 || file.removed !== 0) && (
        <>
          <span className="mbk-agent-added mbk-reset">+{file.added}</span>
          <span className="mbk-agent-removed mbk-reset">−{file.removed}</span>
        </>
      )}
    </button>
  );
}

export function AgentTurnFoot({
  fileGlyph,
  files,
  onOpenFile,
  openFile,
  time,
}: {
  /** The host's file glyph, which each chip shows before the name. */
  fileGlyph: ReactNode;
  /** The changed files, in the chips' order. */
  files: readonly AgentChangedFile[];
  /**
   * Receives the key of the file whose diff the reader asks for, or
   * `undefined` when the reader closes the shown diff.
   */
  onOpenFile?: ((key: string | undefined) => void) | undefined;
  /** The key of the file whose diff shows. */
  openFile?: string | undefined;
  /** How long the turn ran, such as "1m 48s". */
  time: string;
}) {
  return (
    <div className="mbk-agent-turn-foot mbk-reset">
      <span className="mbk-agent-time mbk-reset">{time}</span>
      {files.length > 0 && (
        <PlainList className="mbk-agent-files">
          {files.map((file) => (
            <li className="mbk-reset" key={file.key}>
              <FileChip
                file={file}
                glyph={fileGlyph}
                onOpenFile={onOpenFile}
                open={file.key === openFile}
              />
            </li>
          ))}
        </PlainList>
      )}
    </div>
  );
}
