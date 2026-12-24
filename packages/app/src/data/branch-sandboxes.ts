import { discoveryAnswer } from "./agent-discovery";
import type { DiscoveryAnswer } from "./agent-discovery";
import { useConfiguration } from "./configuration-provider";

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
