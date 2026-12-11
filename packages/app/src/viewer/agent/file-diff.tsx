import { useRef, useState } from "react";
import type { ReactNode } from "react";

import { AgentDiff, AgentTurnFoot } from "@mokly/ui/agent-files";

import { asApiError, unexpectedError } from "../../api/errors";
import { Action } from "../../components/action";
import { AgentIcon } from "../../components/agent-icons";
import { ErrorDetails } from "../../components/error-details";
import { Pending } from "../../components/page-parts";
import { TextBar } from "../../components/placeholders";
import type { AgentFileDiff, AgentTurnFile } from "../../data/agent-sessions";

import { agentCopy } from "./copy";
import { diffAnswer, diffFailure } from "./diff-state";
import type { DiffShown } from "./diff-state";
import { fileName } from "./log-model";

/**
 * The foot of a finished turn and the diff that a chip opens under it, as
 * the drawings of `agent/diff` draw them.
 */

/** The diff read of one changed file, by its place in the turn's files. */
export type DiffRead = (index: number) => Promise<AgentFileDiff>;

/** The file whose chip is pressed, what its diff shows, and its read. */
interface OpenDiff {
  index: number;
  shown: DiffShown;
  read: number;
}

/**
 * The open diff of one turn's foot. Each press that opens a chip reads the
 * file's diff, also when it showed before, because the read gives the
 * file's diff now. A close, or a press on another chip, drops the answer of
 * the read that runs.
 */
function useOpenDiff(read: DiffRead | undefined) {
  const [open, setOpen] = useState<OpenDiff>();
  const reads = useRef(0);
  function load(index: number) {
    if (read === undefined) return;
    reads.current += 1;
    const number = reads.current;
    setOpen({ index, shown: { kind: "reading" }, read: number });
    const settle = (shown: DiffShown) =>
      setOpen((held) => (held?.read === number ? { ...held, shown } : held));
    void read(index).then(
      (answer) => settle(diffAnswer(answer)),
      (caught: unknown) =>
        settle(diffFailure(asApiError(caught) ?? unexpectedError())),
    );
  }
  return { open, load, close: () => setOpen(undefined) };
}

/**
 * A failed read of one file's diff: the failure's title, the host's control,
 * such as Try again, and the `details` that the diff's frame discloses.
 */
function FailedDiff({
  path,
  action,
  details,
}: {
  path: string;
  action: ReactNode;
  details: ReactNode;
}) {
  return (
    <AgentDiff
      path={path}
      body={{ kind: "failure", title: agentCopy.diff.failed, action, details }}
    />
  );
}

/**
 * One file's diff, a region named by its path, with the path in its head
 * over what the read gives: while it runs, the read's name in the place of
 * the counts and one line as a bar; the lines, which the head counts; one
 * quiet line, with no counts and no control; or a failed read, with Try
 * again where the same read can pass, and Details where Mokly answered.
 */
function FileDiff({
  path,
  shown,
  onRetry,
}: {
  path: string;
  shown: DiffShown;
  onRetry: () => void;
}) {
  switch (shown.kind) {
    case "reading":
      return (
        <Pending label="Reading the diff" passThrough>
          {(name) => (
            <AgentDiff
              path={path}
              body={{
                kind: "waiting",
                counts: name,
                line: <TextBar width="60%" />,
              }}
            />
          )}
        </Pending>
      );
    case "lines": {
      const { added, removed, lines } = shown;
      const label = agentCopy.diff.counts(added, removed);
      return (
        <AgentDiff
          path={path}
          body={{ kind: "lines", counts: { added, removed, label }, lines }}
        />
      );
    }
    case "note":
      return (
        <AgentDiff
          path={path}
          body={{ kind: "note", text: agentCopy.diff.notes[shown.note] }}
        />
      );
    case "failed": {
      const { error, retry } = shown;
      return (
        <FailedDiff
          path={path}
          action={
            retry && (
              <Action
                label={agentCopy.diff.retry}
                icon="retry"
                tone="secondary"
                size="sm"
                onPress={onRetry}
              />
            )
          }
          details={
            <ErrorDetails
              reference={error.status === 0 ? undefined : error.requestId}
            />
          }
        />
      );
    }
  }
}

/**
 * The foot of a turn: its time, a chip for each changed file, and the diff
 * of the pressed chip under it, inline. A finished turn always shows it, and
 * a stopped or a failed turn when it changed files. A chip is the key of its
 * file's place in the turn's files, because two files can share one masked
 * path. Without `read`, the chips open nothing.
 */
export function TurnFiles({
  time,
  files,
  read,
}: {
  time: string;
  files: readonly AgentTurnFile[];
  read: DiffRead | undefined;
}) {
  const diff = useOpenDiff(read);
  const open = diff.open;
  const shownFile = open === undefined ? undefined : files[open.index];
  return (
    <>
      <AgentTurnFoot
        time={time}
        fileGlyph={<AgentIcon name="file" size={13} />}
        files={files.map((file, index) => ({
          key: String(index),
          name: fileName(file.path),
          added: file.added,
          removed: file.removed,
          label: agentCopy.changes(
            fileName(file.path),
            file.added,
            file.removed,
          ),
        }))}
        openFile={open === undefined ? undefined : String(open.index)}
        onOpenFile={
          read &&
          ((key) => (key === undefined ? diff.close() : diff.load(Number(key))))
        }
      />
      {open !== undefined && shownFile !== undefined && (
        <FileDiff
          path={shownFile.path}
          shown={open.shown}
          onRetry={() => diff.load(open.index)}
        />
      )}
    </>
  );
}
