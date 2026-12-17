import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

import { InspectHead } from "@mokly/ui/inspect-panel";

/**
 * Two heads in a column of the right panel's narrow width: an entry whose
 * description takes more than three lines, and an entry whose description
 * takes one.
 */
const long = [
  "The pricing page, with the header and the footer of the site.",
  "The top has the label, the title, and one sentence.",
  "Then come the plans as quiet boxes, each with its price and what it includes.",
  "How cloud hours count follows, and the last call to action closes the page.",
  "A desktop shows the plans side by side, and a phone stacks them.",
].join(" ");

const root = createRoot(document.body);
flushSync(() =>
  root.render(
    <div className="mbk-inspect mbk-reset" style={{ width: 284 }}>
      <InspectHead description={long} title="Pricing" />
      <InspectHead description="The sign-in page." title="Sign in" />
    </div>,
  ),
);
document.body.dataset["rendered"] = "";
