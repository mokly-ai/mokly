import { basename } from "node:path";

import { defineScreen } from "@mokly/mokly";

export default defineScreen({
  title: "Builtin",
  description: "This entry can run in Node only.",
  render: () => <p>{basename("not/a/browser/module")}</p>,
});
