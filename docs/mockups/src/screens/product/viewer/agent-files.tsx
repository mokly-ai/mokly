import { AgentDiff, AgentTurnFoot } from "@mokly/ui/agent-files";
import type { AgentDiffBody } from "@mokly/ui/agent-files";

import { ErrorDetails } from "../../../components/error-details";
import { agentCopy } from "../../../fixtures/agent-copy";
import type { ChangedFile } from "../../../fixtures/agent-files";
import { failureReference } from "../../../fixtures/product-states";
import { AgentGlyph } from "../agent-icons";
import { Action, Pending } from "../page-parts";
import { TextBar } from "../placeholders";

import { agentPath } from "./agent-tabs";

/**
 * The foot of a finished turn and the diff that it opens, in the package's
 * parts: the turn's time, then a chip for each file that the turn changed,
 * with the lines added and removed. A press on a chip opens that file's diff
 * inline, under the turn, and a press on the pressed chip closes it again.
 * A chip is the package's toggle, so it reports whether its diff shows. A
 * catalogue link would make it a link, which reports no pressed state, so
 * no chip leads to another drawing.
 */

/**
 * What the diff of the pressed chip shows: its lines, the wait of its read,
 * a binary file, a text file with no changed line, the runner's three
 * answers that show no lines, the refusals of a paused or an ended sandbox,
 * and a read that failed.
 */
export type DiffAnswer =
  | "lines"
  | "reading"
  | "binary"
  | "no-lines"
  | "not-found"
  | "unavailable"
  | "too-large"
  | "paused"
  | "lost"
  | "failed";

/** The chip that the reader pressed, and what its diff shows. */
export interface OpenDiff {
  file: ChangedFile["name"];
  answer: DiffAnswer;
}

/** The drawing of the diff's read, which its Try again reads again. */
const readingPath = agentPath + "/diff/reading";

/**
 * The quiet line in place of the lines of each answer that shows none: the
 * state of the file or of the sandbox, which a new read gives again until
 * it changes, so the line offers no control.
 */
const notes = {
  binary: agentCopy.diff.binary,
  "no-lines": agentCopy.diff.noLines,
  "not-found": agentCopy.diff.notFound,
  unavailable: agentCopy.diff.unavailable,
  "too-large": agentCopy.diff.tooLarge,
  paused: agentCopy.diff.paused,
  lost: agentCopy.diff.lost,
} as const satisfies Partial<Record<DiffAnswer, string>>;

/** The added and the removed lines of a file's diff, as its chip counts them. */
function lineCounts(file: ChangedFile): { added: number; removed: number } {
  return {
    added: file.lines.filter(([kind]) => kind === "add").length,
    removed: file.lines.filter(([kind]) => kind === "del").length,
  };
}

/**
 * A chip's name: the file's name with its counts in words, or the file's
 * name alone for a file with no added and no removed line, whose chip shows
 * no counts, as the application names it.
 */
function chipLabel(file: ChangedFile): string {
  const { added, removed } = lineCounts(file);
  return added === 0 && removed === 0
    ? file.name
    : file.name + ", " + agentCopy.changes(added, removed);
}

/**
 * The lines of a file's diff, an added line on the signal tint and a removed
 * one on the danger tint, which the head counts, and the head of each hunk
 * after the first as a quiet line, which it does not.
 */
function linesOf(file: ChangedFile): AgentDiffBody {
  const { added, removed } = lineCounts(file);
  return {
    kind: "lines",
    counts: { added, removed, label: agentCopy.changes(added, removed) },
    lines: file.lines.map(([kind, text]) => ({ kind, text })),
  };
}

/**
 * The read that failed: the package's failure in place of the lines,
 * announced as an alert, with Try again, which reads the diff again, and
 * Details with the reference Mokly answered with.
 */
const failedRead: AgentDiffBody = {
  kind: "failure",
  title: agentCopy.diff.failed,
  action: (
    <Action
      instance="agent-diff-retry"
      label={agentCopy.diff.retry}
      tone="secondary"
      size="sm"
      icon="retry"
      to={readingPath}
    />
  ),
  details: <ErrorDetails reference={failureReference} />,
};

/**
 * One changed file's diff, a region named by its path, with the path in its
 * head, over what `answer` shows. While its read runs, the waiting region's
 * pass-through form keeps the diff's layout: the read's name stands in the
 * place of the counts, whose text the answer decides, and one line of the
 * lines waits as a bar.
 */
function FileDiff({ file, answer }: { file: ChangedFile; answer: DiffAnswer }) {
  switch (answer) {
    case "lines":
      return <AgentDiff path={file.path} body={linesOf(file)} />;
    case "reading":
      return (
        <Pending label={agentCopy.diff.reading} passThrough>
          {(name) => (
            <AgentDiff
              path={file.path}
              body={{
                kind: "waiting",
                counts: name,
                line: <TextBar width="60%" />,
              }}
            />
          )}
        </Pending>
      );
    case "failed":
      return <AgentDiff path={file.path} body={failedRead} />;
    default:
      return (
        <AgentDiff
          path={file.path}
          body={{ kind: "note", text: notes[answer] }}
        />
      );
  }
}

/**
 * The foot of a turn: its time, then a chip for each file that it changed,
 * named by `chipLabel`, and under them the diff of the file whose chip is
 * pressed, which `open` names with what its diff shows. A finished turn
 * always ends with it, and a stopped turn when it changed files.
 */
export function TurnFoot({
  time,
  files,
  open,
}: {
  time: string;
  files: readonly ChangedFile[];
  open?: OpenDiff;
}) {
  const shown = files.find((file) => file.name === open?.file);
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
            label: chipLabel(file),
          };
        })}
        {...(shown === undefined ? {} : { openFile: shown.name })}
      />
      {shown !== undefined && open !== undefined && (
        <FileDiff file={shown} answer={open.answer} />
      )}
    </>
  );
}
