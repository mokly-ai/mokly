import { defineScreen } from "@mokly/mokly";

import { SiteSecurityScreen } from "../../screens/design/site/policy_screens";

export default defineScreen({
  description:
    "The security summary, with its effective date and legal-document navigation.",
  render: (_props, context) => (
    <SiteSecurityScreen viewport={context.viewport} />
  ),
  tags: ["site", "canvas"],
  title: "Security",
  useCasePaths: ["marketing-site/tour"],
});
