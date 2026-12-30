import type { Configuration, Project, Session } from "../../api/types";
import type { Resource } from "../../data/use-resource";
import type { AgentAccess } from "../agent-access";

/** What the Threads panel draws of its +. */
export type NewThreadShows = "hidden" | "waiting" | "shown";

/**
 * Whether the page's configuration answer lets the + show or wait: `pending`
 * while the read runs, `on` where the deployment runs agents, and `off` where
 * it does not or the read failed.
 */
function agentsAnswer(
  configuration: Resource<Configuration>,
): "pending" | "on" | "off" {
  if (configuration.status === "loading") return "pending";
  return configuration.status === "ready" &&
    configuration.value.agentLogins === true &&
    configuration.value.branchSandboxes === true
    ? "on"
    : "off";
}

/**
 * Whether the project answer already refuses the reader a start: a reader
 * whose role cannot start agents, such as a reviewer, and every reader of a
 * private project whose `publishingAllowed` is false, which is a private
 * project of a Free workspace. No read of the viewer changes either fact, so
 * the + waits for none.
 */
function projectRefusesStart(project: Project): boolean {
  return (
    !project.canStartAgents ||
    (project.visibility === "private" && !project.publishingAllowed)
  );
}

/**
 * Whether the Threads panel draws its +, from the same access rule that the
 * Agent tab follows: the + for a reader who can make a thread, and
 * its waiting form while a read decides whether the reader can, which is the
 * workspace read, or the configuration read of a reader with a connected
 * GitHub account on a project whose repository is connected, by the Wait
 * rule. A refusal that the project answer already gives settles the + before
 * either wait. Where the answer is off or its read failed, no + and no
 * placeholder. Every other reader has no +, as `viewer-chrome-new-thread.md` says.
 */
export function newThreadShows(input: {
  access: AgentAccess;
  configuration: Resource<Configuration>;
  session: Session | undefined;
  project: Project;
}): NewThreadShows {
  const { access, configuration, session, project } = input;
  if (!session) return "hidden";
  if (access.kind === "can-start") return "shown";
  if (projectRefusesStart(project)) return "hidden";
  if (access.kind === "loading") return "waiting";
  const pending =
    agentsAnswer(configuration) === "pending" &&
    session.user.githubConnected &&
    project.repositoryConnected;
  return pending ? "waiting" : "hidden";
}
