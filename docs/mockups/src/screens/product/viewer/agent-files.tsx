import "../../../../styles/product/agents-files.css";
import { agentCopy } from "../../../fixtures/agent-copy";
import type { ChangedFile } from "../../../fixtures/agent-files";
import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

/**
 * The foot of a finished turn and the diff that it opens: the turn's time,
 * then a chip for each file that the turn changed, with the lines added and
 * removed. A press on a chip opens that file's diff inline, under the turn,
 * and a press on the pressed chip closes it again. A chip is a toggle, so it
 * reports whether its diff shows. A catalogue link would make it a link,
 * which reports no pressed state, so no chip leads to another drawing.
 */

/** The added and the removed lines of a file's diff, as its chip counts them. */
function lineCounts(file: ChangedFile): { added: number; removed: number } {
  return {
    added: file.lines.filter(([kind]) => kind === "add").length,
    removed: file.lines.filter(([kind]) => kind === "del").length,
  };
}

/**
 * A file's chip: the secondary registered Button, small, which draws the
 * file glyph, the file's name and its counts as its content, and reports
 * itself pressed while the file's diff shows. Its name is the file's name
 * with its counts in words.
 */
function FileChip({ file, open }: { file: ChangedFile; open: boolean }) {
  const { added, removed } = lineCounts(file);
  return (
    <Action
      instance={"agent-file-" + file.name.replaceAll(".", "-")}
      label={file.name + ", " + agentCopy.changes(added, removed)}
      tone="secondary"
      size="sm"
      pressed={open}
      content={
        <span className="fo-agent-file">
          <AgentGlyph name="file" size={13} />
          <span className="fo-agent-file-name" dir="auto">
            {file.name}
          </span>
          <span className="fo-agent-added">+{added}</span>
          <span className="fo-agent-removed">−{removed}</span>
        </span>
      }
    />
  );
}

/**
 * One changed file's diff: its path and its counts above the lines of its
 * diff, an added line on the signal tint and a removed one on the danger
 * tint. A line longer than the panel ends in an ellipsis.
 */
function FileDiff({ file }: { file: ChangedFile }) {
  const { added, removed } = lineCounts(file);
  return (
    <section className="fo-agent-diff" aria-label={file.path}>
      <div className="fo-agent-diff-head">
        <code className="fo-agent-diff-path">{file.path}</code>
        <span className="fo-agent-diff-counts">
          <span className="fo-agent-diff-added" aria-hidden="true">
            +{added}
          </span>
          <span className="fo-agent-diff-removed" aria-hidden="true">
            −{removed}
          </span>
          <span className="fo-sr-only">
            , {agentCopy.changes(added, removed)}
          </span>
        </span>
      </div>
      <pre className="fo-agent-diff-lines">
        {file.lines.map(([kind, text], index) => (
          <code
            key={index}
            className={"fo-agent-diff-line fo-agent-diff-" + kind}
          >
            {text}
          </code>
        ))}
      </pre>
    </section>
  );
}

/**
 * The foot of a finished turn: its time, then a chip for each file that it
 * changed, and under them the diff of the file whose chip is pressed, which
 * `openDiff` names.
 */
export function TurnFoot({
  time,
  files,
  openDiff,
}: {
  time: string;
  files: readonly ChangedFile[];
  openDiff?: ChangedFile["name"];
}) {
  const shown = files.find((file) => file.name === openDiff);
  return (
    <>
      <div className="fo-agent-turn-foot">
        <span className="fo-agent-time">{time}</span>
        <ul className="fo-agent-files">
          {files.map((file) => (
            <li key={file.name}>
              <FileChip file={file} open={file === shown} />
            </li>
          ))}
        </ul>
      </div>
      {shown !== undefined && <FileDiff file={shown} />}
    </>
  );
}
