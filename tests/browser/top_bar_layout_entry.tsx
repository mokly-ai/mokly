import { useEffect } from "react";
import { createRoot } from "react-dom/client";

import { CatalogueNavigation } from "@mokly/ui/catalogue-navigation";
import { ChangeStatus } from "@mokly/ui/change-status";
import { CompareModes } from "@mokly/ui/compare-modes";
import { TagChip } from "@mokly/ui/tag-chip";
import { TagPicker } from "@mokly/ui/tag-picker";
import { TopBar } from "@mokly/ui/top-bar";

function Fixture() {
  useEffect(() => {
    document.body.dataset["rendered"] = "";
  }, []);
  return (
    <div className="mbk" data-drawer="open">
      <TopBar />
      <CatalogueNavigation
        busy={false}
        id="catalogue"
        interactive={false}
        maximumWidth={480}
        resizable={false}
        search={{
          id: "catalogue-search",
          open: true,
          tagPicker: (
            <TagPicker
              id="tags"
              focusedIndex={0}
              open
              interactive
              tags={[
                { tag: "forms", selected: false },
                { tag: "onboarding", selected: true },
                { tag: "guides", selected: false },
              ]}
            />
          ),
        }}
        sections={[
          {
            id: "screens",
            label: "Screens",
            disclosure: "screens",
            rows: [],
            open: true,
            hidden: false,
          },
        ]}
        width={252}
      />
      <div>
        <TagChip tag="forms" selected={false} />
        <ChangeStatus status="Changed" />
      </div>
      <CompareModes comparable mode="side" together loaded={false} />
    </div>
  );
}

createRoot(document.body).render(<Fixture />);
