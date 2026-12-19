import { defineScreen } from "@mokly/mokly";

import {
  OptionCMemberScreen,
  OptionCScreen,
  OptionCSelectorScreen,
} from "../../../../../../screens/product/viewer/machine-place-c";

/** The named screen component that each state draws. */
const screens = {
  default: OptionCScreen,
  selector: OptionCSelectorScreen,
  member: OptionCMemberScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Machine place · C · In place of the sandbox",
  description:
    "Option C — the machine replaces the Mokly sandbox of the agent branch feature/pricing-cards. The branch keeps its address and its pill. The stage's tag row and a line under the branch line name cal-e2b-dev. A checkout with no branch is refused. This changes two rules of agent branches: each has one Mokly sandbox, and every member can add a session.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "machine-place"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "selector", "member"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "selector",
      title: "Machine place · C · Branch selector",
      description:
        "Option C — the branch keeps its one row, whose detail says Live on cal-e2b-dev.",
      tags: ["product", "canvas", "viewer", "agent", "machine-place"],
      props: { state: "selector" },
    },
    {
      slug: "member",
      title: "Machine place · C · Another member",
      description:
        "Option C — Alex reads the branch while Cal's machine runs it: no + in the tab row, no Open pull request, and a line in the composer's place.",
      tags: ["product", "canvas", "viewer", "agent", "machine-place"],
      props: { state: "member" },
    },
  ],
});
