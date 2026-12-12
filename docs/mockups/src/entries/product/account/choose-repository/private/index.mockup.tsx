import { defineScreen } from "@mokly/mokly";

import {
  ChooseRepositoryPrivateMemberScreen,
  ChooseRepositoryPrivateOpeningScreen,
  ChooseRepositoryPrivateRefusedScreen,
  ChooseRepositoryPrivateScreen,
  ChooseRepositoryTeamScreen,
} from "../../../../../screens/product/account/choose-repository-private";

/** The named screen component that each state draws. */
const screens = {
  default: ChooseRepositoryPrivateScreen,
  opening: ChooseRepositoryPrivateOpeningScreen,
  refused: ChooseRepositoryPrivateRefusedScreen,
  member: ChooseRepositoryPrivateMemberScreen,
  team: ChooseRepositoryTeamScreen,
};

export default defineScreen({
  title: "Choose repository · Private on the free plan",
  description:
    "An owner on the free plan chose Private: the line under the choice says only project members will open the project's publications, Private projects are on Team stands beside Upgrade, which starts Stripe's Checkout in one press and leads to the Checkout landing over the step, and Create project waits disabled until the plan is Team. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/billing.md",
    "docs/protocol/cloud/billing-plan-gates.md",
    "docs/protocol/cloud/product-accounts-and-roles.md",
  ],
  useCasePaths: ["flows/product-private-project"],
  tags: ["product", "folio", "account", "plan"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "opening", "refused", "member", "team"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "opening",
      title: "Choose repository · Private on the free plan · Opening checkout",
      description:
        "Upgrade's write: the control keeps its place and reads Opening… with the busy spinner until the page leaves for Stripe's Checkout, screen readers hear Opening checkout, and the step stays as the owner left it, with Create project disabled. The form inserts nothing. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "loading"],
      useCasePaths: ["flows/product-private-project"],
      props: { state: "opening" },
    },
    {
      slug: "refused",
      title: "Choose repository · Private on the free plan · Upgrade refused",
      description:
        "Upgrade's write refused while Mokly was busy: the refusal stands above Try again, which starts Checkout again, the request's reference sits in Details beneath it, and Create project waits disabled. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "upgrade-refused"],
      props: { state: "refused" },
    },
    {
      slug: "member",
      title: "Choose repository · Private on the free plan, as a member",
      description:
        "The same choice read by a member: only an owner starts Checkout, so Ask an owner to upgrade to Team stands where Upgrade would be, and Create project waits disabled. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "plan-member"],
      props: { state: "member" },
    },
    {
      slug: "team",
      title: "Choose repository · Team",
      description:
        "A workspace on Team: the choice starts at Private, the plan's default, with its line and no plan line, and Create project creates the project private and leads to the finished project, which reads Private. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "team"],
      useCasePaths: ["flows/product-private-project"],
      props: { state: "team" },
    },
  ],
});
