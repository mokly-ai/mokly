import { defineScreen } from "@mokly/mokly";

import { InstallAppOpensSoonScreen } from "../../../../screens/product/account/install-app-screen";

export default defineScreen({
  title: "Install GitHub App · App installation opens soon",
  description:
    "The install step where the deployment has no GitHub App, read by an owner or admin: App installation opens soon stands above Install on GitHub before any press, with no reference, because nothing was refused. Install on GitHub, Back and the line to the CLI form stay. Static controls depict the documented action; no live writes occur.",
  tags: ["product", "folio", "account", "opens-soon"],
  render: (_props, { viewport }) => (
    <InstallAppOpensSoonScreen viewport={viewport} />
  ),
});
