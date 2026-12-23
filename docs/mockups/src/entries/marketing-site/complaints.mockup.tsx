import { defineScreen } from "@mokly/mokly";

import { SiteComplaintsScreen } from "../../screens/design/site/policy_screens";

export default defineScreen({
  description:
    "The complaints process, with its effective date and legal-document navigation.",
  render: (_props, context) => (
    <SiteComplaintsScreen viewport={context.viewport} />
  ),
  tags: ["site", "canvas"],
  title: "Complaints",
  useCasePaths: ["marketing-site/tour"],
});
