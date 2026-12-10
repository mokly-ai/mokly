import { AgentDiff, AgentTurnFoot } from "@mokly/ui/agent-files";

import { agentCopy } from "../../../fixtures/agent-copy";
import type { ChangedFile } from "../../../fixtures/agent-files";
import { AgentGlyph } from "../agent-icons";

/**
 * The foot of a finished turn and the diff that it opens, in the package's
 * parts: the turn's time, then a chip for each file that the turn changed,
 * with the lines added and removed. A press on a chip opens that file's diff
 * inline, under the turn, and a press on the pressed chip closes it again.
 * A chip is the package's toggle, so it reports whether its diff shows. A
 * catalogue link would make it a link, which reports no pressed state, so
 * no chip leads to another drawing.
 */

/** The added and the removed lines of a file's diff, as its chip counts them. */
function lineCounts(file: ChangedFile): { added: number; removed: number } {
  return {
    added: file.lines.filter(([kind]) => kind === "add").length,
    removed: file.lines.filter(([kind]) => kind === "del").length,
  };
}

/**
 * One changed file's diff: its path and its counts above the lines of its
 * diff, an added line on the signal tint and a removed one on the danger
 * tint. A line longer than the panel ends in an ellipsis.
 */
function FileDiff({ file }: { file: ChangedFile }) {
  const { added, removed } = lineCounts(file);
  return (
    <AgentDiff
      path={file.path}
      added={added}
      removed={removed}
      counts={agentCopy.changes(added, removed)}
      lines={file.lines.map(([kind, text]) => ({ kind, text }))}
    />
  );
}

/**
 * The foot of a finished turn: its time, then a chip for each file that it
 * changed, named by the file's name with its counts in words, and under them
 * the diff of the file whose chip is pressed, which `openDiff` names.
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
      <AgentTurnFoot
        time={time}
        fileGlyph={<AgentGlyph name="file" size={13} />}
        files={files.map((file) => {
          const { added, removed } = lineCounts(file);
          return {
            key: file.name,
            name: file.name,
            added,
            removed,
            label: file.name + ", " + agentCopy.changes(added, removed),
          };
        })}
        {...(shown === undefined ? {} : { openFile: shown.name })}
      />
      {shown !== undefined && <FileDiff file={shown} />}
    </>
  );
}
