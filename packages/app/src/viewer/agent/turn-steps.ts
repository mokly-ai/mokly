import type {
  AgentSessionEvent,
  AgentToolKind,
  AgentToolState,
} from "../../data/agent-sessions";

/**
 * The steps of a turn's work, or of a subagent's read-only thread in it, as
 * their events arrive: each tool call, each message between the calls, and
 * each subagent's thread, under the step that started it, where its
 * `subagent` event came.
 */

/** One step of a turn's work: a tool call, a message, or a subagent's thread. */
export type TurnStep =
  | {
      kind: "call";
      id: string;
      tool: AgentToolKind;
      name: string;
      target: string;
      state: AgentToolState;
    }
  | { kind: "message"; id: string; text: string }
  | { kind: "thread"; thread: ThreadView };

/** A subagent's thread, which the log shows read-only. */
export interface ThreadView {
  /** The child thread's ID, which keeps the reader's fold of it. */
  id: string;
  /** What Claude asked of the subagent, or null where the runner gave none. */
  description: string | null;
  /** The thread's steps in order, a thread of its own included. */
  steps: readonly TurnStep[];
  /** The thread's last message once the thread ended, as its reply. */
  reply: string | undefined;
  /** Whether the thread still runs: it is open while it does. */
  running: boolean;
}

/** A thread while its events arrive. */
export interface ThreadDraft {
  id: string;
  description: string | null;
  items: StepDraft[];
  /** Whether the thread's own `turn-end` event came. */
  ended: boolean;
}

/** One step while the events arrive. */
export type StepDraft =
  | Exclude<TurnStep, { kind: "thread" }>
  | { kind: "thread"; thread: ThreadDraft };

/** The events of one step: a reply's parts, a whole reply, or a tool call. */
export type StepEvent = Extract<
  AgentSessionEvent,
  { kind: "text" | "reply" | "tool" }
>;

/** The event that starts a subagent's thread. */
type SubagentEvent = Extract<AgentSessionEvent, { kind: "subagent" }>;

/** A subagent's thread: the event that started it, and its steps. */
export interface SubagentThread {
  start: SubagentEvent;
  draft: ThreadDraft;
}

/**
 * Each subagent's thread, from the first `subagent` event that names it,
 * which gives the thread's place and its line, so a thread is known before
 * its events arrive. The events of a thread that no `subagent` event names
 * have no place, so they belong to no thread.
 */
export function subagentThreads(
  events: readonly AgentSessionEvent[],
): ReadonlyMap<string, SubagentThread> {
  const threads = new Map<string, SubagentThread>();
  for (const event of events)
    if (event.kind === "subagent" && !threads.has(event.thread))
      threads.set(event.thread, {
        start: event,
        draft: {
          id: event.thread,
          description: event.description,
          items: [],
          ended: false,
        },
      });
  return threads;
}

/** Put one step event into its list. */
export function addStep(items: StepDraft[], event: StepEvent): void {
  if (event.kind === "tool") {
    const { id, name, target, state } = event.tool;
    const step: StepDraft = {
      kind: "call",
      id,
      tool: event.tool.kind,
      name,
      target,
      state,
    };
    const at = items.findIndex(
      (item) => item.kind === "call" && item.id === id,
    );
    if (at < 0) items.push(step);
    else items[at] = step;
    return;
  }
  const at = items.findIndex(
    (item) => item.kind === "message" && item.id === event.messageId,
  );
  const held = at < 0 ? undefined : items[at];
  // A whole reply takes the place of the parts that streamed before it.
  const said =
    event.kind === "reply" || held?.kind !== "message"
      ? event.text
      : held.text + event.text;
  const step: StepDraft = { kind: "message", id: event.messageId, text: said };
  if (at < 0) items.push(step);
  else items[at] = step;
}

/**
 * A thread as the log draws it. It ends at its own end, or when the thread
 * or the turn that holds it ends. An ended thread's last message of its own
 * is its reply, also when tool calls or a nested thread came after it, and
 * it leaves the steps; a nested thread's messages stay in that thread. A
 * running thread lists each of its messages as a step.
 */
function threadView(draft: ThreadDraft, outerEnded: boolean): ThreadView {
  const ended = draft.ended || outerEnded;
  const steps = stepViews(draft.items, ended);
  const at = ended
    ? steps.findLastIndex((step) => step.kind === "message")
    : -1;
  const last = steps[at];
  return {
    id: draft.id,
    description: draft.description,
    steps: at < 0 ? steps : steps.toSpliced(at, 1),
    reply: last?.kind === "message" ? last.text : undefined,
    running: !ended,
  };
}

/** A list's steps as the log draws them, inside a list that `ended` or not. */
export function stepViews(
  items: readonly StepDraft[],
  ended: boolean,
): TurnStep[] {
  return items.map((item) =>
    item.kind === "thread"
      ? { kind: "thread", thread: threadView(item.thread, ended) }
      : item,
  );
}

/**
 * The count of a list's own tool calls and messages, which its line gives.
 * A thread in the list counts in its own line.
 */
export function stepCounts(steps: readonly TurnStep[]): {
  calls: number;
  messages: number;
} {
  return {
    calls: steps.filter((step) => step.kind === "call").length,
    messages: steps.filter((step) => step.kind === "message").length,
  };
}
