import { defineScreen } from "@mokly/mokly";

import { ConnectOpensSoonScreen } from "../../../../../screens/product/account/connect-screen";

export default defineScreen({
  title: "Connect a GitHub account · App installation opens soon",
  description:
    "The connect situation where the deployment has no GitHub App: App installation opens soon stands above the Workspace select before any press, with no reference, because nothing was refused. The select and Continue on GitHub stay. Static controls depict the documented action; no live writes occur.",
  tags: ["product", "folio", "account", "opens-soon"],
  render: (_props, { viewport }) => (
    <ConnectOpensSoonScreen viewport={viewport} />
  ),
});
