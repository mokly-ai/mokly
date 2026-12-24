import { defineScreen } from "@mokly/mokly";

import { SiteTermsScreen } from "../../screens/design/site/policy_screens";

export default defineScreen({
  description:
    "The Terms of Service, with its effective date and legal-document navigation.",
  render: (_props, context) => <SiteTermsScreen viewport={context.viewport} />,
  tags: ["site", "canvas"],
  title: "Terms of Service",
  useCasePaths: ["marketing-site/tour"],
});
