import { useCallback, useState } from "react";

import { AgentThread, AgentWork } from "@mokly/ui/agent-work";
import type { AgentWorkStep } from "@mokly/ui/agent-work";

import { agentLabels } from "../../api/labels";
import { AgentIcon } from "../../components/agent-icons";

import { agentCopy } from "./copy";
import { replyBlocks } from "./reply-blocks";
import { useLogAgent } from "./session-agent";
import { stepVerb } from "./steps";
import { stepCounts } from "./turn-steps";
import type { ThreadView, TurnStep } from "./turn-steps";

/**
 * A turn's work in one fold, and each subagent's read-only thread as a fold
 * of its own in it, under the step that started it. Each fold is open while
 * its work runs and folds when it ends, and the reader can open or fold it.
 */

/** Whether each fold of a turn shows, by its key, and the reader's toggle. */
interface Folds {
  open: (key: string, running: boolean) => boolean;
  change: (key: string, running: boolean, open: boolean) => void;
}

/**
 * The reader's choice of each fold of one turn. A fold follows its work,
 * open while it runs, until the reader opens or folds it the other way. A
 * fold reports only the reader's toggle away from the state that it shows,
 * so a toggle back to the state that its work gives it drops the choice, and
 * the fold follows its work again.
 */
function useFolds(): Folds {
  const [chosen, setChosen] = useState<ReadonlyMap<string, boolean>>(
    () => new Map(),
  );
  const change = useCallback((key: string, running: boolean, open: boolean) => {
    const choice = open === running ? undefined : open;
    setChosen((held) => {
      if (held.get(key) === choice) return held;
      const next = new Map(held);
      if (choice === undefined) next.delete(key);
      else next.set(key, choice);
      return next;
    });
  }, []);
  return {
    open: (key, running) => chosen.get(key) ?? running,
    change,
  };
}

/** A list's line: the count of its own tool calls and messages. */
function summary(steps: readonly TurnStep[]): string {
  const { calls, messages } = stepCounts(steps);
  return agentCopy.work(calls, messages);
}

/** A list's steps as the work's fold and a thread's fold draw them. */
function workSteps(steps: readonly TurnStep[], folds: Folds): AgentWorkStep[] {
  return steps.map((step): AgentWorkStep => {
    switch (step.kind) {
      case "message":
        return {
          kind: "message",
          glyph: <AgentIcon name="message" size={13} />,
          text: step.text,
        };
      case "call":
        return {
          kind: "call",
          tool: step.tool,
          glyph: <AgentIcon name={step.tool} size={13} />,
          verb: stepVerb(step),
          target: step.target,
        };
      case "thread":
        return {
          kind: "thread",
          thread: <Thread thread={step.thread} folds={folds} />,
        };
    }
  });
}

/**
 * A subagent's thread, read-only: its line names it by its description, or
 * Subagent where it has none, with the count of its own steps, and, open, it
 * lists its steps and then its reply.
 */
function Thread({ thread, folds }: { thread: ThreadView; folds: Folds }) {
  const key = "thread:" + thread.id;
  const who = agentLabels[useLogAgent()];
  return (
    <AgentThread
      disclosureGlyph={<AgentIcon name="disclosure" size={14} />}
      glyph={<AgentIcon name="agent" size={13} />}
      kind={thread.description === null ? undefined : agentCopy.subagent}
      title={thread.description ?? agentCopy.subagent}
      summary={summary(thread.steps)}
      steps={workSteps(thread.steps, folds)}
      reply={thread.reply === undefined ? undefined : replyBlocks(thread.reply)}
      who={who}
      open={folds.open(key, thread.running)}
      onOpenChange={(open) => folds.change(key, thread.running, open)}
    />
  );
}

/**
 * A turn's work in one fold, whose line counts the turn's own steps. It is
 * open while the turn runs.
 */
export function TurnWork({
  steps,
  running,
}: {
  steps: readonly TurnStep[];
  running: boolean;
}) {
  const folds = useFolds();
  const who = agentLabels[useLogAgent()];
  return (
    <AgentWork
      summary={summary(steps)}
      disclosureGlyph={<AgentIcon name="disclosure" size={14} />}
      who={who}
      steps={workSteps(steps, folds)}
      open={folds.open("work", running)}
      onOpenChange={(open) => folds.change("work", running, open)}
    />
  );
}
