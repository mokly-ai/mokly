import { defineScreen } from "@mokly/mokly";

import {
  ChooseRepositoryPrivateDesktopScreen,
  ChooseRepositoryPrivateDesktopTeamScreen,
} from "../../../../../screens/product/account/choose-repository-private";

/** The named screen component that each state draws. */
const screens = {
  default: ChooseRepositoryPrivateDesktopScreen,
  team: ChooseRepositoryPrivateDesktopTeamScreen,
};

export default defineScreen({
  title: "Choose repository · Private on the free plan · Desktop app",
  description:
    "The step in the desktop app's window, read by an owner who chose Private on the free plan: Upgrade keeps its label, carries the external glyph and opens Stripe's Checkout in the browser, so the window stays on the step, and Upgrade leads to the step once the plan reads Team. Create project waits disabled until the plan is Team. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/product-mockups-account-desktop.md",
    "docs/protocol/cloud/desktop-app.md",
    "docs/protocol/cloud/billing.md",
    "docs/protocol/cloud/product-accounts-and-roles.md",
  ],
  tags: ["product", "folio", "account", "desktop"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "team"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "team",
      title: "Choose repository · Desktop app · Team",
      description:
        "The same window after Checkout in the browser: the window read the plan again when it got focus, and the plan reads Team. Private stays chosen with its line, the plan line and Upgrade are gone, and Create project creates the project private and leads to the finished project, which reads Private. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "desktop", "team"],
      props: { state: "team" },
    },
  ],
});
