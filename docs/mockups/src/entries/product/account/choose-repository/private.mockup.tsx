import { defineScreen } from "@mokly/mokly";

import {
  ChooseRepositoryPrivateMemberScreen,
  ChooseRepositoryPrivateScreen,
  ChooseRepositoryTeamScreen,
} from "../../../../screens/product/account/choose-repository-screen";

/** The named screen component that each state draws. */
const screens = {
  default: ChooseRepositoryPrivateScreen,
  member: ChooseRepositoryPrivateMemberScreen,
  team: ChooseRepositoryTeamScreen,
};

export default defineScreen({
  title: "Choose repository · Private on the free plan",
  description:
    "An owner on the free plan chose Private: the line under the choice says only project members will open the project's publications, Private projects are on Team stands beside Open billing, which opens the Billing pane over the step, and Create project waits disabled until the plan is Team. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/billing.md",
    "docs/protocol/cloud/billing-plan-gates.md",
    "docs/protocol/cloud/product-accounts-and-roles.md",
  ],
  tags: ["product", "folio", "account", "plan"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "member", "team"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "member",
      title: "Choose repository · Private on the free plan, as a member",
      description:
        "The same choice read by a member: only an owner opens Billing, so Ask an owner to upgrade to Team stands where Open billing would be, and Create project waits disabled. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "plan-member"],
      props: { state: "member" },
    },
    {
      slug: "team",
      title: "Choose repository · Team",
      description:
        "A workspace on Team: the choice starts at Private, the plan's default, with its line and no plan line, and Create project creates the project private and leads to the finished project, which reads Private. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "team"],
      props: { state: "team" },
    },
  ],
});
