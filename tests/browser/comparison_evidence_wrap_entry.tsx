import { renderToStaticMarkup } from "react-dom/server";

import { ChangesPanel } from "@mokly/ui/changes-panel";
import { ComparisonEvidence } from "@mokly/ui/comparison-evidence";

document.body.innerHTML = renderToStaticMarkup(
  <div style={{ width: 312 }}>
    <ChangesPanel
      details={
        <ComparisonEvidence
          base=""
          files={{
            lead: "Changes to these files may affect this screen:",
            stylesheets: [
              {
                path: "sample-layout-library/ui-component-styles/catalogue-view-samples/comparisonevidencecardwithaverylongstylesheetfilename.css",
                outcomes: [
                  {
                    lead: "Changed styles that apply to this screen:",
                    selectors: [
                      ".fo-package-slot-center:not(.fo-package-slot-compact)",
                      ".fo-package-grid > .fo-package-slot:first-child",
                      ".workspaceMemberRowAvatarPendingInvitationStateWithAnUnusuallyLongClassName",
                    ],
                  },
                ],
              },
            ],
          }}
          inputChanges={[
            {
              after:
                '{"label": "View details of the selected workspace member", "tone": "primary"}',
              before: '{"label": "View"}',
              colorScheme: "light",
              instanceId: "details",
              key: "details",
              title: "Action",
              viewport: "desktop",
            },
          ]}
          mark="data-workspace-evidence"
          savedProps={{
            after: `{"token": "${"a".repeat(80)}"}`,
            before: '{"token": "a"}',
          }}
        />
      }
    />
  </div>,
);
document.body.dataset["rendered"] = "";
