import { defineScreen } from "@mokly/mokly";

import {
  AgentLostScreen,
  AgentRemovedDeletedScreen,
  AgentRemovedIdleScreen,
  AgentRemovedMergedScreen,
} from "../../../../../screens/product/viewer/agent-wait-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentLostScreen,
  idle: AgentRemovedIdleScreen,
  "branch-merged": AgentRemovedMergedScreen,
  "branch-deleted": AgentRemovedDeletedScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
  "docs/protocol/cloud/agent-sessions-sandbox-ends.md",
];

export default defineScreen({
  title: "Agent · Sandbox lost",
  description:
    "Agent — the branch's sandbox was lost. The log says that the edits that were not pushed are lost, and the stage shows the branch's newest publication. The next message starts a new sandbox from the branch as pushed.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "lost"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "idle", "branch-merged", "branch-deleted"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "idle",
      title: "Agent · Sandbox removed after 14 days",
      description:
        "Agent — Mokly removed the branch's sandbox 14 days after its pause, with no message in that time. The log says why and that the edits that were not pushed are lost. The next message starts a new sandbox from the branch as pushed.",
      tags: ["product", "canvas", "viewer", "agent", "lost", "idle"],
      props: { state: "idle" },
    },
    {
      slug: "branch-merged",
      title: "Agent · Sandbox removed after a merge",
      description:
        "Agent — GitHub reported the agent branch merged while its sandbox was paused, so Mokly removed the sandbox. The log says why and that the edits that were not pushed are lost.",
      tags: ["product", "canvas", "viewer", "agent", "lost", "branch-merged"],
      props: { state: "branch-merged" },
    },
    {
      slug: "branch-deleted",
      title: "Agent · Sandbox removed after a branch deletion",
      description:
        "Agent — GitHub reported the agent branch deleted while its sandbox was paused, so Mokly removed the sandbox. The log says why and that the edits that were not pushed are lost. The branch line offers no Open pull request, because GitHub no longer has the branch.",
      tags: ["product", "canvas", "viewer", "agent", "lost", "branch-deleted"],
      props: { state: "branch-deleted" },
    },
  ],
});
