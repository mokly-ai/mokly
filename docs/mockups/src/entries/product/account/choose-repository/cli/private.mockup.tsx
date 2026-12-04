import { defineScreen } from "@mokly/mokly";

import {
  CliFormPrivateMemberScreen,
  CliFormPrivateScreen,
  CliFormTeamScreen,
} from "../../../../../screens/product/account/cli-form-screen";

/** The named screen component that each state draws. */
const screens = {
  default: CliFormPrivateScreen,
  member: CliFormPrivateMemberScreen,
  team: CliFormTeamScreen,
};

export default defineScreen({
  title: "Publish with the CLI · Private on the free plan",
  description:
    "An owner on the free plan chose Private on the CLI form, with the repository step's control and plan consequence: Private projects are on Team stands beside Open billing, which opens the Billing pane over the form, and Create project waits disabled until the plan is Team. Static controls depict the documented action; no live writes occur.",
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
      title: "Publish with the CLI · Private on the free plan, as a member",
      description:
        "The same choice on the CLI form read by a member: only an owner opens Billing, so Ask an owner to upgrade to Team stands where Open billing would be, and Create project waits disabled. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "plan-member"],
      props: { state: "member" },
    },
    {
      slug: "team",
      title: "Publish with the CLI · Team",
      description:
        "A workspace on Team: the choice starts at Private, the plan's default, with its line and no plan line, and Create project creates the project private and leads to the finished project, which reads Private and, because the project cannot build, leads with Publish from CI. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "team"],
      props: { state: "team" },
    },
  ],
});
