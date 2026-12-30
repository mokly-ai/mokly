import type { Thread } from "../../data/threads";

/** One active thread of a project, unless a case says otherwise. */
export function thread(over: Partial<Thread> = {}): Thread {
  return {
    id: "thread-1",
    shortId: "k3v9x2ab",
    title: "Give the cards one height",
    branch: "jo/london-1234",
    startBranch: "main",
    createdById: "reader",
    createdByName: "Jo",
    createdAt: "2026-12-09T12:00:00Z",
    activityAt: "2026-12-09T12:00:00Z",
    archivedAt: null,
    working: false,
    ...over,
  };
}
