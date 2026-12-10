import { renderToStaticMarkup } from "react-dom/server";

import { FloatingPanel } from "@mokly/ui/floating-panel";
import { InspectPanel } from "@mokly/ui/inspect-panel";
import {
  InspectSelection,
  type InspectSelectionState,
} from "@mokly/ui/inspect-selection";

/**
 * Three Selection sections in the right panel, whose source lines are wider
 * than the panel: an instance's long path, an element's use line whose file
 * name holds a hyphen, and an element's own line whose file name alone is
 * wider than the line.
 */
const selections: readonly InspectSelectionState[] = [
  {
    kind: "instance",
    component: { title: "Catalogue" },
    frame: "Desktop · Light",
    props: [],
    source:
      "examples/basic/specs/design/library/navigation/catalogue.mokly.tsx",
  },
  {
    kind: "element",
    classes: [],
    frame: "Desktop · Light",
    holder: { kind: "instance", id: "primary", title: "Action" },
    source: {
      kind: "use",
      line: 27,
      path: "src/components/toolbar/toolbar-action.tsx",
    },
    tag: "a",
  },
  {
    kind: "element",
    classes: [],
    frame: "Desktop · Light",
    holder: { kind: "entry", title: "Welcome" },
    source: {
      kind: "element",
      line: 112,
      path: "src/screens/welcomescreenwithafilenamewiderthanthepanel.mokly.tsx",
    },
    tag: "main",
  },
];

document.body.innerHTML = renderToStaticMarkup(
  <div style={{ position: "relative", height: "100vh" }}>
    <FloatingPanel
      label="Inspect"
      noun="panel"
      scroll
      sheet={{
        expanded: false,
        onClose: () => undefined,
        onExpandedChange: () => undefined,
        open: true,
      }}
      side="right"
    >
      <InspectPanel>
        {selections.map((selection, index) => (
          <InspectSelection key={index} selection={selection} />
        ))}
      </InspectPanel>
    </FloatingPanel>
  </div>,
);
document.body.dataset["rendered"] = "";
