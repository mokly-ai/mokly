import type { Configuration, Project, Session } from "../../api/types";
import type { Resource } from "../../data/use-resource";
import type { WaitingIdentity } from "../../screens/account/account-shell";
import type { AgentAccess } from "../agent-access";

/** What the bar draws of New branch's +. */
export type NewBranchShows = "hidden" | "waiting" | "shown";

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
 * Whether the bar draws New branch's +, from the same access rule that the
 * Agent tab follows: the + for a reader who can start an agent branch, and
 * its waiting form while a read decides whether the reader can, which is the
 * workspace read, or the configuration read of a reader with a connected
 * GitHub account on a project whose repository is connected, by the Wait
 * rule. Where the answer is off or its read failed, no + and no placeholder.
 * Every other reader has no +, as `viewer-chrome-agent.md` says.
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
    agentsAnswer(configuration) === "pending" &&
    session.user.githubConnected &&
    project.repositoryConnected;
  return pending ? "waiting" : "hidden";
}

/**
 * Whether the route's wait joins the +'s waiting form to the pill: while the
 * page's configuration answer is pending or runs agents, for a reader whom the
 * session read has not named yet or who has a connected GitHub account,
 * because a read that the route still waits for then decides the +, by the
 * Wait rule. Where the answer is off or its read failed, the route's wait
 * draws no +.
 */
export function routeWaitShowsNewBranch(
  configuration: Resource<Configuration>,
  identity: WaitingIdentity,
): boolean {
  return (
    agentsAnswer(configuration) !== "off" &&
    (identity.kind === "waiting" || identity.user.githubConnected)
  );
}
