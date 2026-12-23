import type { Configuration } from "../api/types";

import { useConfiguration } from "./configuration-provider";
import type { Resource } from "./use-resource";

/**
 * Leave to look for the project's agent branches. Only a configuration answer
 * that says the deployment runs branch sandboxes makes one, and each read that
 * looks for agent branches takes one, so no caller can start such a read where
 * agents are off. The private member keeps the type nominal: no other value
 * stands for it.
 */
export class AgentDiscovery {
  private constructor(private readonly answer: Configuration) {}

  /** The leave that this answer gives, or none. An absent field is off. */
  static grantedBy(answer: Configuration): AgentDiscovery | undefined {
    return answer.branchSandboxes === true
      ? new AgentDiscovery(answer)
      : undefined;
  }
}

/**
 * What the page's configuration answer says of agent discovery: `pending`
 * while the read runs, `on` with the leave where the deployment runs branch
 * sandboxes, and `off` everywhere else, also after a failed read, as the
 * access rule of the agent controls treats one, and for a reader who is not
 * signed in, because the reads that look for agent branches need an account.
 */
export type DiscoveryAnswer =
  | { kind: "pending" }
  | { kind: "off" }
  | { kind: "on"; discovery: AgentDiscovery };

export function discoveryAnswer(
  configuration: Resource<Configuration>,
  signedIn: boolean,
): DiscoveryAnswer {
  if (configuration.status === "loading") return { kind: "pending" };
  const discovery =
    signedIn && configuration.status === "ready"
      ? AgentDiscovery.grantedBy(configuration.value)
      : undefined;
  return discovery ? { kind: "on", discovery } : { kind: "off" };
}

/**
 * What the deployment's branch sandboxes give one reader: agent discovery, and
 * the view sandbox of a reference, which every reader of the project gets.
 */
export function useBranchSandboxes(signedIn: boolean): {
  discovery: DiscoveryAnswer;
  /** Undefined while no configuration answer decides it. */
  viewSandbox: boolean | undefined;
} {
  const configuration = useConfiguration();
  return {
    discovery: discoveryAnswer(configuration, signedIn),
    viewSandbox:
      configuration.status === "ready"
        ? configuration.value.branchSandboxes === true
        : undefined,
  };
}

/** The leave of a settled answer, or none while it is pending or off. */
export function grantedDiscovery(
  answer: DiscoveryAnswer,
): AgentDiscovery | undefined {
  return answer.kind === "on" ? answer.discovery : undefined;
}
