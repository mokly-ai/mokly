import { agentReadError } from "./agent-follow-state";
import type { AgentEventPage, AgentSessionEvent } from "./agent-sessions";
import type { Resource } from "./use-resource";

/** Keep the selected session's events and the sequence covered by its reads. */
export function followAgentEvents(
  readPage: (after: number) => Promise<AgentEventPage>,
  show: () => void,
) {
  const events = new Map<number, AgentSessionEvent>();
  let after = 0;
  let state: Resource<readonly AgentSessionEvent[]> = { status: "loading" };

  function receive(items: readonly AgentSessionEvent[]) {
    const size = events.size;
    for (const event of items) {
      if (!events.has(event.sequence)) events.set(event.sequence, event);
    }
    if (state.status === "ready" && events.size === size) return;
    state = {
      status: "ready",
      value: [...events.values()].sort((a, b) => a.sequence - b.sequence),
    };
    show();
  }

  return {
    state: () => state,
    // A message answer can arrive ahead of events the client has yet to read.
    // Only a page read moves `after`, so the next read still fills that gap.
    apply: (event: AgentSessionEvent) => receive([event]),
    /** Read the events after the last read, and answer whether a read got them. */
    async read(mayRead: () => boolean): Promise<boolean> {
      const items: AgentSessionEvent[] = [];
      let through = after;
      let readPageSuccessfully = false;
      let complete = true;
      try {
        while (mayRead()) {
          const page = await readPage(through);
          if (!mayRead()) return false;
          items.push(...page.items);
          readPageSuccessfully = true;
          const last = Math.max(through, page.items.at(-1)?.sequence ?? 0);
          if (page.nextCursor === null) {
            through = last;
            break;
          }
          const next = Number(page.nextCursor);
          if (!Number.isSafeInteger(next) || next <= through) {
            through = last;
            break;
          }
          through = next;
        }
      } catch (caught) {
        complete = false;
        if (!mayRead()) return false;
        if (!readPageSuccessfully && state.status !== "ready") {
          state = agentReadError(state, caught);
          show();
        }
      }

      if (!mayRead() || !readPageSuccessfully) return false;
      after = through;
      receive(items);
      return complete;
    },
  };
}
