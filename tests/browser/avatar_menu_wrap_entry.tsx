import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

import type { PresencePerson } from "@mokly/ui/avatar-menu";
import { AvatarStack } from "@mokly/ui/avatar-stack";

const people: PresencePerson[] = [
  { color: 1, id: "sam", kind: "person", name: "Sam" },
  { color: 2, id: "alex", kind: "person", name: "Alex" },
  { color: 3, id: "priya", kind: "person", name: "Priya" },
  {
    color: 4,
    id: "maya",
    kind: "person",
    name: "Maya Chen",
    place: "catalogue/" + "MembershipSettings".repeat(10),
  },
  { color: 5, id: "noor", kind: "person", name: "Noor", place: "Home" },
];

const root = createRoot(document.body);
flushSync(() =>
  root.render(
    <div style={{ margin: "60px 0 0 360px", width: "max-content" }}>
      <AvatarStack onFollow={() => {}} onGoTo={() => {}} people={people} />
    </div>,
  ),
);
document.body.dataset["rendered"] = "";
