import { AgentStartSteps } from "@mokly/ui/agent-start-steps";
import type { AgentStartStep } from "@mokly/ui/agent-start-steps";

import { AgentIcon } from "../../components/agent-icons";

import { agentCopy } from "./copy";

/** "Starting the sandbox" with its steps, at the log's foot. */
export function SandboxStart({ steps }: { steps: readonly AgentStartStep[] }) {
  return (
    <AgentStartSteps
      title={agentCopy.starting}
      steps={steps}
      glyphs={{
        done: <AgentIcon name="done" size={13} />,
        running: <AgentIcon name="running" size={13} />,
        waiting: <AgentIcon name="next" size={13} />,
      }}
    />
  );
}
