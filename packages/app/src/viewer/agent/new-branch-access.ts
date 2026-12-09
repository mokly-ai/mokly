import type { Configuration, Project, Session } from "../../api/types";
import type { Resource } from "../../data/use-resource";
import type { AgentAccess } from "../agent-access";

/** What the bar draws of New branch's +. */
export type NewBranchShows = "hidden" | "waiting" | "shown";

/**
 * Whether the bar draws New branch's +, from the same access rule that the
 * Agent tab follows: the + for a reader who can start an agent branch, and
 * its waiting form while a read decides whether the reader can, which is the
 * workspace read, or the configuration read of a reader with a connected
 * GitHub account on a project whose repository is connected. Every other
 * reader has no +, as `viewer-chrome-agent.md` says.
 */
export function newBranchShows(input: {
  access: AgentAccess;
  configuration: Resource<Configuration>;
  session: Session;
  project: Project;
}): NewBranchShows {
  const { access, configuration, session, project } = input;
  if (access.kind === "can-start") return "shown";
  if (access.kind === "loading") return "waiting";
  const pending =
    configuration.status === "loading" &&
    session.user.githubConnected &&
    project.repositoryConnected;
  return pending ? "waiting" : "hidden";
}
